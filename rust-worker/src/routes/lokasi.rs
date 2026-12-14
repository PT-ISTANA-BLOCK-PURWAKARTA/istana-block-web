//! Endpoint `POST /api/lokasi/expand` — perluas tautan pendek Google Maps dengan anti-SSRF ketat.
//! Paritas 1:1 dengan `src/app/api/lokasi/expand/route.ts`.

use serde::Deserialize;
use serde_json::json;
use worker::{Fetch, Headers, Method, Request, RequestInit, RequestRedirect, Response, Result};

use crate::domain::lokasi::{
    adalah_link_pendek, koordinat_dari_html_google, koordinat_dari_url_google, periksa_url_google,
    tujuan_redirect, MAKS_REDIRECT,
};
use crate::routes::json_status;

const MAKS_BYTE_HTML: usize = 256 * 1024;

#[derive(Debug, Deserialize)]
struct ExpandBody {
    url: Option<String>,
}

pub async fn post_expand_location(mut req: Request) -> Result<Response> {
    let body: ExpandBody = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_status(&json!({ "error": "Permintaan tidak valid." }), 400),
    };
    let raw = body.url.as_deref().unwrap_or("").trim();
    if raw.is_empty() || raw.len() > 300 || !adalah_link_pendek(raw) {
        return json_status(
            &json!({ "error": "Hanya tautan pendek Google Maps yang didukung." }),
            400,
        );
    }

    let with_scheme = if raw.starts_with("http://")
        || raw.starts_with("https://")
        || raw.starts_with("HTTP://")
        || raw.starts_with("HTTPS://")
    {
        raw.to_string()
    } else {
        format!("https://{raw}")
    };
    let Ok(mut cur) = periksa_url_google(&with_scheme) else {
        return json_status(&json!({ "error": "Tautan tidak diizinkan." }), 400);
    };

    for _hop in 0..=MAKS_REDIRECT {
        let headers = Headers::new();
        headers.set("accept", "text/html")?;
        headers.set("accept-language", "id")?;
        let mut init = RequestInit::new();
        init.with_method(Method::Get)
            .with_headers(headers)
            .with_redirect(RequestRedirect::Manual);
        let sub_req = match Request::new_with_init(cur.as_str(), &init) {
            Ok(r) => r,
            Err(_) => {
                return json_status(
                    &json!({ "error": "Tautan tidak dapat dibuka. Coba tautan panjang." }),
                    502,
                );
            }
        };
        let mut res = match Fetch::Request(sub_req).send().await {
            Ok(r) => r,
            Err(_) => {
                return json_status(
                    &json!({ "error": "Tautan tidak dapat dibuka. Coba tautan panjang." }),
                    502,
                );
            }
        };
        let status = res.status_code();

        if (300..400).contains(&status) {
            let loc = res.headers().get("location").ok().flatten().unwrap_or_default();
            let Some(next) = tujuan_redirect(&cur, &loc) else {
                return json_status(&json!({ "error": "Tautan tidak dapat diikuti." }), 422);
            };
            let Ok(checked) = periksa_url_google(next.as_str()) else {
                return json_status(
                    &json!({ "error": "Tautan mengarah ke luar Google Maps, tidak diikuti." }),
                    422,
                );
            };
            if let Some((lat, lng)) = koordinat_dari_url_google(checked.as_str()) {
                return json_status(&json!({ "lat": lat, "lng": lng }), 200);
            }
            cur = checked;
            continue;
        }

        if (200..300).contains(&status) {
            let bytes = res.bytes().await.unwrap_or_default();
            let slice = if bytes.len() > MAKS_BYTE_HTML {
                &bytes[..MAKS_BYTE_HTML]
            } else {
                &bytes[..]
            };
            let html = String::from_utf8_lossy(slice);
            if let Some((lat, lng)) = koordinat_dari_html_google(&html) {
                return json_status(&json!({ "lat": lat, "lng": lng }), 200);
            }
        }
        return json_status(
            &json!({ "error": "Koordinat tidak ditemukan pada tautan ini. Coba tautan panjang dari tombol Bagikan." }),
            422,
        );
    }

    json_status(&json!({ "error": "Tautan terlalu banyak dialihkan." }), 422)
}
