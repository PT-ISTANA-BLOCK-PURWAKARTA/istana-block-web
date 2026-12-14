//! Route utama sopir: `/sopir`, `/sopir/:id`, `/sopir/:id/status`, `/sopir/:id/foto`.

use worker::{Env, Request, Response, Result};

use crate::auth::crypto::now_unix_secs;
use crate::auth::{client_ip, get_current_user, CurrentUser};
use crate::db::delivery::{transition_driver_status, upload_driver_proof};
use crate::db::driver::{driver_trips, proof_row_count};
use crate::domain::format::wib_date_from_unix;
use crate::domain::roles::{can_open, ModuleKey};
use crate::routes::{
    check_same_origin, encode_qs, form_file, form_str, html_ok, html_status, query_param,
    redirect_see_other,
};
use crate::templates::detail::render_detail;
use crate::templates::trips::{render_trips, render_trips_empty_driver};
use crate::templates::driver_layout;
use maud::html;

pub async fn require_sopir_user(
    req: &Request,
    env: &Env,
    db: &worker::D1Database,
) -> std::result::Result<CurrentUser, Result<Response>> {
    let Some(me) = get_current_user(req, env, db).await else {
        let path = req.path();
        let next_qs = encode_qs(&path);
        return Err(redirect_see_other(&format!("/sopir/masuk?next={next_qs}"), None));
    };
    if me.must_change_password {
        let next_qs = encode_qs(&req.path());
        return Err(redirect_see_other(&format!("/internal/ganti-password?next={next_qs}"), None));
    }
    if !can_open(&me.roles, ModuleKey::Sopir) {
        return Err(redirect_see_other("/sopir/masuk?e=akses", None));
    }
    Ok(me)
}

pub async fn get_trips(req: Request, env: Env) -> Result<Response> {
    let db = env.d1("DB")?;
    let me = match require_sopir_user(&req, &env, &db).await {
        Ok(u) => u,
        Err(resp) => return resp,
    };
    let Some(ref driver_id) = me.driver_id else {
        return html_ok(render_trips_empty_driver(&me));
    };
    let trips = match driver_trips(&db, driver_id, None).await {
        Ok(t) => t,
        Err(e) => return Response::error(format!("Gagal memuat tugas: {e}"), 500),
    };
    let today = wib_date_from_unix(now_unix_secs());
    html_ok(render_trips(&me, &trips, &today))
}

pub async fn get_trip_detail(req: Request, env: Env, id: &str) -> Result<Response> {
    let db = env.d1("DB")?;
    let me = match require_sopir_user(&req, &env, &db).await {
        Ok(u) => u,
        Err(resp) => return resp,
    };
    let Some(ref driver_id) = me.driver_id else {
        return not_found_page(&me);
    };
    let trips = match driver_trips(&db, driver_id, Some(id)).await {
        Ok(t) => t,
        Err(e) => return Response::error(format!("Gagal memuat surat jalan: {e}"), 500),
    };
    let Some(trip) = trips.first() else {
        return not_found_page(&me);
    };
    let upload_count = proof_row_count(&db, &trip.id).await.unwrap_or(0);
    let ok = query_param(&req, "ok");
    let err = query_param(&req, "err");
    html_ok(render_detail(&me, trip, upload_count, ok.as_deref(), err.as_deref()))
}

pub async fn post_trip_status(mut req: Request, env: Env, id: &str) -> Result<Response> {
    if !check_same_origin(&req) {
        return Response::error("Permintaan lintas situs ditolak.", 403);
    }
    let db = env.d1("DB")?;
    let me = match require_sopir_user(&req, &env, &db).await {
        Ok(u) => u,
        Err(resp) => return resp,
    };
    let bucket = env.bucket("MEDIA")?;
    let ip = client_ip(&req);
    let ua = req.headers().get("user-agent").ok().flatten();
    let form = req.form_data().await?;
    let to = form_str(&form, "to");
    let received_by = form_str(&form, "receivedBy");
    let proof = form_file(&form, "proof").await?;

    match transition_driver_status(&db, &bucket, &me, id, &to, &received_by, proof, &ip, ua.as_deref()).await {
        Ok(res) => {
            let msg = encode_qs(&res.done_message());
            redirect_see_other(&format!("/sopir/{id}?ok={msg}"), None)
        }
        Err(err) => {
            let msg = encode_qs(&err);
            redirect_see_other(&format!("/sopir/{id}?err={msg}"), None)
        }
    }
}

pub async fn post_trip_proof(mut req: Request, env: Env, id: &str) -> Result<Response> {
    if !check_same_origin(&req) {
        return Response::error("Permintaan lintas situs ditolak.", 403);
    }
    let db = env.d1("DB")?;
    let me = match require_sopir_user(&req, &env, &db).await {
        Ok(u) => u,
        Err(resp) => return resp,
    };
    let bucket = env.bucket("MEDIA")?;
    let ip = client_ip(&req);
    let ua = req.headers().get("user-agent").ok().flatten();
    let form = req.form_data().await?;
    let Some(file) = form_file(&form, "proof").await? else {
        let msg = encode_qs("Pilih atau ambil fotonya dulu.");
        return redirect_see_other(&format!("/sopir/{id}?err={msg}"), None);
    };

    match upload_driver_proof(&db, &bucket, &me, id, file, &ip, ua.as_deref()).await {
        Ok(ok) => {
            let msg = encode_qs(&ok);
            redirect_see_other(&format!("/sopir/{id}?ok={msg}"), None)
        }
        Err(err) => {
            let msg = encode_qs(&err);
            redirect_see_other(&format!("/sopir/{id}?err={msg}"), None)
        }
    }
}

fn not_found_page(me: &CurrentUser) -> Result<Response> {
    html_status(
        driver_layout(
            me,
            "Tidak ditemukan",
            html! {
                div class="driver-empty" {
                    h1 { "Surat jalan tidak ditemukan" }
                    p class="muted" { "Surat jalan ini mungkin bukan tugas Anda atau sudah dihapus." }
                    div { a href="/sopir" class="btn btn-primary btn-sm" { "Kembali ke daftar tugas" } }
                }
            },
        ),
        404,
    )
}
