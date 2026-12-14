//! Endpoint GPS & lacak armada:
//! - `POST /api/lacak/hp` (HP sopir)
//! - `GET/POST /api/lacak/gps` & `/api/lacak/gps/:kunci` (perangkat GPS / Traccar / OsmAnd)
//! - `GET /api/lacak/posisi` (papan lacak armada 30 dtk)

use std::collections::HashMap;
use serde::Deserialize;
use serde_json::json;
use worker::{Env, Method, Request, Response, Result};

use crate::auth::crypto::now_unix_secs;
use crate::auth::get_current_user;
use crate::db::tracking::{
    active_trip_of_driver, check_gps_key, find_vehicle_by_gps_device, record_fixes, route_of,
    truck_board,
};
use crate::domain::format::{is_valid_date_ymd, wib_date_from_unix};
use crate::domain::roles::can;
use crate::domain::tracking::{
    normalize_fix_at, parse_gps_json, parse_osmand_params, valid_fix, Fix, ParsedGps,
};
use crate::routes::{check_same_origin, json_status, query_param};

#[derive(Debug, Deserialize)]
struct GpsBody {
    lat: Option<f64>,
    lng: Option<f64>,
    speed: Option<f64>,
    heading: Option<f64>,
    accuracy: Option<f64>,
    at: Option<f64>,
}

pub async fn post_gps_fix(mut req: Request, env: Env) -> Result<Response> {
    if !check_same_origin(&req) {
        return json_status(&json!({ "ok": false, "error": "Asal permintaan tidak dikenal." }), 403);
    }
    let db = env.d1("DB")?;
    let Some(me) = get_current_user(&req, &env, &db).await else {
        return json_status(&json!({ "ok": false, "error": "Masuk sebagai sopir dulu." }), 401);
    };
    if !can(&me.roles, "antar") || me.driver_id.is_none() {
        return json_status(&json!({ "ok": false, "error": "Masuk sebagai sopir dulu." }), 401);
    }
    let driver_id = me.driver_id.as_deref().unwrap_or("");
    let trip = match active_trip_of_driver(&db, driver_id).await {
        Ok(t) => t,
        Err(e) => return json_status(&json!({ "ok": false, "error": e }), 500),
    };
    let Some(active) = trip.filter(|t| t.vehicle_id.as_deref().is_some_and(|v| !v.is_empty())) else {
        return json_status(
            &json!({ "ok": false, "error": "Tidak ada surat jalan yang sedang diantar.", "stop": true }),
            409,
        );
    };
    let vehicle_id = active.vehicle_id.as_deref().unwrap_or("");

    let body: GpsBody = match req.json().await {
        Ok(b) => b,
        Err(_) => return json_status(&json!({ "ok": false, "error": "Data lokasi tidak terbaca." }), 400),
    };
    let lat = body.lat.unwrap_or(f64::NAN);
    let lng = body.lng.unwrap_or(f64::NAN);
    let at_f = normalize_fix_at(body.at, now_unix_secs());
    if !valid_fix(lat, lng, at_f) {
        return json_status(&json!({ "ok": false, "error": "Koordinat tidak sah." }), 400);
    }
    if let Some(acc) = body.accuracy {
        if acc.is_finite() && acc > 300.0 {
            return json_status(
                &json!({ "ok": true, "saved": 0, "note": "Akurasi rendah, menunggu sinyal GPS." }),
                200,
            );
        }
    }

    // Browser Geolocation speed dalam m/s → konversi ke km/jam (* 3.6)
    let speed_kmh = body.speed.filter(|v| v.is_finite()).map(|v| v * 3.6);
    let fix = Fix {
        lat,
        lng,
        at: at_f.round() as i64,
        speed: speed_kmh,
        heading: body.heading,
        accuracy: body.accuracy,
    };

    match record_fixes(&db, vehicle_id, vec![fix], "hp", Some(me.id)).await {
        Ok(saved) => json_status(&json!({ "ok": true, "saved": saved, "trip": active.number }), 200),
        Err(e) => json_status(&json!({ "ok": false, "error": e }), 500),
    }
}

/// Penerima GPS perangkat truk / Traccar / OsmAnd (`GET/POST /api/lacak/gps` & `/api/lacak/gps/:kunci`).
/// Paritas 1:1 dengan `src/app/api/lacak/gps/[[...kunci]]/route.ts`.
pub async fn handle_gps_ingest(
    mut req: Request,
    env: Env,
    path_key: Option<&str>,
) -> Result<Response> {
    let q_key = query_param(&req, "key");
    let auth_hdr = req.headers().get("authorization").ok().flatten();
    let bearer_key = auth_hdr
        .as_deref()
        .and_then(|v| v.strip_prefix("Bearer "))
        .map(str::to_string);
    let x_api_key = req.headers().get("x-api-key").ok().flatten();

    let key = q_key
        .or_else(|| path_key.map(str::to_string))
        .or(bearer_key)
        .or(x_api_key);

    let db = env.d1("DB")?;
    match check_gps_key(&db, key.as_deref()).await {
        Ok(true) => {}
        Ok(false) => {
            return json_status(
                &json!({ "ok": false, "error": "Kunci GPS salah atau belum dibuat." }),
                401,
            );
        }
        Err(e) => return json_status(&json!({ "ok": false, "error": e }), 500),
    }

    let now = now_unix_secs();
    let mut parsed: Vec<ParsedGps> = Vec::new();
    if let Ok(url) = req.url() {
        if let Some(qs) = url.query() {
            if let Some(p) = parse_osmand_params(qs, now) {
                parsed.push(p);
            }
        }
    }

    if req.method() == Method::Post {
        let ct = req
            .headers()
            .get("content-type")
            .ok()
            .flatten()
            .unwrap_or_default()
            .to_ascii_lowercase();
        let raw_text = req.text().await.unwrap_or_default();
        let bounded: &str = if raw_text.len() > 200_000 {
            &raw_text[..200_000]
        } else {
            &raw_text
        };
        let trimmed = bounded.trim();
        if !trimmed.is_empty() {
            if ct.contains("json") || trimmed.starts_with('{') || trimmed.starts_with('[') {
                parsed.extend(parse_gps_json(trimmed, now));
            } else if let Some(p) = parse_osmand_params(trimmed, now) {
                parsed.push(p);
            }
        }
    }

    if parsed.is_empty() {
        return json_status(
            &json!({ "ok": false, "error": "Tidak ada posisi yang terbaca. Kirim id, lat, lon (lihat dokumentasi)." }),
            400,
        );
    }

    let mut by_device: HashMap<String, Vec<Fix>> = HashMap::new();
    let mut invalid: usize = 0;
    for p in parsed {
        let (Some(lat), Some(lng), Some(at_f)) = (p.lat, p.lng, p.at) else {
            invalid += 1;
            continue;
        };
        if !valid_fix(lat, lng, at_f) {
            invalid += 1;
            continue;
        }
        by_device.entry(p.device.trim().to_string()).or_default().push(Fix {
            lat,
            lng,
            at: at_f.round() as i64,
            speed: p.speed,
            heading: p.heading,
            accuracy: p.accuracy,
        });
    }

    let mut saved: usize = 0;
    let mut unknown: Vec<String> = Vec::new();
    for (device, fixes) in by_device {
        let vid = match find_vehicle_by_gps_device(&db, &device).await {
            Ok(v) => v,
            Err(e) => return json_status(&json!({ "ok": false, "error": e }), 500),
        };
        let Some(vehicle_id) = vid else {
            unknown.push(device);
            continue;
        };
        match record_fixes(&db, &vehicle_id, fixes, "gps", None).await {
            Ok(n) => saved += n,
            Err(e) => return json_status(&json!({ "ok": false, "error": e }), 500),
        }
    }

    if !unknown.is_empty() && saved == 0 {
        let preview = unknown.iter().take(5).cloned().collect::<Vec<_>>().join(", ");
        return json_status(
            &json!({ "ok": false, "error": format!("ID perangkat belum terdaftar di armada: {preview}") }),
            404,
        );
    }

    json_status(
        &json!({ "ok": true, "saved": saved, "invalid": invalid, "unknown": unknown }),
        200,
    )
}

/// Data peta lacak truk (`GET /api/lacak/posisi?rute=<vehicleId>&tanggal=YYYY-MM-DD`).
/// Paritas 1:1 dengan `src/app/api/lacak/posisi/route.ts`.
pub async fn get_truck_positions(req: Request, env: Env) -> Result<Response> {
    let db = env.d1("DB")?;
    let Some(me) = get_current_user(&req, &env, &db).await else {
        return json_status(&json!({ "error": "Tidak diizinkan" }), 403);
    };
    if !can(&me.roles, "lacak") {
        return json_status(&json!({ "error": "Tidak diizinkan" }), 403);
    }

    let trucks = match truck_board(&db).await {
        Ok(t) => t,
        Err(e) => return json_status(&json!({ "error": e }), 500),
    };
    let vehicle = query_param(&req, "rute");
    let date_param = query_param(&req, "tanggal");
    let now = now_unix_secs();
    let date_ymd = date_param
        .filter(|d| is_valid_date_ymd(d))
        .unwrap_or_else(|| wib_date_from_unix(now));

    let route = if let Some(ref vid) = vehicle {
        if trucks.iter().any(|t| &t.id == vid) {
            match route_of(&db, vid, &date_ymd).await {
                Ok(r) => Some(r),
                Err(e) => return json_status(&json!({ "error": e }), 500),
            }
        } else {
            None
        }
    } else {
        None
    };

    json_status(&json!({ "trucks": trucks, "route": route, "now": now }), 200)
}
