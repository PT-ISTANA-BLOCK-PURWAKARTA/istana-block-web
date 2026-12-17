//! Helper routing, keamanan CSRF same-origin, query/form parsing, dan response builders.

pub mod account;
pub mod assets;
pub mod auth;
pub mod internal;
pub mod kiriman;
pub mod lokasi;
pub mod media;
pub mod sopir;
pub mod tracking;

use maud::Markup;
use percent_encoding::{utf8_percent_encode, NON_ALPHANUMERIC};
use worker::{FormData, FormEntry, Headers, Request, Response, Result};

use crate::db::delivery::UploadedFile;

pub fn encode_qs(s: &str) -> String {
    utf8_percent_encode(s, NON_ALPHANUMERIC).to_string()
}

pub fn query_param(req: &Request, key: &str) -> Option<String> {
    let url = req.url().ok()?;
    url.query_pairs()
        .find(|(k, _)| k == key)
        .map(|(_, v)| v.into_owned())
}

pub fn check_same_origin(req: &Request) -> bool {
    let Ok(url) = req.url() else { return false };
    let expected_host = match (url.host_str(), url.port()) {
        (Some(h), Some(p)) => format!("{h}:{p}"),
        (Some(h), None) => h.to_string(),
        _ => return false,
    };
    let host_hdr = req
        .headers()
        .get("host")
        .ok()
        .flatten()
        .unwrap_or(expected_host);

    if let Ok(Some(origin)) = req.headers().get("origin") {
        if let Ok(ou) = worker::Url::parse(&origin) {
            let oh = match (ou.host_str(), ou.port()) {
                (Some(h), Some(p)) => format!("{h}:{p}"),
                (Some(h), None) => h.to_string(),
                _ => return false,
            };
            return oh.eq_ignore_ascii_case(&host_hdr);
        }
        return false;
    }
    if let Ok(Some(referer)) = req.headers().get("referer") {
        if let Ok(ru) = worker::Url::parse(&referer) {
            let rh = match (ru.host_str(), ru.port()) {
                (Some(h), Some(p)) => format!("{h}:{p}"),
                (Some(h), None) => h.to_string(),
                _ => return false,
            };
            return rh.eq_ignore_ascii_case(&host_hdr);
        }
        return false;
    }
    // Permintaan non-browser tanpa Origin/Referer (mis. curl lokal): tolak di produksi, izinkan hanya jika bukan cross-site.
    // Untuk keamanan CSRF ketat (sama seperti Next.js Server Action & /api/lacak/hp), wajib punya Origin atau Referer cocok.
    false
}

pub fn apply_security_headers(headers: &Headers, is_html: bool) {
    let _ = headers.set("x-content-type-options", "nosniff");
    let _ = headers.set("x-frame-options", "DENY");
    let _ = headers.set("referrer-policy", "same-origin");
    if is_html {
        let _ = headers.set("x-robots-tag", "noindex, nofollow");
        let _ = headers.set("cache-control", "no-store, private");
    }
}

pub fn html_ok(markup: Markup) -> Result<Response> {
    html_status(markup, 200)
}

pub fn html_status(markup: Markup, status: u16) -> Result<Response> {
    let resp = Response::from_html(markup.into_string())?.with_status(status);
    apply_security_headers(resp.headers(), true);
    Ok(resp)
}

pub fn redirect_see_other(location: &str, set_cookie: Option<&str>) -> Result<Response> {
    let headers = Headers::new();
    headers.set("location", location)?;
    if let Some(cookie) = set_cookie {
        headers.set("set-cookie", cookie)?;
    }
    apply_security_headers(&headers, false);
    Ok(Response::empty()?.with_status(303).with_headers(headers))
}

pub fn json_status(val: &serde_json::Value, status: u16) -> Result<Response> {
    let resp = Response::from_json(val)?.with_status(status);
    apply_security_headers(resp.headers(), false);
    let _ = resp.headers().set("cache-control", "no-store");
    Ok(resp)
}

pub fn form_str(form: &FormData, key: &str) -> String {
    match form.get(key) {
        Some(FormEntry::Field(s)) => s,
        _ => String::new(),
    }
}

pub fn form_all_str(form: &FormData, key: &str) -> Vec<String> {
    form.get_all(key)
        .unwrap_or_default()
        .into_iter()
        .filter_map(|e| match e {
            FormEntry::Field(s) => Some(s),
            _ => None,
        })
        .collect()
}

pub async fn form_file(form: &FormData, key: &str) -> Result<Option<UploadedFile>> {
    match form.get(key) {
        Some(FormEntry::File(f)) => {
            let bytes = f.bytes().await?;
            if bytes.is_empty() {
                return Ok(None);
            }
            Ok(Some(UploadedFile {
                filename: f.name(),
                content_type: f.type_(),
                bytes,
            }))
        }
        _ => Ok(None),
    }
}
