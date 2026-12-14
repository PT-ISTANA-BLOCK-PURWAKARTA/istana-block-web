//! Pencatatan & pembacaan posisi GPS (`POST /api/lacak/hp`, `GET/POST /api/lacak/gps*`, `GET /api/lacak/posisi`).
//! Paritas 1:1 dengan `src/lib/erp/tracking.ts`.

use std::collections::{HashMap, HashSet};
use serde::{Deserialize, Serialize};
use worker::D1Database;

use crate::auth::crypto::now_unix_secs;
use crate::db::{jf64, ji64, jopt_f64, jopt_i64, jstr};
use crate::domain::format::wib_day_start_unix;
use crate::domain::tracking::{
    clean_round, clean_speed, constant_time_eq_str, coords_from_maps_url, haversine_km, round6,
    sha256_hex, Fix,
};

const MOVING_KMH: f64 = 5.0;
const STALE_SEC: i64 = 30 * 60;

#[derive(Debug, Deserialize)]
pub struct ActiveTrip {
    pub id: String,
    pub number: String,
    pub vehicle_id: Option<String>,
}

#[derive(Debug, Deserialize)]
struct AtRow {
    at: i64,
}

#[derive(Debug, Deserialize)]
struct SettingValRow {
    value: String,
}

#[derive(Debug, Deserialize)]
struct IdRow {
    id: String,
}

#[derive(Debug, Deserialize)]
struct VehicleRow {
    id: String,
    plate: String,
    name: Option<String>,
    gps_device_id: Option<String>,
}

#[derive(Debug, Deserialize)]
struct LastPosRow {
    vehicle_id: String,
    lat: f64,
    lng: f64,
    speed: Option<f64>,
    heading: Option<f64>,
    at: i64,
    source: Option<String>,
}

#[derive(Debug, Deserialize)]
struct OnRoadTripRow {
    id: String,
    number: String,
    vehicle_id: String,
    status: String,
    contact_name: String,
    project: Option<String>,
    address: Option<String>,
    maps_url: Option<String>,
    driver: Option<String>,
}

#[derive(Debug, Deserialize)]
struct LastMoveRow {
    vehicle_id: String,
    at: i64,
}

#[derive(Debug, Deserialize)]
struct RoutePointRow {
    lat: f64,
    lng: f64,
    at: i64,
    speed: Option<f64>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TruckTripView {
    pub id: String,
    pub number: String,
    pub contact_name: String,
    pub destination: String,
    pub driver: Option<String>,
    pub status: String,
    pub dest: Option<(f64, f64)>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TruckView {
    pub id: String,
    pub plate: String,
    pub name: String,
    pub has_device: bool,
    pub lat: Option<f64>,
    pub lng: Option<f64>,
    pub speed: Option<f64>,
    pub heading: Option<f64>,
    pub at: Option<i64>,
    pub source: Option<String>,
    pub state: &'static str,
    pub stopped_since: Option<i64>,
    pub trip: Option<TruckTripView>,
    pub distance_km: Option<f64>,
}

#[derive(Debug, Serialize)]
pub struct RouteView {
    pub points: Vec<(f64, f64, i64, f64)>,
    pub km: f64,
}

pub async fn check_gps_key(db: &D1Database, key: Option<&str>) -> Result<bool, String> {
    let Some(k) = key.filter(|s| s.len() >= 16) else {
        return Ok(false);
    };
    let row: Option<SettingValRow> = db
        .prepare("SELECT value FROM settings WHERE key = 'gps_ingest_key_hash' LIMIT 1")
        .first(None)
        .await
        .map_err(|e| e.to_string())?;
    let Some(r) = row else {
        return Ok(false);
    };
    let got = sha256_hex(k);
    Ok(constant_time_eq_str(&got, &r.value))
}

pub async fn find_vehicle_by_gps_device(db: &D1Database, device: &str) -> Result<Option<String>, String> {
    let row: Option<IdRow> = db
        .prepare("SELECT id FROM ops_vehicles WHERE gps_device_id = ?1 LIMIT 1")
        .bind(&[jstr(device)])
        .map_err(|e| e.to_string())?
        .first(None)
        .await
        .map_err(|e| e.to_string())?;
    Ok(row.map(|r| r.id))
}

pub async fn active_trip_of_driver(db: &D1Database, driver_id: &str) -> Result<Option<ActiveTrip>, String> {
    db.prepare(
        "SELECT id, number, vehicle_id FROM ops_deliveries
         WHERE driver_id = ?1
           AND status IN ('berangkat', 'tiba', 'tertunda')
           AND departed_at IS NOT NULL
         ORDER BY departed_at DESC
         LIMIT 1",
    )
    .bind(&[jstr(driver_id)])
    .map_err(|e| e.to_string())?
    .first(None)
    .await
    .map_err(|e| e.to_string())
}

pub async fn record_fixes(
    db: &D1Database,
    vehicle_id: &str,
    fixes: Vec<Fix>,
    source: &str,
    user_id: Option<i64>,
) -> Result<usize, String> {
    let now = now_unix_secs();
    let rows: Vec<Fix> = fixes
        .into_iter()
        .map(|mut f| {
            f.at = f.at.min(now + 300);
            f
        })
        .filter(|f| f.at > now - 30 * 86_400)
        .collect();
    if rows.is_empty() {
        return Ok(0);
    }

    let min_at = rows.iter().map(|r| r.at).min().unwrap_or(now);
    let max_at = rows.iter().map(|r| r.at).max().unwrap_or(now);

    let existing_rows: Vec<AtRow> = db
        .prepare(
            "SELECT at FROM ops_positions
             WHERE vehicle_id = ?1 AND at >= ?2 AND at <= ?3",
        )
        .bind(&[jstr(vehicle_id), ji64(min_at), ji64(max_at)])
        .map_err(|e| e.to_string())?
        .all()
        .await
        .map_err(|e| e.to_string())?
        .results()
        .map_err(|e| e.to_string())?;
    let mut seen: HashSet<i64> = existing_rows.into_iter().map(|r| r.at).collect();

    let mut fresh = Vec::new();
    for f in rows {
        if seen.insert(f.at) {
            fresh.push(f);
        }
    }
    if fresh.is_empty() {
        return Ok(0);
    }

    let mut stmts = Vec::with_capacity(fresh.len());
    for f in &fresh {
        let stmt = db
            .prepare(
                "INSERT INTO ops_positions (vehicle_id, lat, lng, speed, heading, accuracy, at, received_at, source, user_id)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
            )
            .bind(&[
                jstr(vehicle_id),
                jf64(round6(f.lat)),
                jf64(round6(f.lng)),
                jopt_f64(clean_speed(f.speed)),
                jopt_f64(clean_round(f.heading)),
                jopt_f64(clean_round(f.accuracy)),
                ji64(f.at),
                ji64(now),
                jstr(source),
                jopt_i64(user_id),
            ])
            .map_err(|e| e.to_string())?;
        stmts.push(stmt);
    }
    db.batch(stmts).await.map_err(|e| e.to_string())?;
    Ok(fresh.len())
}

/// Posisi terakhir tiap truk aktif, status gerak, dan surat jalan yang sedang diantar (`GET /api/lacak/posisi`).
pub async fn truck_board(db: &D1Database) -> Result<Vec<TruckView>, String> {
    let now = now_unix_secs();

    let vehicles: Vec<VehicleRow> = db
        .prepare("SELECT id, plate, name, gps_device_id FROM ops_vehicles WHERE active = 1 ORDER BY plate ASC")
        .all()
        .await
        .map_err(|e| e.to_string())?
        .results()
        .map_err(|e| e.to_string())?;

    let last_rows: Vec<LastPosRow> = db
        .prepare(
            "SELECT p.vehicle_id, p.lat, p.lng, p.speed, p.heading, p.at, p.source
             FROM ops_positions p
             JOIN (SELECT vehicle_id, MAX(at) AS at FROM ops_positions GROUP BY vehicle_id) m
               ON m.vehicle_id = p.vehicle_id AND m.at = p.at
             GROUP BY p.vehicle_id",
        )
        .all()
        .await
        .map_err(|e| e.to_string())?
        .results()
        .map_err(|e| e.to_string())?;

    let trip_rows: Vec<OnRoadTripRow> = db
        .prepare(
            "SELECT d.id, d.number, d.vehicle_id, d.status, c.name AS contact_name,
                    o.project, o.address, o.maps_url, dr.name AS driver
             FROM ops_deliveries d
             JOIN ops_orders o ON o.id = d.order_id
             JOIN fin_contacts c ON c.id = o.contact_id
             LEFT JOIN ops_drivers dr ON dr.id = d.driver_id
             WHERE (d.status IN ('berangkat', 'tiba') OR (d.status = 'tertunda' AND d.departed_at IS NOT NULL))
               AND d.vehicle_id IS NOT NULL
             ORDER BY d.departed_at DESC",
        )
        .all()
        .await
        .map_err(|e| e.to_string())?
        .results()
        .map_err(|e| e.to_string())?;

    let stopped_ids: Vec<String> = last_rows
        .iter()
        .filter(|p| now - p.at <= STALE_SEC && p.speed.unwrap_or(0.0) < MOVING_KMH)
        .map(|p| p.vehicle_id.clone())
        .collect();

    let mut last_moving: HashMap<String, i64> = HashMap::new();
    for chunk in stopped_ids.chunks(50) {
        if chunk.is_empty() {
            continue;
        }
        let placeholders = (1..=chunk.len())
            .map(|i| format!("?{i}"))
            .collect::<Vec<_>>()
            .join(", ");
        let p_speed = chunk.len() + 1;
        let p_since = chunk.len() + 2;
        let sql = format!(
            "SELECT vehicle_id, MAX(at) AS at FROM ops_positions
             WHERE vehicle_id IN ({placeholders}) AND speed >= ?{p_speed} AND at >= ?{p_since}
             GROUP BY vehicle_id"
        );
        let mut binds: Vec<worker::wasm_bindgen::JsValue> = chunk.iter().map(|v| jstr(v)).collect();
        binds.push(jf64(MOVING_KMH));
        binds.push(ji64(now - 86_400));
        let rows: Vec<LastMoveRow> = db
            .prepare(&sql)
            .bind(&binds)
            .map_err(|e| e.to_string())?
            .all()
            .await
            .map_err(|e| e.to_string())?
            .results()
            .map_err(|e| e.to_string())?;
        for r in rows {
            last_moving.insert(r.vehicle_id, r.at);
        }
    }

    let mut last_by: HashMap<&str, &LastPosRow> = HashMap::new();
    for p in &last_rows {
        last_by.insert(p.vehicle_id.as_str(), p);
    }
    let mut trip_by: HashMap<&str, &OnRoadTripRow> = HashMap::new();
    for t in &trip_rows {
        trip_by.entry(t.vehicle_id.as_str()).or_insert(t);
    }

    let mut out = Vec::with_capacity(vehicles.len());
    for v in &vehicles {
        let p = last_by.get(v.id.as_str()).copied();
        let t = trip_by.get(v.id.as_str()).copied();
        let state = match p {
            None => "belum_ada",
            Some(pos) if now - pos.at > STALE_SEC => "tanpa_sinyal",
            Some(pos) if pos.speed.unwrap_or(0.0) >= MOVING_KMH => "bergerak",
            Some(_) => "berhenti",
        };
        let dest = t
            .and_then(|tr| tr.maps_url.as_deref())
            .and_then(coords_from_maps_url);
        let distance_km = match (p, dest) {
            (Some(pos), Some(d)) => Some((haversine_km((pos.lat, pos.lng), d) * 10.0).round() / 10.0),
            _ => None,
        };
        let trip_view = t.map(|tr| {
            let proj = tr.project.as_deref().unwrap_or("").trim();
            let first_addr = tr
                .address
                .as_deref()
                .unwrap_or("")
                .lines()
                .next()
                .unwrap_or("")
                .trim();
            let destination = if !proj.is_empty() { proj } else { first_addr }.to_string();
            TruckTripView {
                id: tr.id.clone(),
                number: tr.number.clone(),
                contact_name: tr.contact_name.clone(),
                destination,
                driver: tr.driver.clone(),
                status: tr.status.clone(),
                dest,
            }
        });
        out.push(TruckView {
            id: v.id.clone(),
            plate: v.plate.clone(),
            name: v.name.clone().unwrap_or_default(),
            has_device: v.gps_device_id.as_deref().is_some_and(|s| !s.is_empty()),
            lat: p.map(|pos| pos.lat),
            lng: p.map(|pos| pos.lng),
            speed: p.and_then(|pos| pos.speed),
            heading: p.and_then(|pos| pos.heading),
            at: p.map(|pos| pos.at),
            source: p.and_then(|pos| pos.source.clone()),
            state,
            stopped_since: if state == "berhenti" {
                last_moving.get(&v.id).copied()
            } else {
                None
            },
            trip: trip_view,
            distance_km,
        });
    }
    Ok(out)
}

/// Rute satu truk pada satu tanggal WIB (`YYYY-MM-DD`).
pub async fn route_of(db: &D1Database, vehicle_id: &str, date_ymd: &str) -> Result<RouteView, String> {
    let Some(start) = wib_day_start_unix(date_ymd) else {
        return Ok(RouteView { points: Vec::new(), km: 0.0 });
    };
    let end = start + 86_400;
    let rows: Vec<RoutePointRow> = db
        .prepare(
            "SELECT lat, lng, at, speed FROM ops_positions
             WHERE vehicle_id = ?1 AND at >= ?2 AND at <= ?3
             ORDER BY at ASC
             LIMIT 5000",
        )
        .bind(&[jstr(vehicle_id), ji64(start), ji64(end)])
        .map_err(|e| e.to_string())?
        .all()
        .await
        .map_err(|e| e.to_string())?
        .results()
        .map_err(|e| e.to_string())?;

    let mut km = 0.0;
    for i in 1..rows.len() {
        km += haversine_km((rows[i - 1].lat, rows[i - 1].lng), (rows[i].lat, rows[i].lng));
    }
    let points = rows
        .into_iter()
        .map(|r| (r.lat, r.lng, r.at, r.speed.unwrap_or(0.0)))
        .collect();
    Ok(RouteView {
        points,
        km: (km * 10.0).round() / 10.0,
    })
}
