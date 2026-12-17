//! Aset statis mandiri `/sopir/_assets/sopir.css`, `/sopir/_assets/sopir.js`,
//! dan `/manifest-sopir.webmanifest` (paritas 1:1 dengan `src/lib/pwa.ts`).

use worker::{Headers, Response, Result};

const SOPIR_CSS: &str = include_str!("../../assets/sopir.css");
const SOPIR_JS: &str = include_str!("../../assets/sopir.js");
const SOPIR_MANIFEST: &str = r##"{"id":"/sopir","name":"Istana Block Sopir","short_name":"Sopir IB","description":"Tugas antar sopir PT. Istana Block Purwakarta.","start_url":"/sopir","scope":"/sopir","display":"standalone","orientation":"portrait","background_color":"#0E2A6B","theme_color":"#0E2A6B","lang":"id","icons":[{"src":"/icon-192.png","sizes":"192x192","type":"image/png","purpose":"any"},{"src":"/icon-512.png","sizes":"512x512","type":"image/png","purpose":"any"}]}"##;
const INTERNAL_MANIFEST: &str = r##"{"id":"/internal","name":"Istana Block Internal","short_name":"IB Internal","description":"Aplikasi kerja internal PT. Istana Block Purwakarta: operasional, keuangan, anak perusahaan.","start_url":"/internal","scope":"/","display":"standalone","background_color":"#0E2A6B","theme_color":"#0E2A6B","lang":"id","icons":[{"src":"/icon-192.png","sizes":"192x192","type":"image/png","purpose":"any"},{"src":"/icon-512.png","sizes":"512x512","type":"image/png","purpose":"any"}]}"##;

pub fn serve_css() -> Result<Response> {
    let headers = Headers::new();
    headers.set("content-type", "text/css; charset=utf-8")?;
    headers.set("cache-control", "public, max-age=86400")?;
    headers.set("x-content-type-options", "nosniff")?;
    Ok(Response::ok(SOPIR_CSS)?.with_headers(headers))
}

pub fn serve_js() -> Result<Response> {
    let headers = Headers::new();
    headers.set("content-type", "application/javascript; charset=utf-8")?;
    headers.set("cache-control", "public, max-age=86400")?;
    headers.set("x-content-type-options", "nosniff")?;
    Ok(Response::ok(SOPIR_JS)?.with_headers(headers))
}

pub fn serve_manifest() -> Result<Response> {
    let headers = Headers::new();
    headers.set("content-type", "application/manifest+json; charset=utf-8")?;
    headers.set("cache-control", "public, max-age=3600")?;
    headers.set("x-content-type-options", "nosniff")?;
    Ok(Response::ok(SOPIR_MANIFEST)?.with_headers(headers))
}

pub fn serve_internal_manifest() -> Result<Response> {
    let headers = Headers::new();
    headers.set("content-type", "application/manifest+json; charset=utf-8")?;
    headers.set("cache-control", "public, max-age=3600")?;
    headers.set("x-content-type-options", "nosniff")?;
    Ok(Response::ok(INTERNAL_MANIFEST)?.with_headers(headers))
}
