//! Pencatatan posisi GPS dari HP sopir (`POST /api/lacak/hp`).
//! Paritas dengan `src/lib/erp/tracking.ts`.

use std::collections::HashSet;
use serde::Deserialize;
use worker::D1Database;

use crate::auth::crypto::now_unix_secs;
use crate::db::{jf64, ji64, jopt_f64, jopt_i64, jstr};
use crate::domain::tracking::{clean_round, clean_speed, round6, Fix};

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
