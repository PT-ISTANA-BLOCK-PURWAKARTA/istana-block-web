//! Route akun sopir `/sopir/akun`, `/sopir/akun/profil`, `/sopir/akun/pin`, `/sopir/akun/password`.

use worker::{Env, Request, Response, Result};

use crate::auth::cookie::set_session_cookie_header;
use crate::auth::{change_password, change_pin, is_secure_request, update_profile};
use crate::routes::sopir::require_sopir_user;
use crate::routes::{check_same_origin, encode_qs, form_str, html_ok, query_param, redirect_see_other};
use crate::templates::account::render_account;

pub async fn get_account(req: Request, env: Env) -> Result<Response> {
    let db = env.d1("DB")?;
    let me = match require_sopir_user(&req, &env, &db).await {
        Ok(u) => u,
        Err(resp) => return resp,
    };
    let ok = query_param(&req, "ok");
    let err = query_param(&req, "err");
    html_ok(render_account(&me, ok.as_deref(), err.as_deref()))
}

pub async fn post_profile(mut req: Request, env: Env) -> Result<Response> {
    if !check_same_origin(&req) {
        return Response::error("Permintaan lintas situs ditolak.", 403);
    }
    let db = env.d1("DB")?;
    let me = match require_sopir_user(&req, &env, &db).await {
        Ok(u) => u,
        Err(resp) => return resp,
    };
    let form = req.form_data().await?;
    let name = form_str(&form, "name");
    match update_profile(&db, me.id, &name).await {
        Ok(ok) => redirect_see_other(&format!("/sopir/akun?ok={}", encode_qs(&ok)), None),
        Err(err) => redirect_see_other(&format!("/sopir/akun?err={}", encode_qs(&err)), None),
    }
}

pub async fn post_pin(mut req: Request, env: Env) -> Result<Response> {
    if !check_same_origin(&req) {
        return Response::error("Permintaan lintas situs ditolak.", 403);
    }
    let secure = is_secure_request(&req);
    let db = env.d1("DB")?;
    let me = match require_sopir_user(&req, &env, &db).await {
        Ok(u) => u,
        Err(resp) => return resp,
    };
    let form = req.form_data().await?;
    let current = form_str(&form, "current");
    let next = form_str(&form, "next");
    let confirm = form_str(&form, "confirm");
    match change_pin(&db, &env, &me, &current, &next, &confirm).await {
        Ok((ok, new_token)) => {
            let cookie = set_session_cookie_header(&new_token, secure);
            redirect_see_other(&format!("/sopir/akun?ok={}", encode_qs(&ok)), Some(&cookie))
        }
        Err(err) => redirect_see_other(&format!("/sopir/akun?err={}", encode_qs(&err)), None),
    }
}

pub async fn post_password(mut req: Request, env: Env) -> Result<Response> {
    if !check_same_origin(&req) {
        return Response::error("Permintaan lintas situs ditolak.", 403);
    }
    let secure = is_secure_request(&req);
    let db = env.d1("DB")?;
    let me = match require_sopir_user(&req, &env, &db).await {
        Ok(u) => u,
        Err(resp) => return resp,
    };
    let form = req.form_data().await?;
    let current = form_str(&form, "current");
    let next = form_str(&form, "next");
    let confirm = form_str(&form, "confirm");
    match change_password(&db, &env, &me, &current, &next, &confirm).await {
        Ok((ok, new_token)) => {
            let cookie = set_session_cookie_header(&new_token, secure);
            redirect_see_other(&format!("/sopir/akun?ok={}", encode_qs(&ok)), Some(&cookie))
        }
        Err(err) => redirect_see_other(&format!("/sopir/akun?err={}", encode_qs(&err)), None),
    }
}
