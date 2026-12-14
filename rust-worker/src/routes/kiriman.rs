//! Route halaman lacak pengiriman publik `GET /kiriman/:token`.
//! Paritas 1:1 dengan `src/app/kiriman/[token]/page.tsx`.

use worker::{Env, Response, Result};

use crate::auth::crypto::now_unix_secs;
use crate::db::kiriman::tracking_data;
use crate::domain::tracking::is_valid_tracking_token;
use crate::routes::{html_ok, html_status};
use crate::templates::kiriman::{render_kiriman, render_kiriman_not_found};

pub async fn get_kiriman_page(env: Env, token: &str) -> Result<Response> {
    if !is_valid_tracking_token(token) {
        return html_status(render_kiriman_not_found(), 404);
    }
    let db = env.d1("DB")?;
    let data = match tracking_data(&db, token).await {
        Ok(Some(d)) => d,
        Ok(None) => return html_status(render_kiriman_not_found(), 404),
        Err(e) => return Response::error(format!("Gagal memuat data kiriman: {e}"), 500),
    };
    html_ok(render_kiriman(&data, token, now_unix_secs()))
}
