//! Istana Block Purwakarta — Cloudflare Worker Pure Rust (Wave 1: Aplikasi Sopir + Auth PIN/JWT).

pub mod auth;
pub mod db;
pub mod domain;
pub mod media;
pub mod routes;
pub mod templates;

use serde_json::json;
use worker::{event, Context, Env, Method, Request, Response, Result};

use crate::routes::{
    account, assets, auth as auth_routes, internal, json_status, kiriman, lokasi,
    media as media_routes, redirect_see_other, sopir, tracking,
};

#[event(fetch)]
pub async fn fetch(req: Request, env: Env, _ctx: Context) -> Result<Response> {
    let method = req.method();
    let path = req.path();

    // 1. Health check & aset statis mandiri
    if method == Method::Get && path == "/health" {
        return json_status(&json!({ "ok": true, "service": "istana-block-rust", "wave": 3 }), 200);
    }
    if method == Method::Get && path == "/" {
        return redirect_see_other("/sopir", None);
    }
    if method == Method::Get && path == "/sopir/_assets/sopir.css" {
        return assets::serve_css();
    }
    if method == Method::Get && path == "/sopir/_assets/sopir.js" {
        return assets::serve_js();
    }
    if method == Method::Get && path == "/manifest-sopir.webmanifest" {
        return assets::serve_manifest();
    }
    if method == Method::Get && path == "/manifest-internal.webmanifest" {
        return assets::serve_internal_manifest();
    }

    // 2. Media R2 publik (/media/*) — Wave 2
    if method == Method::Get {
        if let Some(key) = path.strip_prefix("/media/") {
            if !key.is_empty() {
                return media_routes::get_public_media(req, env, key).await;
            }
        }
    }

    // 3. Halaman & foto lacak pengiriman publik (/kiriman/:token, /kiriman/:token/foto/:n) — Wave 2
    if method == Method::Get {
        if let Some(rest) = path.strip_prefix("/kiriman/") {
            let segs: Vec<&str> = rest.split('/').filter(|s| !s.is_empty()).collect();
            match segs.as_slice() {
                [token] => return kiriman::get_kiriman_page(env, token).await,
                [token, "foto", n] => return media_routes::get_kiriman_proof(env, token, n).await,
                _ => {}
            }
        }
    }

    // 4. Endpoint GPS & lokasi (/api/lacak/*, /api/lokasi/expand)
    if method == Method::Post && path == "/api/lacak/hp" {
        return tracking::post_gps_fix(req, env).await;
    }
    if method == Method::Get && path == "/api/lacak/posisi" {
        return tracking::get_truck_positions(req, env).await;
    }
    if matches!(method, Method::Get | Method::Post) {
        if path == "/api/lacak/gps" || path == "/api/lacak/gps/" {
            return tracking::handle_gps_ingest(req, env, None).await;
        }
        if let Some(rest) = path.strip_prefix("/api/lacak/gps/") {
            let first = rest.split('/').next().filter(|s| !s.is_empty());
            return tracking::handle_gps_ingest(req, env, first).await;
        }
    }
    if method == Method::Post && path == "/api/lokasi/expand" {
        return lokasi::post_expand_location(req).await;
    }

    // 5. Portal Internal & Identitas Terpusat (/internal, /internal/ganti-password, /internal/pengguna/*, /internal/ttd/*) — Wave 3
    if method == Method::Get {
        if let Some(key) = path.strip_prefix("/internal/ttd/") {
            if !key.is_empty() {
                return media_routes::get_signature(req, env, key).await;
            }
        }
    }
    match (method.clone(), path.as_str()) {
        (Method::Get, "/internal") | (Method::Get, "/internal/") => {
            return internal::get_portal(req, env).await;
        }
        (Method::Post, "/internal/keluar") => return internal::post_logout(req).await,
        (Method::Get, "/internal/ganti-password") => {
            return internal::get_ganti_password(req, env).await;
        }
        (Method::Post, "/internal/ganti-password") => {
            return internal::post_ganti_password(req, env).await;
        }
        (Method::Get, "/internal/pengguna") | (Method::Get, "/internal/pengguna/") => {
            return internal::get_pengguna(req, env).await;
        }
        (Method::Post, "/internal/pengguna/buat") => {
            return internal::post_create_user(req, env).await;
        }
        _ => {}
    }
    if method == Method::Post {
        if let Some(rest) = path.strip_prefix("/internal/pengguna/") {
            let segs: Vec<&str> = rest.split('/').filter(|s| !s.is_empty()).collect();
            if let [raw_id, action] = segs.as_slice() {
                if let Ok(id) = raw_id.parse::<i64>() {
                    return match *action {
                        "login" => internal::post_update_login(req, env, id).await,
                        "jabatan" => internal::post_update_titles(req, env, id).await,
                        "peran" => internal::post_update_roles(req, env, id).await,
                        "reset-password" => internal::post_reset_password(req, env, id).await,
                        "pin" => internal::post_set_pin(req, env, id).await,
                        "cabut-pin" => internal::post_remove_pin(req, env, id).await,
                        "ttd" => internal::post_set_signature(req, env, id).await,
                        "hapus" => internal::post_delete_user(req, env, id).await,
                        _ => Response::error("Halaman tidak ditemukan", 404),
                    };
                }
            }
        }
    }

    // 6. Foto bukti privat (baik via /sopir/bukti/* maupun /operasional/bukti/*)
    if method == Method::Get {
        if let Some(key) = path.strip_prefix("/sopir/bukti/") {
            return media_routes::get_proof(req, env, key).await;
        }
        if let Some(key) = path.strip_prefix("/operasional/bukti/") {
            return media_routes::get_proof(req, env, key).await;
        }
    }

    // 4. Auth sopir
    match (method.clone(), path.as_str()) {
        (Method::Get, "/sopir/masuk") => return auth_routes::get_login(req, env).await,
        (Method::Post, "/sopir/masuk") => return auth_routes::post_login(req, env).await,
        (Method::Post, "/sopir/keluar") => return auth_routes::post_logout(req).await,
        (Method::Get, "/sopir") | (Method::Get, "/sopir/") => return sopir::get_trips(req, env).await,
        (Method::Get, "/sopir/akun") => return account::get_account(req, env).await,
        (Method::Post, "/sopir/akun/profil") => return account::post_profile(req, env).await,
        (Method::Post, "/sopir/akun/pin") => return account::post_pin(req, env).await,
        (Method::Post, "/sopir/akun/password") => return account::post_password(req, env).await,
        _ => {}
    }

    // 5. Detail & mutasi surat jalan: /sopir/:id, /sopir/:id/status, /sopir/:id/foto
    if let Some(rest) = path.strip_prefix("/sopir/") {
        let segs: Vec<&str> = rest.split('/').filter(|s| !s.is_empty()).collect();
        match (method, segs.as_slice()) {
            (Method::Get, [id]) => return sopir::get_trip_detail(req, env, id).await,
            (Method::Post, [id, "status"]) => return sopir::post_trip_status(req, env, id).await,
            (Method::Post, [id, "foto"]) => return sopir::post_trip_proof(req, env, id).await,
            _ => {}
        }
    }

    Response::error("Halaman tidak ditemukan", 404)
}
