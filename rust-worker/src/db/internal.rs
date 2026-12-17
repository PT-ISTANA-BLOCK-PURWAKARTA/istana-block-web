//! Query & mutasi Portal Internal (`/internal`, `/internal/ganti-password`, `/internal/pengguna`).
//! Paritas 1:1 dengan `src/lib/mail/access.ts` dan `src/app/internal/actions/users.ts`.

use std::collections::HashMap;
use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use serde::Deserialize;
use worker::{Bucket, D1Database};

use crate::auth::crypto::{hash_password, now_unix_secs, verify_password};
use crate::auth::CurrentUser;
use crate::db::{ji64, jopt_str, jstr};
use crate::domain::roles::{
    format_phone, generate_temp_password, is_valid_login_id, normalize_login_id, normalize_phone,
    normalize_roles, parse_roles_json, weak_pin, FIELD_ROLES, TEMP_PASSWORD_LENGTH,
};
use crate::media::{delete_image, save_signature_png};

pub const OTHER_BOX: &str = "lainnya";

#[derive(Debug, Clone)]
pub struct MailBoxSummary {
    pub address: String,
    pub unread: i64,
}

#[derive(Debug, Clone)]
pub struct ManagedUser {
    pub id: i64,
    pub name: String,
    pub email: Option<String>,
    pub phone: Option<String>,
    pub roles: Vec<String>,
    pub driver_id: Option<String>,
    pub signature_key: Option<String>,
    pub job_title: String,
    pub sign_title: String,
    pub created_at: i64,
}

#[derive(Debug, Clone)]
pub struct DriverOption {
    pub id: String,
    pub name: String,
    pub phone: String,
    pub linked_to: Option<String>,
}

#[derive(Debug, Clone)]
pub struct SecretBanner {
    pub label: String,
    pub login: String,
    pub value: String,
}

#[derive(Debug, Deserialize)]
struct BoxRow {
    address: String,
}

#[derive(Debug, Deserialize)]
struct UnreadRow {
    mailbox: String,
    n: i64,
}

#[derive(Debug, Deserialize)]
struct UserListRow {
    id: i64,
    name: String,
    email: Option<String>,
    phone: Option<String>,
    roles: String,
    driver_id: Option<String>,
    signature_key: Option<String>,
    job_title: Option<String>,
    sign_title: Option<String>,
    created_at: Option<i64>,
}

#[derive(Debug, Deserialize)]
struct DriverListRow {
    id: String,
    name: String,
    phone: Option<String>,
    active: Option<i64>,
}

#[derive(Debug, Deserialize)]
struct UserEditRow {
    id: i64,
    name: String,
    email: Option<String>,
    phone: Option<String>,
    password_hash: Option<String>,
    roles: String,
    signature_key: Option<String>,
}

#[derive(Debug, Deserialize)]
struct NameRow {
    name: String,
}

/// Kotak surat @istanablock.com yang boleh dibuka pengguna (untuk tombol cepat di `/internal`).
pub async fn mailboxes_for(db: &D1Database, user: &CurrentUser) -> Vec<MailBoxSummary> {
    let rows: Vec<BoxRow> = match db
        .prepare(
            "SELECT b.address FROM mail_boxes b
             JOIN mail_box_users u ON u.address = b.address
             WHERE u.user_id = ?1
             ORDER BY b.address ASC",
        )
        .bind(&[ji64(user.id)])
    {
        Ok(stmt) => stmt
            .all()
            .await
            .ok()
            .and_then(|r| r.results().ok())
            .unwrap_or_default(),
        Err(_) => Vec::new(),
    };

    let mut addresses: Vec<String> = rows.into_iter().map(|r| r.address).collect();
    if user.roles.iter().any(|r| r == "owner") {
        addresses.push(OTHER_BOX.to_string());
    }
    if addresses.is_empty() {
        return Vec::new();
    }

    let unread_rows: Vec<UnreadRow> = db
        .prepare("SELECT mailbox, COUNT(*) AS n FROM mail_messages WHERE folder = 'masuk' AND read_at IS NULL GROUP BY mailbox")
        .all()
        .await
        .ok()
        .and_then(|r| r.results().ok())
        .unwrap_or_default();
    let unread_map: HashMap<String, i64> = unread_rows
        .into_iter()
        .map(|r| (r.mailbox, r.n))
        .collect();

    addresses
        .into_iter()
        .map(|address| {
            let unread = *unread_map.get(&address).unwrap_or(&0);
            MailBoxSummary { address, unread }
        })
        .collect()
}

pub async fn list_users_and_drivers(
    db: &D1Database,
) -> Result<(Vec<ManagedUser>, Vec<DriverOption>, HashMap<String, String>), String> {
    let user_rows: Vec<UserListRow> = db
        .prepare(
            "SELECT id, name, email, phone, roles, driver_id, signature_key, job_title, sign_title, created_at
             FROM users
             ORDER BY id ASC",
        )
        .all()
        .await
        .map_err(|e| e.to_string())?
        .results()
        .map_err(|e| e.to_string())?;

    let driver_rows: Vec<DriverListRow> = db
        .prepare("SELECT id, name, phone, active FROM ops_drivers ORDER BY name ASC")
        .all()
        .await
        .map_err(|e| e.to_string())?
        .results()
        .map_err(|e| e.to_string())?;

    let users: Vec<ManagedUser> = user_rows
        .into_iter()
        .map(|u| ManagedUser {
            id: u.id,
            name: u.name,
            email: u.email.filter(|s| !s.is_empty()),
            phone: u.phone.filter(|s| !s.is_empty()),
            roles: parse_roles_json(&u.roles),
            driver_id: u.driver_id.filter(|s| !s.is_empty()),
            signature_key: u.signature_key.filter(|s| !s.is_empty()),
            job_title: u.job_title.unwrap_or_default(),
            sign_title: u.sign_title.unwrap_or_default(),
            created_at: u.created_at.unwrap_or(0),
        })
        .collect();

    let mut linked: HashMap<String, String> = HashMap::new();
    for u in &users {
        if let Some(ref did) = u.driver_id {
            linked.insert(did.clone(), u.name.clone());
        }
    }

    let mut driver_name: HashMap<String, String> = HashMap::new();
    let mut options: Vec<DriverOption> = Vec::new();
    for d in driver_rows {
        driver_name.insert(d.id.clone(), d.name.clone());
        let is_active = d.active.unwrap_or(1) != 0;
        if is_active || linked.contains_key(&d.id) {
            options.push(DriverOption {
                linked_to: linked.get(&d.id).cloned(),
                id: d.id,
                name: d.name,
                phone: d.phone.unwrap_or_default(),
            });
        }
    }

    Ok((users, options, driver_name))
}

async fn load_user_edit(db: &D1Database, id: i64) -> Result<Option<UserEditRow>, String> {
    db.prepare("SELECT id, name, email, phone, password_hash, roles, signature_key FROM users WHERE id = ?1 LIMIT 1")
        .bind(&[ji64(id)])
        .map_err(|e| e.to_string())?
        .first(None)
        .await
        .map_err(|e| e.to_string())
}

async fn check_roles(
    db: &D1Database,
    roles: &[String],
    office_login: bool,
    driver_id: Option<&str>,
    exclude_user_id: Option<i64>,
) -> Result<(), String> {
    if roles.is_empty() {
        return Err("Pilih minimal satu peran.".to_string());
    }
    if !office_login && roles.iter().any(|r| !FIELD_ROLES.contains(&r.as_str())) {
        return Err("Peran pemilik, situs, dan keuangan butuh akun email/username & password. Untuk akun nomor HP, pilih operasional, gudang, atau sopir.".to_string());
    }
    if roles.iter().any(|r| r == "sopir") {
        let Some(did) = driver_id.filter(|s| !s.is_empty()) else {
            return Err("Pilih data sopir untuk akun berperan sopir.".to_string());
        };
        let drv: Option<NameRow> = db
            .prepare("SELECT name FROM ops_drivers WHERE id = ?1 LIMIT 1")
            .bind(&[jstr(did)])
            .map_err(|e| e.to_string())?
            .first(None)
            .await
            .map_err(|e| e.to_string())?;
        let Some(drv) = drv else {
            return Err("Data sopir tidak ditemukan.".to_string());
        };
        let taken: Option<NameRow> = if let Some(uid) = exclude_user_id {
            db.prepare("SELECT name FROM users WHERE driver_id = ?1 AND id != ?2 LIMIT 1")
                .bind(&[jstr(did), ji64(uid)])
                .map_err(|e| e.to_string())?
                .first(None)
                .await
                .map_err(|e| e.to_string())?
        } else {
            db.prepare("SELECT name FROM users WHERE driver_id = ?1 LIMIT 1")
                .bind(&[jstr(did)])
                .map_err(|e| e.to_string())?
                .first(None)
                .await
                .map_err(|e| e.to_string())?
        };
        if let Some(t) = taken {
            return Err(format!("Sopir {} sudah terhubung ke akun {}.", drv.name, t.name));
        }
    }
    Ok(())
}

async fn check_phone_pin(
    db: &D1Database,
    phone_raw: &str,
    pin: &str,
    exclude_user_id: Option<i64>,
) -> Result<String, String> {
    let Some(phone) = normalize_phone(phone_raw) else {
        return Err("Nomor HP tidak valid. Contoh: 0812 3456 7890.".to_string());
    };
    if let Some(msg) = weak_pin(pin) {
        return Err(msg.to_string());
    }
    let taken: Option<NameRow> = if let Some(uid) = exclude_user_id {
        db.prepare("SELECT name FROM users WHERE phone = ?1 AND id != ?2 LIMIT 1")
            .bind(&[jstr(&phone), ji64(uid)])
            .map_err(|e| e.to_string())?
            .first(None)
            .await
            .map_err(|e| e.to_string())?
    } else {
        db.prepare("SELECT name FROM users WHERE phone = ?1 LIMIT 1")
            .bind(&[jstr(&phone)])
            .map_err(|e| e.to_string())?
            .first(None)
            .await
            .map_err(|e| e.to_string())?
    };
    if let Some(t) = taken {
        return Err(format!("Nomor {} sudah dipakai akun {}.", format_phone(Some(&phone)), t.name));
    }
    Ok(phone)
}

pub async fn create_user_office(
    db: &D1Database,
    name: &str,
    raw_login: &str,
    password: &str,
    raw_roles: &[String],
    driver_id: Option<&str>,
) -> Result<(String, SecretBanner), String> {
    let name = name.trim();
    if name.len() < 2 || name.len() > 80 {
        return Err("Nama wajib diisi (2–80 huruf).".to_string());
    }
    if !is_valid_login_id(raw_login) {
        return Err("Email atau username tidak valid. Username: huruf kecil, angka, titik, garis bawah, atau tanda hubung (2–64 huruf), tanpa spasi.".to_string());
    }
    let login = normalize_login_id(raw_login);
    if password.len() < 6 || password.len() > 200 {
        return Err("Password minimal 6 karakter.".to_string());
    }
    let roles = normalize_roles(raw_roles);
    let eff_driver = if roles.iter().any(|r| r == "sopir") {
        driver_id.filter(|s| !s.is_empty())
    } else {
        None
    };
    check_roles(db, &roles, true, eff_driver, None).await?;

    let existing: Option<NameRow> = db
        .prepare("SELECT name FROM users WHERE lower(email) = ?1 LIMIT 1")
        .bind(&[jstr(&login)])
        .map_err(|e| e.to_string())?
        .first(None)
        .await
        .map_err(|e| e.to_string())?;
    if existing.is_some() {
        return Err("Email atau username sudah terdaftar.".to_string());
    }

    let hash = hash_password(password).await?;
    let roles_json = serde_json::to_string(&roles).map_err(|e| e.to_string())?;
    let now = now_unix_secs();
    db.prepare(
        "INSERT INTO users (name, email, password_hash, must_change_password, roles, driver_id, created_at, updated_at)
         VALUES (?1, ?2, ?3, 1, ?4, ?5, ?6, ?6)",
    )
    .bind(&[
        jstr(name),
        jstr(&login),
        jstr(&hash),
        jstr(&roles_json),
        jopt_str(eff_driver),
        ji64(now),
    ])
    .map_err(|e| e.to_string())?
    .run()
    .await
    .map_err(|e| e.to_string())?;

    let msg = format!(
        "Akun {name} ({login}) dibuat. Berikan password sementara di bawah langsung ke yang bersangkutan; saat pertama masuk ia wajib membuat password baru. Password ini tidak ditampilkan lagi."
    );
    let secret = SecretBanner {
        label: format!("Password sementara {name}"),
        login,
        value: password.to_string(),
    };
    Ok((msg, secret))
}

pub async fn create_user_field(
    db: &D1Database,
    name: &str,
    phone_raw: &str,
    pin: &str,
    raw_roles: &[String],
    driver_id: Option<&str>,
) -> Result<String, String> {
    let name = name.trim();
    if name.len() < 2 || name.len() > 80 {
        return Err("Nama wajib diisi (2–80 huruf).".to_string());
    }
    let pin = pin.trim();
    let phone = check_phone_pin(db, phone_raw, pin, None).await?;
    let roles = normalize_roles(raw_roles);
    let eff_driver = if roles.iter().any(|r| r == "sopir") {
        driver_id.filter(|s| !s.is_empty())
    } else {
        None
    };
    check_roles(db, &roles, false, eff_driver, None).await?;

    let hash = hash_password(pin).await?;
    let roles_json = serde_json::to_string(&roles).map_err(|e| e.to_string())?;
    let now = now_unix_secs();
    db.prepare(
        "INSERT INTO users (name, phone, pin_hash, roles, driver_id, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)",
    )
    .bind(&[
        jstr(name),
        jstr(&phone),
        jstr(&hash),
        jstr(&roles_json),
        jopt_str(eff_driver),
        ji64(now),
    ])
    .map_err(|e| e.to_string())?
    .run()
    .await
    .map_err(|e| e.to_string())?;

    Ok(format!(
        "Akun {name} dibuat. Ia masuk ke Operasional dengan nomor {} dan PIN yang Anda berikan.",
        format_phone(Some(&phone))
    ))
}

pub async fn update_user_login(db: &D1Database, id: i64, raw_login: &str) -> Result<String, String> {
    let Some(user) = load_user_edit(db, id).await? else {
        return Err("Akun tidak ditemukan.".to_string());
    };
    let Some(old_email) = user.email.filter(|s| !s.is_empty()) else {
        return Err("Akun ini masuk dengan nomor HP + PIN, tidak memakai email/username.".to_string());
    };
    if !is_valid_login_id(raw_login) {
        return Err("Email atau username tidak valid. Username: huruf kecil, angka, titik, garis bawah, atau tanda hubung (2–64 huruf), tanpa spasi.".to_string());
    }
    let next = normalize_login_id(raw_login);
    if next == old_email.to_ascii_lowercase() {
        return Ok(format!("Email/username {} tidak berubah.", user.name));
    }
    let taken: Option<NameRow> = db
        .prepare("SELECT name FROM users WHERE lower(email) = ?1 AND id != ?2 LIMIT 1")
        .bind(&[jstr(&next), ji64(id)])
        .map_err(|e| e.to_string())?
        .first(None)
        .await
        .map_err(|e| e.to_string())?;
    if let Some(t) = taken {
        return Err(format!("“{next}” sudah dipakai akun {}.", t.name));
    }
    let now = now_unix_secs();
    db.prepare("UPDATE users SET email = ?1, updated_at = ?2 WHERE id = ?3")
        .bind(&[jstr(&next), ji64(now), ji64(id)])
        .map_err(|e| e.to_string())?
        .run()
        .await
        .map_err(|e| e.to_string())?;
    let old_key = format!("email:{}", old_email.to_ascii_lowercase());
    let _ = db
        .prepare("DELETE FROM login_attempts WHERE key = ?1")
        .bind(&[jstr(&old_key)])
        .map_err(|e| e.to_string())?
        .run()
        .await;
    Ok(format!(
        "{} sekarang masuk dengan “{next}” (sebelumnya {old_email}). Password tidak berubah.",
        user.name
    ))
}

pub async fn update_user_titles(
    db: &D1Database,
    id: i64,
    job_title: &str,
    sign_title: &str,
) -> Result<String, String> {
    let Some(user) = load_user_edit(db, id).await? else {
        return Err("Akun tidak ditemukan.".to_string());
    };
    let jt: String = job_title.trim().chars().take(80).collect();
    let st: String = sign_title.trim().chars().take(80).collect();
    db.prepare("UPDATE users SET job_title = ?1, sign_title = ?2 WHERE id = ?3")
        .bind(&[jstr(&jt), jstr(&st), ji64(id)])
        .map_err(|e| e.to_string())?
        .run()
        .await
        .map_err(|e| e.to_string())?;
    let suffix = if jt.is_empty() && st.is_empty() {
        " (mengikuti peran)"
    } else {
        ""
    };
    Ok(format!("Jabatan {} disimpan{suffix}.", user.name))
}

pub async fn update_user_roles(
    db: &D1Database,
    me_id: i64,
    id: i64,
    raw_roles: &[String],
    driver_id: Option<&str>,
) -> Result<String, String> {
    let roles = normalize_roles(raw_roles);
    if id == me_id && !roles.iter().any(|r| r == "owner") {
        return Err("Peran pemilik tidak bisa dilepas dari akun sendiri.".to_string());
    }
    let Some(user) = load_user_edit(db, id).await? else {
        return Err("Pengguna tidak ditemukan.".to_string());
    };
    let office_login = user.email.as_deref().is_some_and(|s| !s.is_empty());
    let eff_driver = if roles.iter().any(|r| r == "sopir") {
        driver_id.filter(|s| !s.is_empty())
    } else {
        None
    };
    check_roles(db, &roles, office_login, eff_driver, Some(id)).await?;
    let roles_json = serde_json::to_string(&roles).map_err(|e| e.to_string())?;
    // Sengaja tidak mengubah updated_at agar sesi aktif tetap berlaku; peran dibaca ulang tiap request.
    db.prepare("UPDATE users SET roles = ?1, driver_id = ?2 WHERE id = ?3")
        .bind(&[jstr(&roles_json), jopt_str(eff_driver), ji64(id)])
        .map_err(|e| e.to_string())?
        .run()
        .await
        .map_err(|e| e.to_string())?;
    Ok(format!("Peran {} diperbarui.", user.name))
}

pub async fn reset_user_password(
    db: &D1Database,
    me_id: i64,
    id: i64,
) -> Result<(String, SecretBanner), String> {
    if id == me_id {
        return Err("Ganti password Anda sendiri lewat Akun saya.".to_string());
    }
    let Some(user) = load_user_edit(db, id).await? else {
        return Err("Akun tidak ditemukan.".to_string());
    };
    let Some(email) = user.email.filter(|s| !s.is_empty()) else {
        return Err("Akun ini tidak memakai email/username.".to_string());
    };
    let temp = generate_temp_password(TEMP_PASSWORD_LENGTH);
    let hash = hash_password(&temp).await?;
    let now = now_unix_secs();
    db.prepare("UPDATE users SET password_hash = ?1, must_change_password = 1, updated_at = ?2 WHERE id = ?3")
        .bind(&[jstr(&hash), ji64(now), ji64(id)])
        .map_err(|e| e.to_string())?
        .run()
        .await
        .map_err(|e| e.to_string())?;
    let key = format!("email:{}", email.to_ascii_lowercase());
    let _ = db
        .prepare("DELETE FROM login_attempts WHERE key = ?1")
        .bind(&[jstr(&key)])
        .map_err(|e| e.to_string())?
        .run()
        .await;
    let msg = format!(
        "Password sementara {} ({email}) dibuat. Berikan langsung ke yang bersangkutan; saat masuk ia wajib membuat password baru. Password ini tidak ditampilkan lagi.",
        user.name
    );
    let secret = SecretBanner {
        label: format!("Password sementara {}", user.name),
        login: email,
        value: temp,
    };
    Ok((msg, secret))
}

pub async fn set_user_pin(
    db: &D1Database,
    id: i64,
    phone_raw: &str,
    pin: &str,
) -> Result<String, String> {
    let Some(user) = load_user_edit(db, id).await? else {
        return Err("Pengguna tidak ditemukan.".to_string());
    };
    let roles = parse_roles_json(&user.roles);
    if !roles.iter().any(|r| FIELD_ROLES.contains(&r.as_str())) {
        return Err("Beri dulu peran operasional, gudang, atau sopir. Nomor HP & PIN hanya untuk aplikasi Operasional.".to_string());
    }
    let effective_raw = if phone_raw.trim().is_empty() {
        user.phone.as_deref().unwrap_or("")
    } else {
        phone_raw
    };
    let pin = pin.trim();
    let phone = check_phone_pin(db, effective_raw, pin, Some(id)).await?;
    let hash = hash_password(pin).await?;
    let now = now_unix_secs();
    db.prepare("UPDATE users SET phone = ?1, pin_hash = ?2, updated_at = ?3 WHERE id = ?4")
        .bind(&[jstr(&phone), jstr(&hash), ji64(now), ji64(id)])
        .map_err(|e| e.to_string())?
        .run()
        .await
        .map_err(|e| e.to_string())?;
    let key = format!("pin:{phone}");
    let _ = db
        .prepare("DELETE FROM login_attempts WHERE key = ?1")
        .bind(&[jstr(&key)])
        .map_err(|e| e.to_string())?
        .run()
        .await;
    Ok(format!(
        "PIN {} diatur (nomor {}). Berikan PIN-nya langsung, jangan lewat grup chat.",
        user.name,
        format_phone(Some(&phone))
    ))
}

pub async fn remove_user_pin(db: &D1Database, id: i64) -> Result<String, String> {
    let Some(user) = load_user_edit(db, id).await? else {
        return Err("Pengguna tidak ditemukan.".to_string());
    };
    if user.email.as_deref().unwrap_or("").is_empty() {
        return Err("Akun tanpa email tidak bisa dicabut akses PIN-nya.".to_string());
    }
    db.prepare("UPDATE users SET phone = NULL, pin_hash = NULL WHERE id = ?1")
        .bind(&[ji64(id)])
        .map_err(|e| e.to_string())?
        .run()
        .await
        .map_err(|e| e.to_string())?;
    Ok(format!("Akses PIN {} dicabut.", user.name))
}

pub async fn delete_user(db: &D1Database, me_id: i64, id: i64) -> Result<String, String> {
    if me_id == id {
        return Err("Tidak bisa menghapus akun sendiri.".to_string());
    }
    let Some(user) = load_user_edit(db, id).await? else {
        return Err("Pengguna tidak ditemukan.".to_string());
    };
    db.prepare("DELETE FROM users WHERE id = ?1")
        .bind(&[ji64(id)])
        .map_err(|e| e.to_string())?
        .run()
        .await
        .map_err(|e| e.to_string())?;
    Ok(format!("Akses {} dihapus.", user.name))
}

pub async fn set_user_signature(
    db: &D1Database,
    bucket: &Bucket,
    id: i64,
    hapus: bool,
    data_url: &str,
) -> Result<String, String> {
    let Some(user) = load_user_edit(db, id).await? else {
        return Err("Pengguna tidak ditemukan.".to_string());
    };
    let old_key = user.signature_key.unwrap_or_default();
    if hapus {
        db.prepare("UPDATE users SET signature_key = NULL WHERE id = ?1")
            .bind(&[ji64(id)])
            .map_err(|e| e.to_string())?
            .run()
            .await
            .map_err(|e| e.to_string())?;
        delete_image(bucket, &old_key).await;
        return Ok(format!("Tanda tangan {} dihapus.", user.name));
    }

    let raw = data_url
        .trim()
        .strip_prefix("data:image/png;base64,")
        .unwrap_or(data_url.trim())
        .trim();
    if raw.len() < 100 {
        return Err("Pilih foto tanda tangan atau gambar dulu di kotak.".to_string());
    }
    let bytes = STANDARD
        .decode(raw)
        .map_err(|_| "Gambar tanda tangan tidak valid.".to_string())?;
    let key = save_signature_png(bucket, bytes).await?;
    db.prepare("UPDATE users SET signature_key = ?1 WHERE id = ?2")
        .bind(&[jstr(&key), ji64(id)])
        .map_err(|e| e.to_string())?
        .run()
        .await
        .map_err(|e| e.to_string())?;
    delete_image(bucket, &old_key).await;
    Ok(format!("Tanda tangan {} tersimpan.", user.name))
}

/// Ganti password wajib setelah masuk dengan password sementara (`/internal/ganti-password`).
pub async fn set_mandatory_new_password(
    db: &D1Database,
    user_id: i64,
    next_pw: &str,
    confirm_pw: &str,
) -> Result<(), String> {
    if next_pw.len() < 6 || next_pw.len() > 200 {
        return Err("Password minimal 6 karakter.".to_string());
    }
    if next_pw != confirm_pw {
        return Err("Konfirmasi password tidak sama.".to_string());
    }
    let Some(user) = load_user_edit(db, user_id).await? else {
        return Err("Akun tidak ditemukan.".to_string());
    };
    if let Some(ref cur_hash) = user.password_hash {
        if !cur_hash.is_empty() && verify_password(next_pw, cur_hash).await {
            return Err("Password baru harus berbeda dari password sementara.".to_string());
        }
    }
    let new_hash = hash_password(next_pw).await?;
    let now = now_unix_secs();
    db.prepare("UPDATE users SET password_hash = ?1, must_change_password = 0, updated_at = ?2 WHERE id = ?3")
        .bind(&[jstr(&new_hash), ji64(now), ji64(user_id)])
        .map_err(|e| e.to_string())?
        .run()
        .await
        .map_err(|e| e.to_string())?;
    Ok(())
}
