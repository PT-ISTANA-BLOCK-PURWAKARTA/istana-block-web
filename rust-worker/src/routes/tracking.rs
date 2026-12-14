//! Endpoint `POST /api/lacak/hp` — paritas 1:1 dengan `src/app/api/lacak/hp/route.ts`.

use serde::Deserialize;
use serde_json::json;
use worker::{Env, Request, Response, Result};

use crate::auth::crypto::now_unix_secs;
use crate::auth::get_current_user;
use crate::db::tracking::{active_trip_of_driver, record_fixes};
use crate::domain::roles::can;
use crate::domain::tracking::{normalize_fix_at, valid_fix, Fix};
use crate::routes::{check_same_origin, json_status};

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
