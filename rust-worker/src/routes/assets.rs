//! Aset statis mandiri `/sopir/_assets/sopir.css` dan `/sopir/_assets/sopir.js`.

use worker::{Headers, Response, Result};

const SOPIR_CSS: &str = include_str!("../../assets/sopir.css");
const SOPIR_JS: &str = include_str!("../../assets/sopir.js");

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
