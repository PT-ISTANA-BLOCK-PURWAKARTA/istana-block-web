//! Sajian privat foto bukti pengiriman dari R2 (`MEDIA`).
//! Paritas 1:1 dengan `src/app/operasional/bukti/[...key]/route.ts`.

use percent_encoding::percent_decode_str;
use worker::{Env, Headers, Request, Response, Result};

use crate::auth::get_current_user;
use crate::db::driver::driver_owns_proof;
use crate::db::kiriman::tracking_proof_key;
use crate::domain::roles::{can, can_open, ModuleKey};
use crate::domain::tracking::{is_valid_media_key, is_valid_tracking_token};
use crate::media::{get_proof_object, valid_proof_path, valid_signature_path};

pub async fn get_proof(req: Request, env: Env, raw_key: &str) -> Result<Response> {
    let db = env.d1("DB")?;
    let Some(me) = get_current_user(&req, &env, &db).await else {
        return Response::error("Tidak diizinkan", 403);
    };
    let allowed = can_open(&me.roles, ModuleKey::Operasional)
        || can_open(&me.roles, ModuleKey::Sopir)
        || can_open(&me.roles, ModuleKey::Keuangan);
    if !allowed {
        return Response::error("Tidak diizinkan", 403);
    }

    let path = raw_key
        .split('/')
        .map(|seg| percent_decode_str(seg).decode_utf8_lossy().into_owned())
        .collect::<Vec<_>>()
        .join("/");
    if !valid_proof_path(&path) {
        return Response::error("Not found", 404);
    }

    // Sopir hanya boleh membuka foto dari surat jalan miliknya.
    if !can(&me.roles, "lihat_ops") && !can_open(&me.roles, ModuleKey::Keuangan) {
        let Some(ref driver_id) = me.driver_id else {
            return Response::error("Tidak diizinkan", 403);
        };
        match driver_owns_proof(&db, driver_id, &path).await {
            Ok(true) => {}
            Ok(false) => return Response::error("Tidak diizinkan", 403),
            Err(e) => return Response::error(format!("Gagal memeriksa akses: {e}"), 500),
        }
    }

    let bucket = env.bucket("MEDIA")?;
    let obj = match get_proof_object(&bucket, &path).await {
        Ok(Some(o)) => o,
        Ok(None) => return Response::error("Not found", 404),
        Err(e) => return Response::error(e, 500),
    };
    let Some(body) = obj.body() else {
        return Response::error("Not found", 404);
    };
    let bytes = body.bytes().await?;

    let headers = Headers::new();
    let ct = obj
        .http_metadata()
        .content_type
        .unwrap_or_else(|| "application/octet-stream".to_string());
    headers.set("content-type", &ct)?;
    headers.set("etag", &obj.http_etag())?;
    headers.set("cache-control", "private, max-age=86400")?;
    headers.set("x-content-type-options", "nosniff")?;

    Ok(Response::from_bytes(bytes)?.with_headers(headers))
}

/// Sajian media publik dari R2 (`GET /media/*`: produk, artikel, halaman).
/// Paritas 1:1 dengan `src/app/media/[...key]/route.ts`.
pub async fn get_public_media(req: Request, env: Env, raw_key: &str) -> Result<Response> {
    let path = raw_key
        .split('/')
        .map(|seg| percent_decode_str(seg).decode_utf8_lossy().into_owned())
        .collect::<Vec<_>>()
        .join("/");
    if !is_valid_media_key(&path) {
        return Response::error("Not found", 404);
    }

    let bucket = env.bucket("MEDIA")?;
    let obj = match get_proof_object(&bucket, &path).await {
        Ok(Some(o)) => o,
        Ok(None) => return Response::error("Not found", 404),
        Err(e) => return Response::error(e, 500),
    };
    let etag = obj.http_etag();
    if let Ok(Some(inm)) = req.headers().get("if-none-match") {
        if inm.trim() == etag || inm.trim().trim_matches('"') == etag.trim_matches('"') {
            let headers = Headers::new();
            headers.set("etag", &etag)?;
            headers.set("cache-control", "public, max-age=31536000, immutable")?;
            headers.set("x-content-type-options", "nosniff")?;
            headers.set("x-frame-options", "SAMEORIGIN")?;
            return Ok(Response::empty()?.with_status(304).with_headers(headers));
        }
    }

    let Some(body) = obj.body() else {
        return Response::error("Not found", 404);
    };
    let bytes = body.bytes().await?;

    let headers = Headers::new();
    let ct = obj
        .http_metadata()
        .content_type
        .unwrap_or_else(|| "application/octet-stream".to_string());
    headers.set("content-type", &ct)?;
    headers.set("etag", &etag)?;
    headers.set("cache-control", "public, max-age=31536000, immutable")?;
    headers.set("x-content-type-options", "nosniff")?;
    headers.set("x-frame-options", "SAMEORIGIN")?;
    Ok(Response::from_bytes(bytes)?.with_headers(headers))
}

/// Foto bukti untuk halaman lacak publik (`GET /kiriman/:token/foto/:n`), 0-based.
/// Paritas 1:1 dengan `src/app/kiriman/[token]/foto/[n]/route.ts`.
pub async fn get_kiriman_proof(env: Env, token: &str, raw_n: &str) -> Result<Response> {
    if !is_valid_tracking_token(token)
        || raw_n.is_empty()
        || raw_n.len() > 2
        || !raw_n.bytes().all(|b| b.is_ascii_digit())
    {
        return Response::error("Not found", 404);
    }
    let Ok(idx) = raw_n.parse::<usize>() else {
        return Response::error("Not found", 404);
    };

    let db = env.d1("DB")?;
    let key = match tracking_proof_key(&db, token, idx).await {
        Ok(Some(k)) => k,
        Ok(None) => return Response::error("Not found", 404),
        Err(e) => return Response::error(e, 500),
    };
    if !valid_proof_path(&key) {
        return Response::error("Not found", 404);
    }

    let bucket = env.bucket("MEDIA")?;
    let obj = match get_proof_object(&bucket, &key).await {
        Ok(Some(o)) => o,
        Ok(None) => return Response::error("Not found", 404),
        Err(e) => return Response::error(e, 500),
    };
    let Some(body) = obj.body() else {
        return Response::error("Not found", 404);
    };
    let bytes = body.bytes().await?;

    let headers = Headers::new();
    let ct = obj
        .http_metadata()
        .content_type
        .unwrap_or_else(|| "application/octet-stream".to_string());
    headers.set("content-type", &ct)?;
    headers.set("etag", &obj.http_etag())?;
    headers.set("cache-control", "private, max-age=300")?;
    headers.set("x-robots-tag", "noindex, nofollow")?;
    headers.set("x-content-type-options", "nosniff")?;
    Ok(Response::from_bytes(bytes)?.with_headers(headers))
}

/// Sajian privat gambar tanda tangan (`GET /internal/ttd/*`), terbuka untuk semua akun internal yang sudah masuk.
/// Paritas 1:1 dengan `src/app/internal/ttd/[...key]/route.ts`.
pub async fn get_signature(req: Request, env: Env, raw_key: &str) -> Result<Response> {
    let db = env.d1("DB")?;
    if get_current_user(&req, &env, &db).await.is_none() {
        return Response::error("Tidak diizinkan", 403);
    }
    let path = raw_key
        .split('/')
        .map(|seg| percent_decode_str(seg).decode_utf8_lossy().into_owned())
        .collect::<Vec<_>>()
        .join("/");
    if !valid_signature_path(&path) {
        return Response::error("Not found", 404);
    }

    let bucket = env.bucket("MEDIA")?;
    let obj = match get_proof_object(&bucket, &path).await {
        Ok(Some(o)) => o,
        Ok(None) => return Response::error("Not found", 404),
        Err(e) => return Response::error(e, 500),
    };
    let etag = obj.http_etag();
    if let Ok(Some(inm)) = req.headers().get("if-none-match") {
        if inm.trim() == etag || inm.trim().trim_matches('"') == etag.trim_matches('"') {
            let headers = Headers::new();
            headers.set("etag", &etag)?;
            headers.set("cache-control", "private, max-age=3600")?;
            headers.set("x-content-type-options", "nosniff")?;
            return Ok(Response::empty()?.with_status(304).with_headers(headers));
        }
    }

    let Some(body) = obj.body() else {
        return Response::error("Not found", 404);
    };
    let bytes = body.bytes().await?;
    let headers = Headers::new();
    let ct = obj
        .http_metadata()
        .content_type
        .unwrap_or_else(|| "image/png".to_string());
    headers.set("content-type", &ct)?;
    headers.set("etag", &etag)?;
    headers.set("cache-control", "private, max-age=3600")?;
    headers.set("x-content-type-options", "nosniff")?;
    Ok(Response::from_bytes(bytes)?.with_headers(headers))
}
