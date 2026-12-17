//! Routes Portal Internal (`/internal`, `/internal/keluar`, `/internal/ganti-password`, `/internal/pengguna/*`).
//! Paritas 1:1 dengan `src/app/internal/page.tsx`, `ganti-password/page.tsx`, `pengguna/page.tsx`, dan `actions/users.ts`.

use worker::{D1Database, Env, Request, Response, Result};

use crate::auth::cookie::{clear_session_cookie_header, set_session_cookie_header};
use crate::auth::crypto::{now_unix_secs, sign_session};
use crate::auth::{auth_secret, get_current_user, is_secure_request, CurrentUser};
use crate::db::internal::{
    create_user_field, create_user_office, delete_user, list_users_and_drivers, mailboxes_for,
    remove_user_pin, reset_user_password, set_mandatory_new_password, set_user_pin,
    set_user_signature, update_user_login, update_user_roles, update_user_titles, SecretBanner,
};
use crate::domain::roles::{home_for, safe_next, Via};
use crate::routes::{
    check_same_origin, encode_qs, form_all_str, form_str, html_ok, query_param, redirect_see_other,
};
use crate::templates::internal::{render_ganti_password, render_pengguna, render_portal};

async fn require_owner_or_redirect(
    req: &Request,
    env: &Env,
    db: &D1Database,
) -> std::result::Result<CurrentUser, Response> {
    let Some(me) = get_current_user(req, env, db).await else {
        return Err(redirect_see_other("/internal", None).unwrap());
    };
    if me.must_change_password {
        return Err(redirect_see_other("/internal/ganti-password", None).unwrap());
    }
    if !me.roles.iter().any(|r| r == "owner") {
        let dest = home_for(&me.roles).unwrap_or("/internal?e=akses");
        return Err(redirect_see_other(dest, None).unwrap());
    }
    Ok(me)
}

async fn render_pengguna_page(
    db: &D1Database,
    me: &CurrentUser,
    ok: Option<&str>,
    err: Option<&str>,
    secret: Option<&SecretBanner>,
) -> Result<Response> {
    let (users, drivers, driver_name) = match list_users_and_drivers(db).await {
        Ok(v) => v,
        Err(e) => return Response::error(format!("Gagal memuat pengguna: {e}"), 500),
    };
    html_ok(render_pengguna(me, &users, &drivers, &driver_name, ok, err, secret))
}

fn redirect_pengguna(ok: Option<&str>, err: Option<&str>) -> Result<Response> {
    let loc = if let Some(msg) = ok {
        format!("/internal/pengguna?ok={}", encode_qs(msg))
    } else if let Some(msg) = err {
        format!("/internal/pengguna?err={}", encode_qs(msg))
    } else {
        "/internal/pengguna".to_string()
    };
    redirect_see_other(&loc, None)
}

pub async fn get_portal(req: Request, env: Env) -> Result<Response> {
    let db = env.d1("DB")?;
    let me = get_current_user(&req, &env, &db).await;
    let boxes = match &me {
        Some(u) if u.via == Via::Pw => mailboxes_for(&db, u).await,
        _ => Vec::new(),
    };
    let err_code = query_param(&req, "e");
    html_ok(render_portal(me.as_ref(), &boxes, err_code.as_deref()))
}

pub async fn post_logout(req: Request) -> Result<Response> {
    if !check_same_origin(&req) {
        return Response::error("Permintaan lintas situs ditolak.", 403);
    }
    let cookie = clear_session_cookie_header(is_secure_request(&req));
    redirect_see_other("/internal", Some(&cookie))
}

pub async fn get_ganti_password(req: Request, env: Env) -> Result<Response> {
    let db = env.d1("DB")?;
    let Some(me) = get_current_user(&req, &env, &db).await else {
        return redirect_see_other("/internal", None);
    };
    if !me.must_change_password {
        let dest = home_for(&me.all_roles).unwrap_or("/internal");
        return redirect_see_other(dest, None);
    }
    let next = query_param(&req, "next").unwrap_or_default();
    let err = query_param(&req, "err");
    html_ok(render_ganti_password(&me, &next, err.as_deref()))
}

pub async fn post_ganti_password(mut req: Request, env: Env) -> Result<Response> {
    if !check_same_origin(&req) {
        return Response::error("Permintaan lintas situs ditolak.", 403);
    }
    let db = env.d1("DB")?;
    let Some(me) = get_current_user(&req, &env, &db).await else {
        return redirect_see_other("/internal", None);
    };
    let form = req.form_data().await?;
    let dest_raw = form_str(&form, "dest");
    let next_pw = form_str(&form, "next");
    let confirm_pw = form_str(&form, "confirm");

    if let Err(msg) = set_mandatory_new_password(&db, me.id, &next_pw, &confirm_pw).await {
        return html_ok(render_ganti_password(&me, &dest_raw, Some(&msg)));
    }

    let secret = match auth_secret(&env) {
        Ok(s) => s,
        Err(e) => return Response::error(e, 500),
    };
    let token = match sign_session(&me.id.to_string(), me.via, &secret, now_unix_secs()) {
        Ok(t) => t,
        Err(e) => return Response::error(e, 500),
    };
    let cookie = set_session_cookie_header(&token, is_secure_request(&req));
    let dest = safe_next(Some(&dest_raw), &me.all_roles)
        .unwrap_or_else(|| home_for(&me.all_roles).unwrap_or("/internal").to_string());
    redirect_see_other(&dest, Some(&cookie))
}

pub async fn get_pengguna(req: Request, env: Env) -> Result<Response> {
    let db = env.d1("DB")?;
    let me = match require_owner_or_redirect(&req, &env, &db).await {
        Ok(u) => u,
        Err(resp) => return Ok(resp),
    };
    let ok = query_param(&req, "ok");
    let err = query_param(&req, "err");
    render_pengguna_page(&db, &me, ok.as_deref(), err.as_deref(), None).await
}

pub async fn post_create_user(mut req: Request, env: Env) -> Result<Response> {
    if !check_same_origin(&req) {
        return Response::error("Permintaan lintas situs ditolak.", 403);
    }
    let db = env.d1("DB")?;
    let me = match require_owner_or_redirect(&req, &env, &db).await {
        Ok(u) => u,
        Err(resp) => return Ok(resp),
    };
    let form = req.form_data().await?;
    let kind = form_str(&form, "kind");
    let name = form_str(&form, "name");
    let roles = form_all_str(&form, "roles");
    let driver_id = form_str(&form, "driverId");
    let driver_opt = if driver_id.is_empty() { None } else { Some(driver_id.as_str()) };

    if kind == "kantor" {
        let email = form_str(&form, "email");
        let password = form_str(&form, "password");
        match create_user_office(&db, &name, &email, &password, &roles, driver_opt).await {
            Ok((msg, secret)) => {
                // Tampilkan password sementara 1× langsung di respons POST (tidak pernah di URL/riwayat).
                render_pengguna_page(&db, &me, Some(&msg), None, Some(&secret)).await
            }
            Err(e) => redirect_pengguna(None, Some(&e)),
        }
    } else {
        let phone = form_str(&form, "phone");
        let pin = form_str(&form, "pin");
        match create_user_field(&db, &name, &phone, &pin, &roles, driver_opt).await {
            Ok(msg) => redirect_pengguna(Some(&msg), None),
            Err(e) => redirect_pengguna(None, Some(&e)),
        }
    }
}

pub async fn post_update_login(mut req: Request, env: Env, id: i64) -> Result<Response> {
    if !check_same_origin(&req) {
        return Response::error("Permintaan lintas situs ditolak.", 403);
    }
    let db = env.d1("DB")?;
    if let Err(resp) = require_owner_or_redirect(&req, &env, &db).await {
        return Ok(resp);
    }
    let form = req.form_data().await?;
    let email = form_str(&form, "email");
    match update_user_login(&db, id, &email).await {
        Ok(msg) => redirect_pengguna(Some(&msg), None),
        Err(e) => redirect_pengguna(None, Some(&e)),
    }
}

pub async fn post_update_titles(mut req: Request, env: Env, id: i64) -> Result<Response> {
    if !check_same_origin(&req) {
        return Response::error("Permintaan lintas situs ditolak.", 403);
    }
    let db = env.d1("DB")?;
    if let Err(resp) = require_owner_or_redirect(&req, &env, &db).await {
        return Ok(resp);
    }
    let form = req.form_data().await?;
    let job_title = form_str(&form, "jobTitle");
    let sign_title = form_str(&form, "signTitle");
    match update_user_titles(&db, id, &job_title, &sign_title).await {
        Ok(msg) => redirect_pengguna(Some(&msg), None),
        Err(e) => redirect_pengguna(None, Some(&e)),
    }
}

pub async fn post_update_roles(mut req: Request, env: Env, id: i64) -> Result<Response> {
    if !check_same_origin(&req) {
        return Response::error("Permintaan lintas situs ditolak.", 403);
    }
    let db = env.d1("DB")?;
    let me = match require_owner_or_redirect(&req, &env, &db).await {
        Ok(u) => u,
        Err(resp) => return Ok(resp),
    };
    let form = req.form_data().await?;
    let roles = form_all_str(&form, "roles");
    let driver_id = form_str(&form, "driverId");
    let driver_opt = if driver_id.is_empty() { None } else { Some(driver_id.as_str()) };
    match update_user_roles(&db, me.id, id, &roles, driver_opt).await {
        Ok(msg) => redirect_pengguna(Some(&msg), None),
        Err(e) => redirect_pengguna(None, Some(&e)),
    }
}

pub async fn post_reset_password(req: Request, env: Env, id: i64) -> Result<Response> {
    if !check_same_origin(&req) {
        return Response::error("Permintaan lintas situs ditolak.", 403);
    }
    let db = env.d1("DB")?;
    let me = match require_owner_or_redirect(&req, &env, &db).await {
        Ok(u) => u,
        Err(resp) => return Ok(resp),
    };
    match reset_user_password(&db, me.id, id).await {
        Ok((msg, secret)) => render_pengguna_page(&db, &me, Some(&msg), None, Some(&secret)).await,
        Err(e) => redirect_pengguna(None, Some(&e)),
    }
}

pub async fn post_set_pin(mut req: Request, env: Env, id: i64) -> Result<Response> {
    if !check_same_origin(&req) {
        return Response::error("Permintaan lintas situs ditolak.", 403);
    }
    let db = env.d1("DB")?;
    if let Err(resp) = require_owner_or_redirect(&req, &env, &db).await {
        return Ok(resp);
    }
    let form = req.form_data().await?;
    let phone = form_str(&form, "phone");
    let pin = form_str(&form, "pin");
    match set_user_pin(&db, id, &phone, &pin).await {
        Ok(msg) => redirect_pengguna(Some(&msg), None),
        Err(e) => redirect_pengguna(None, Some(&e)),
    }
}

pub async fn post_remove_pin(req: Request, env: Env, id: i64) -> Result<Response> {
    if !check_same_origin(&req) {
        return Response::error("Permintaan lintas situs ditolak.", 403);
    }
    let db = env.d1("DB")?;
    if let Err(resp) = require_owner_or_redirect(&req, &env, &db).await {
        return Ok(resp);
    }
    match remove_user_pin(&db, id).await {
        Ok(msg) => redirect_pengguna(Some(&msg), None),
        Err(e) => redirect_pengguna(None, Some(&e)),
    }
}

pub async fn post_set_signature(mut req: Request, env: Env, id: i64) -> Result<Response> {
    if !check_same_origin(&req) {
        return Response::error("Permintaan lintas situs ditolak.", 403);
    }
    let db = env.d1("DB")?;
    if let Err(resp) = require_owner_or_redirect(&req, &env, &db).await {
        return Ok(resp);
    }
    let bucket = env.bucket("MEDIA")?;
    let form = req.form_data().await?;
    let hapus = form_str(&form, "hapus") == "1";
    let data = form_str(&form, "data");
    match set_user_signature(&db, &bucket, id, hapus, &data).await {
        Ok(msg) => redirect_pengguna(Some(&msg), None),
        Err(e) => redirect_pengguna(None, Some(&e)),
    }
}

pub async fn post_delete_user(req: Request, env: Env, id: i64) -> Result<Response> {
    if !check_same_origin(&req) {
        return Response::error("Permintaan lintas situs ditolak.", 403);
    }
    let db = env.d1("DB")?;
    let me = match require_owner_or_redirect(&req, &env, &db).await {
        Ok(u) => u,
        Err(resp) => return Ok(resp),
    };
    match delete_user(&db, me.id, id).await {
        Ok(msg) => redirect_pengguna(Some(&msg), None),
        Err(e) => redirect_pengguna(None, Some(&e)),
    }
}
