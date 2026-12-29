//! Autentikasi & otorisasi berbasis D1 + cookie `ib_session`.
//! Paritas dengan `src/lib/auth.ts`, `src/app/internal/actions/auth.ts`, dan `src/app/internal/actions/users.ts`.

pub mod cookie;
pub mod crypto;

use serde::Deserialize;
use worker::{D1Database, Env, Request};

use crate::db::{ji64, jstr};
use crate::domain::roles::{
    can_open, effective_roles, escape_like, format_phone, is_valid_login_id, module_home, module_of,
    normalize_login_id, normalize_phone, parse_roles_json, safe_next, weak_pin, ModuleKey, Via, MODULES,
};

pub const LOGIN_WINDOW_SECS: i64 = 15 * 60;
pub const MAX_FAILS_IP: i64 = 10;
pub const MAX_FAILS_ACCOUNT: i64 = 5;

#[derive(Debug, Clone)]
pub struct CurrentUser {
    pub id: i64,
    pub email: Option<String>,
    pub phone: Option<String>,
    pub name: String,
    pub roles: Vec<String>,
    pub all_roles: Vec<String>,
    pub driver_id: Option<String>,
    pub via: Via,
    pub must_change_password: bool,
}

impl CurrentUser {
    pub fn handle(&self) -> String {
        if let Some(ref e) = self.email {
            if !e.is_empty() {
                return e.clone();
            }
        }
        format_phone(self.phone.as_deref())
    }

    pub fn first_name(&self) -> &str {
        self.name.split_whitespace().next().unwrap_or(&self.name)
    }
}

#[derive(Debug, Deserialize)]
struct UserRow {
    id: i64,
    email: Option<String>,
    phone: Option<String>,
    name: String,
    password_hash: Option<String>,
    pin_hash: Option<String>,
    driver_id: Option<String>,
    roles: String,
    must_change_password: Option<i64>,
    updated_at: Option<i64>,
}

#[derive(Debug, Deserialize)]
struct AttemptRow {
    count: i64,
    window_start: i64,
}

pub fn auth_secret(env: &Env) -> Result<String, String> {
    if let Ok(s) = env.secret("AUTH_SECRET") {
        let v = s.to_string();
        if v.len() >= 32 {
            return Ok(v);
        }
    }
    if let Ok(v) = env.var("AUTH_SECRET") {
        let s = v.to_string();
        if s.len() >= 32 {
            return Ok(s);
        }
    }
    Err("Server belum siap: kunci AUTH_SECRET belum dipasang atau kurang dari 32 karakter.".to_string())
}

pub fn is_secure_request(req: &Request) -> bool {
    if let Ok(url) = req.url() {
        if url.scheme() == "https" {
            return true;
        }
    }
    req.headers()
        .get("x-forwarded-proto")
        .ok()
        .flatten()
        .map(|v| v.eq_ignore_ascii_case("https"))
        .unwrap_or(false)
}

pub fn client_ip(req: &Request) -> String {
    if let Ok(Some(ip)) = req.headers().get("cf-connecting-ip") {
        let trimmed = ip.trim();
        if !trimmed.is_empty() {
            return trimmed.to_string();
        }
    }
    if let Ok(Some(xff)) = req.headers().get("x-forwarded-for") {
        if let Some(first) = xff.split(',').next() {
            let trimmed = first.trim();
            if !trimmed.is_empty() {
                return trimmed.to_string();
            }
        }
    }
    "lokal".to_string()
}

pub async fn get_current_user(req: &Request, env: &Env, db: &D1Database) -> Option<CurrentUser> {
    let secret = auth_secret(env).ok()?;
    let cookie_hdr = req.headers().get("cookie").ok().flatten();
    let token = cookie::read_cookie(cookie_hdr.as_deref(), cookie::SESSION_COOKIE)?;
    let now = crypto::now_unix_secs();
    let session = crypto::verify_session(&token, &secret, now)?;
    let uid: i64 = session.sub.parse().ok()?;

    let row: Option<UserRow> = db
        .prepare(
            "SELECT id, email, phone, name, password_hash, pin_hash, driver_id, roles, must_change_password, updated_at
             FROM users WHERE id = ?1 LIMIT 1",
        )
        .bind(&[ji64(uid)])
        .ok()?
        .first(None)
        .await
        .ok()?;
    let user = row?;

    // Token yang dibuat sebelum kata sandi/PIN diubah dianggap kedaluwarsa.
    if let (Some(iat), Some(updated)) = (session.iat, user.updated_at) {
        if iat < updated {
            return None;
        }
    }
    // Cara masuk yang dicabut dari akun menggugurkan sesi dengan cara tersebut.
    match session.via {
        Via::Pin => {
            if user.pin_hash.as_deref().unwrap_or("").is_empty()
                || user.phone.as_deref().unwrap_or("").is_empty()
            {
                return None;
            }
        }
        Via::Pw => {
            if user.password_hash.as_deref().unwrap_or("").is_empty()
                || user.email.as_deref().unwrap_or("").is_empty()
            {
                return None;
            }
        }
    }

    let all_roles = parse_roles_json(&user.roles);
    let roles = effective_roles(&all_roles, session.via);
    Some(CurrentUser {
        id: user.id,
        email: user.email,
        phone: user.phone,
        name: user.name,
        roles,
        all_roles,
        driver_id: user.driver_id.filter(|s| !s.is_empty()),
        via: session.via,
        must_change_password: user.must_change_password.unwrap_or(0) != 0,
    })
}

async fn locked_for(db: &D1Database, keys: &[(&str, i64)], now: i64) -> i64 {
    let mut wait = 0i64;
    for &(key, max) in keys {
        if let Ok(stmt) = db
            .prepare("SELECT count, window_start FROM login_attempts WHERE key = ?1 LIMIT 1")
            .bind(&[jstr(key)])
        {
            if let Ok(Some(a)) = stmt.first::<AttemptRow>(None).await {
                if now - a.window_start < LOGIN_WINDOW_SECS && a.count >= max {
                    let rem = LOGIN_WINDOW_SECS - (now - a.window_start);
                    let mins = (rem + 59) / 60;
                    if mins > wait {
                        wait = mins;
                    }
                }
            }
        }
    }
    wait
}

async fn record_fail(db: &D1Database, keys: &[&str], now: i64) {
    for &key in keys {
        let existing: Option<AttemptRow> = match db
            .prepare("SELECT count, window_start FROM login_attempts WHERE key = ?1 LIMIT 1")
            .bind(&[jstr(key)])
        {
            Ok(stmt) => stmt.first(None).await.ok().flatten(),
            Err(_) => None,
        };
        let fresh = match existing {
            None => true,
            Some(a) => now - a.window_start >= LOGIN_WINDOW_SECS,
        };
        let sql = if fresh {
            "INSERT INTO login_attempts (key, count, window_start) VALUES (?1, 1, ?2)
             ON CONFLICT(key) DO UPDATE SET count = 1, window_start = ?2"
        } else {
            "INSERT INTO login_attempts (key, count, window_start) VALUES (?1, 1, ?2)
             ON CONFLICT(key) DO UPDATE SET count = count + 1"
        };
        if let Ok(stmt) = db.prepare(sql).bind(&[jstr(key), ji64(now)]) {
            let _ = stmt.run().await;
        }
    }
}

async fn clear_attempt(db: &D1Database, key: &str) {
    if let Ok(stmt) = db
        .prepare("DELETE FROM login_attempts WHERE key = ?1")
        .bind(&[jstr(key)])
    {
        let _ = stmt.run().await;
    }
}

pub struct LoginSuccess {
    pub token: String,
    pub redirect_to: String,
}

pub async fn login_pin(
    db: &D1Database,
    env: &Env,
    ip: &str,
    phone_raw: &str,
    pin_raw: &str,
    next_raw: Option<&str>,
) -> Result<LoginSuccess, String> {
    let Some(phone) = normalize_phone(phone_raw) else {
        return Err("Nomor HP tidak valid. Contoh: 0812 3456 7890.".to_string());
    };
    let pin = pin_raw.trim();
    // PIN baru selalu 6 angka; PIN lama dari app kirim boleh 4–6 angka.
    if !(4..=6).contains(&pin.len()) || !pin.chars().all(|c| c.is_ascii_digit()) {
        return Err("PIN terdiri dari 4–6 angka.".to_string());
    }

    let now = crypto::now_unix_secs();
    let ip_key = format!("login:{ip}");
    let acc_key = format!("pin:{phone}");
    let wait = locked_for(db, &[(&ip_key, MAX_FAILS_IP), (&acc_key, MAX_FAILS_ACCOUNT)], now).await;
    if wait > 0 {
        return Err(format!(
            "Terlalu banyak percobaan. Coba lagi dalam {wait} menit, atau minta admin mengatur ulang PIN Anda."
        ));
    }

    let user: Option<UserRow> = db
        .prepare(
            "SELECT id, email, phone, name, password_hash, pin_hash, driver_id, roles, must_change_password, updated_at
             FROM users WHERE phone = ?1 LIMIT 1",
        )
        .bind(&[jstr(&phone)])
        .map_err(|e| e.to_string())?
        .first(None)
        .await
        .map_err(|e| e.to_string())?;

    let ok = match user.as_ref().and_then(|u| u.pin_hash.as_deref()) {
        Some(hash) => crypto::verify_password(pin, hash).await,
        None => false,
    };
    let Some(user) = user.filter(|_| ok) else {
        record_fail(db, &[&ip_key, &acc_key], now).await;
        return Err("Nomor HP atau PIN salah.".to_string());
    };

    let all_roles = parse_roles_json(&user.roles);
    let roles = effective_roles(&all_roles, Via::Pin);
    let target = if can_open(&roles, ModuleKey::Sopir) {
        Some(ModuleKey::Sopir)
    } else {
        MODULES.iter().find(|m| m.pin && can_open(&roles, m.key)).map(|m| m.key)
    };
    let Some(target) = target else {
        return Err("Akun ini belum diberi peran operasional, gudang, atau sopir. Minta pemilik mengatur perannya.".to_string());
    };

    clear_attempt(db, &acc_key).await;
    // PIN format lama disimpan ulang dengan format sekarang; updated_at tetap supaya sesi lain tidak ikut keluar.
    // Gagal menyimpan tidak menggagalkan login: format lama tetap terbaca lain kali.
    if user.pin_hash.as_deref().is_some_and(crypto::is_legacy_hash) {
        if let Ok(new_hash) = crypto::hash_password(pin).await {
            if let Ok(stmt) = db.prepare("UPDATE users SET pin_hash = ?1 WHERE id = ?2").bind(&[jstr(&new_hash), ji64(user.id)]) {
                let _ = stmt.run().await;
            }
        }
    }
    let secret = auth_secret(env)?;
    let token = crypto::sign_session(&user.id.to_string(), Via::Pin, &secret, now)?;
    let dest = if target == ModuleKey::Sopir {
        safe_next(next_raw, &roles).unwrap_or_else(|| module_home(target).to_string())
    } else {
        module_home(target).to_string()
    };

    Ok(LoginSuccess {
        token,
        redirect_to: dest,
    })
}

pub async fn login_email(
    db: &D1Database,
    env: &Env,
    ip: &str,
    identifier_raw: &str,
    password: &str,
    next_raw: Option<&str>,
) -> Result<LoginSuccess, String> {
    let identifier = normalize_login_id(identifier_raw);
    if identifier.is_empty() || password.is_empty() {
        return Err("Email/username dan password wajib diisi.".to_string());
    }
    if !is_valid_login_id(&identifier) {
        return Err("Masukkan email atau username yang valid.".to_string());
    }

    let now = crypto::now_unix_secs();
    let ip_key = format!("login:{ip}");
    let acc_key = format!("email:{identifier}");
    let wait = locked_for(db, &[(&ip_key, MAX_FAILS_IP), (&acc_key, MAX_FAILS_ACCOUNT)], now).await;
    if wait > 0 {
        return Err(format!("Terlalu banyak percobaan gagal. Coba lagi dalam {wait} menit."));
    }

    let mut user: Option<UserRow> = db
        .prepare(
            "SELECT id, email, phone, name, password_hash, pin_hash, driver_id, roles, must_change_password, updated_at
             FROM users WHERE email = ?1 LIMIT 1",
        )
        .bind(&[jstr(&identifier)])
        .map_err(|e| e.to_string())?
        .first(None)
        .await
        .map_err(|e| e.to_string())?;

    if user.is_none() && !identifier.contains('@') {
        let prefix = format!("{}@%", escape_like(&identifier));
        let matches: Vec<UserRow> = db
            .prepare(
                "SELECT id, email, phone, name, password_hash, pin_hash, driver_id, roles, must_change_password, updated_at
                 FROM users WHERE lower(email) LIKE ?1 ESCAPE '\\'",
            )
            .bind(&[jstr(&prefix)])
            .map_err(|e| e.to_string())?
            .all()
            .await
            .map_err(|e| e.to_string())?
            .results()
            .map_err(|e| e.to_string())?;
        let needle = format!("{identifier}@");
        let exact: Vec<UserRow> = matches
            .into_iter()
            .filter(|u| u.email.as_deref().unwrap_or("").trim().to_ascii_lowercase().starts_with(&needle))
            .collect();
        if exact.len() == 1 {
            user = exact.into_iter().next();
        }
    }

    let ok = match user.as_ref().and_then(|u| u.password_hash.as_deref()) {
        Some(hash) => crypto::verify_password(password, hash).await,
        None => false,
    };
    let Some(user) = user.filter(|_| ok) else {
        record_fail(db, &[&ip_key, &acc_key], now).await;
        return Err("Email/username atau password salah.".to_string());
    };

    let roles = parse_roles_json(&user.roles);
    let mod_def = module_of(ModuleKey::Sopir);
    if !can_open(&roles, ModuleKey::Sopir) {
        return Err(format!(
            "Akun ini tidak punya akses ke aplikasi {}. Kembali ke halaman awal untuk memilih aplikasi lain.",
            mod_def.label
        ));
    }

    clear_attempt(db, &acc_key).await;
    let secret = auth_secret(env)?;
    let token = crypto::sign_session(&user.id.to_string(), Via::Pw, &secret, now)?;
    let dest = safe_next(next_raw, &roles).unwrap_or_else(|| module_home(ModuleKey::Sopir).to_string());
    let redirect_to = if user.must_change_password.unwrap_or(0) != 0 {
        let encoded = percent_encoding::utf8_percent_encode(&dest, percent_encoding::NON_ALPHANUMERIC);
        format!("/internal/ganti-password?next={encoded}")
    } else {
        dest
    };

    Ok(LoginSuccess { token, redirect_to })
}

pub async fn update_profile(db: &D1Database, user_id: i64, name_raw: &str) -> Result<String, String> {
    let name = name_raw.trim();
    if name.chars().count() < 2 {
        return Err("Nama minimal 2 huruf.".to_string());
    }
    let name_clipped: String = name.chars().take(80).collect();
    // Jangan ubah updated_at agar sesi tetap berlaku.
    db.prepare("UPDATE users SET name = ?1 WHERE id = ?2")
        .bind(&[jstr(&name_clipped), ji64(user_id)])
        .map_err(|e| e.to_string())?
        .run()
        .await
        .map_err(|e| e.to_string())?;
    Ok("Nama diperbarui.".to_string())
}

pub async fn change_pin(
    db: &D1Database,
    env: &Env,
    me: &CurrentUser,
    current_raw: &str,
    next_raw: &str,
    confirm_raw: &str,
) -> Result<(String, String), String> {
    let current = current_raw.trim();
    let next = next_raw.trim();
    let confirm = confirm_raw.trim();
    if let Some(msg) = weak_pin(next) {
        return Err(msg.to_string());
    }
    if next != confirm {
        return Err("Ulangi PIN baru dengan angka yang sama.".to_string());
    }
    let user: Option<UserRow> = db
        .prepare(
            "SELECT id, email, phone, name, password_hash, pin_hash, driver_id, roles, must_change_password, updated_at
             FROM users WHERE id = ?1 LIMIT 1",
        )
        .bind(&[ji64(me.id)])
        .map_err(|e| e.to_string())?
        .first(None)
        .await
        .map_err(|e| e.to_string())?;
    let Some(pin_hash) = user.and_then(|u| u.pin_hash) else {
        return Err("PIN saat ini salah.".to_string());
    };
    if !crypto::verify_password(current, &pin_hash).await {
        return Err("PIN saat ini salah.".to_string());
    }
    let new_hash = crypto::hash_password(next).await?;
    let now = crypto::now_unix_secs();
    db.prepare("UPDATE users SET pin_hash = ?1, updated_at = ?2 WHERE id = ?3")
        .bind(&[jstr(&new_hash), ji64(now), ji64(me.id)])
        .map_err(|e| e.to_string())?
        .run()
        .await
        .map_err(|e| e.to_string())?;

    let secret = auth_secret(env)?;
    let new_token = crypto::sign_session(&me.id.to_string(), me.via, &secret, now)?;
    Ok(("PIN diganti. Sesi di HP lain sudah dikeluarkan.".to_string(), new_token))
}

pub async fn change_password(
    db: &D1Database,
    env: &Env,
    me: &CurrentUser,
    current: &str,
    next: &str,
    confirm: &str,
) -> Result<(String, String), String> {
    if next.chars().count() < 6 || next.chars().count() > 200 {
        return Err("Password minimal 6 karakter.".to_string());
    }
    if next != confirm {
        return Err("Konfirmasi password tidak sama.".to_string());
    }
    let user: Option<UserRow> = db
        .prepare(
            "SELECT id, email, phone, name, password_hash, pin_hash, driver_id, roles, must_change_password, updated_at
             FROM users WHERE id = ?1 LIMIT 1",
        )
        .bind(&[ji64(me.id)])
        .map_err(|e| e.to_string())?
        .first(None)
        .await
        .map_err(|e| e.to_string())?;
    let Some(pw_hash) = user.and_then(|u| u.password_hash) else {
        return Err("Password saat ini salah.".to_string());
    };
    if !crypto::verify_password(current, &pw_hash).await {
        return Err("Password saat ini salah.".to_string());
    }
    if crypto::verify_password(next, &pw_hash).await {
        return Err("Password baru harus berbeda dari password sementara/lama.".to_string());
    }
    let new_hash = crypto::hash_password(next).await?;
    let now = crypto::now_unix_secs();
    db.prepare("UPDATE users SET password_hash = ?1, must_change_password = 0, updated_at = ?2 WHERE id = ?3")
        .bind(&[jstr(&new_hash), ji64(now), ji64(me.id)])
        .map_err(|e| e.to_string())?
        .run()
        .await
        .map_err(|e| e.to_string())?;

    let secret = auth_secret(env)?;
    let new_token = crypto::sign_session(&me.id.to_string(), me.via, &secret, now)?;
    Ok(("Password diganti. Sesi di perangkat lain sudah dikeluarkan.".to_string(), new_token))
}
