//! Route autentikasi `/sopir/masuk` dan `/sopir/keluar`.

use worker::{Env, Request, Response, Result};

use crate::auth::cookie::{clear_session_cookie_header, set_session_cookie_header};
use crate::auth::{client_ip, get_current_user, is_secure_request, login_email, login_pin};
use crate::domain::roles::{can_open, module_home, safe_next, ModuleKey};
use crate::routes::{check_same_origin, form_str, html_ok, html_status, query_param, redirect_see_other};
use crate::templates::login::{render_login, LoginPageData};

pub async fn get_login(req: Request, env: Env) -> Result<Response> {
    let db = env.d1("DB")?;
    let next = query_param(&req, "next").unwrap_or_default();
    let e = query_param(&req, "e").unwrap_or_default();
    let cara = query_param(&req, "cara").unwrap_or_default();

    let me = get_current_user(&req, &env, &db).await;
    if let Some(ref u) = me {
        if can_open(&u.roles, ModuleKey::Sopir) && e != "email" {
            let dest = safe_next(Some(&next), &u.roles)
                .unwrap_or_else(|| module_home(ModuleKey::Sopir).to_string());
            return redirect_see_other(&dest, None);
        }
    }

    let need_email = e == "email";
    let warn = if need_email {
        Some("Masuk kembali dengan email/username dan password.")
    } else {
        None
    };
    let access_err = if !need_email {
        if let Some(ref u) = me {
            if !can_open(&u.roles, ModuleKey::Sopir) {
                Some(format!(
                    "Anda masuk sebagai {}, yang tidak punya akses ke Sopir. Masuk dengan akun lain, atau kembali dan pilih aplikasi Anda.",
                    u.name
                ))
            } else {
                None
            }
        } else if e == "akses" {
            Some("Akun itu tidak punya akses ke aplikasi ini.".to_string())
        } else {
            None
        }
    } else {
        None
    };

    let tab = if cara == "email" || need_email { "email" } else { "pin" };
    let markup = render_login(&LoginPageData {
        next: &next,
        tab,
        error: access_err.as_deref(),
        warn,
        phone_val: "",
        email_val: "",
    });
    html_ok(markup)
}

pub async fn post_login(mut req: Request, env: Env) -> Result<Response> {
    if !check_same_origin(&req) {
        return Response::error("Permintaan lintas situs ditolak.", 403);
    }
    let secure = is_secure_request(&req);
    let ip = client_ip(&req);
    let form = req.form_data().await?;
    let mode = form_str(&form, "mode");
    let next = form_str(&form, "next");
    let db = env.d1("DB")?;

    if mode == "email" {
        let email = form_str(&form, "email");
        let password = form_str(&form, "password");
        match login_email(&db, &env, &ip, &email, &password, Some(&next)).await {
            Ok(ok) => {
                let cookie = set_session_cookie_header(&ok.token, secure);
                redirect_see_other(&ok.redirect_to, Some(&cookie))
            }
            Err(err) => {
                let markup = render_login(&LoginPageData {
                    next: &next,
                    tab: "email",
                    error: Some(&err),
                    warn: None,
                    phone_val: "",
                    email_val: &email,
                });
                html_status(markup, 400)
            }
        }
    } else {
        let phone = form_str(&form, "phone");
        let pin = form_str(&form, "pin");
        match login_pin(&db, &env, &ip, &phone, &pin, Some(&next)).await {
            Ok(ok) => {
                let cookie = set_session_cookie_header(&ok.token, secure);
                redirect_see_other(&ok.redirect_to, Some(&cookie))
            }
            Err(err) => {
                let markup = render_login(&LoginPageData {
                    next: &next,
                    tab: "pin",
                    error: Some(&err),
                    warn: None,
                    phone_val: &phone,
                    email_val: "",
                });
                html_status(markup, 400)
            }
        }
    }
}

pub async fn post_logout(req: Request) -> Result<Response> {
    if !check_same_origin(&req) {
        return Response::error("Permintaan lintas situs ditolak.", 403);
    }
    let secure = is_secure_request(&req);
    let cookie = clear_session_cookie_header(secure);
    redirect_see_other("/sopir/masuk", Some(&cookie))
}
