//! Query halaman lacak pengiriman publik (`/kiriman/:token` dan `/kiriman/:token/foto/:n`).
//! Paritas 1:1 dengan `trackingData` & `trackingProofKey` di `src/lib/ops/deliveries.ts`.

use serde::Deserialize;
use worker::D1Database;

use crate::auth::crypto::now_unix_secs;
use crate::db::driver::{delivery_items, delivery_proof_keys, TripLine};
use crate::db::{ji64, jstr};
use crate::domain::status::is_on_road;
use crate::domain::tracking::{coords_from_maps_url, sha256_hex};
use crate::domain::uditch_set::customer_item_name;

const DEFAULT_OFFICE_WA: &str = "081388885141";

#[derive(Debug, Clone)]
pub struct TrackDriver {
    pub name: String,
    pub phone: String,
}

#[derive(Debug, Clone)]
pub struct TrackVehicle {
    pub plate: String,
    pub name: String,
}

#[derive(Debug, Clone)]
pub struct TrackPos {
    pub lat: f64,
    pub lng: f64,
    pub at: i64,
}

#[derive(Debug, Clone)]
pub struct TrackData {
    pub id: String,
    pub number: String,
    pub status: String,
    pub date: String,
    pub contact_name: String,
    pub project: String,
    pub address: String,
    pub items: Vec<TripLine>,
    pub driver: Option<TrackDriver>,
    pub vehicle: Option<TrackVehicle>,
    pub loaded_at: Option<i64>,
    pub departed_at: Option<i64>,
    pub arrived_at: Option<i64>,
    pub delivered_at: Option<i64>,
    pub delay_reason: String,
    pub received_by: String,
    pub proof_count: usize,
    pub position: Option<TrackPos>,
    pub dest: Option<(f64, f64)>,
    pub maps_url: String,
    pub office_whatsapp: String,
}

#[derive(Debug, Deserialize)]
struct LinkRow {
    id: String,
    delivery_id: String,
    last_accessed_at: Option<i64>,
}

#[derive(Debug, Deserialize)]
struct DeliveryJoinedRow {
    id: String,
    number: String,
    status: String,
    date: String,
    proof_key: Option<String>,
    loaded_at: Option<i64>,
    departed_at: Option<i64>,
    arrived_at: Option<i64>,
    delivered_at: Option<i64>,
    delay_reason: Option<String>,
    received_by: Option<String>,
    vehicle_id: Option<String>,
    contact_name: Option<String>,
    project: Option<String>,
    address: Option<String>,
    maps_url: Option<String>,
    driver_name: Option<String>,
    driver_phone: Option<String>,
    vehicle_plate: Option<String>,
    vehicle_name: Option<String>,
}

#[derive(Debug, Deserialize)]
struct PosRow {
    lat: f64,
    lng: f64,
    at: i64,
}

#[derive(Debug, Deserialize)]
struct SettingValRow {
    value: String,
}

pub async fn tracking_data(db: &D1Database, token: &str) -> Result<Option<TrackData>, String> {
    let hash = sha256_hex(token);
    let link: Option<LinkRow> = db
        .prepare("SELECT id, delivery_id, last_accessed_at FROM ops_tracking_links WHERE token_hash = ?1 LIMIT 1")
        .bind(&[jstr(&hash)])
        .map_err(|e| e.to_string())?
        .first(None)
        .await
        .map_err(|e| e.to_string())?;
    let Some(link) = link else {
        return Ok(None);
    };

    let row: Option<DeliveryJoinedRow> = db
        .prepare(
            "SELECT d.id, d.number, d.status, d.date, d.proof_key,
                    d.loaded_at, d.departed_at, d.arrived_at, d.delivered_at,
                    d.delay_reason, d.received_by, d.vehicle_id,
                    c.name AS contact_name, o.project, o.address, o.maps_url,
                    dr.name AS driver_name, dr.phone AS driver_phone,
                    v.plate AS vehicle_plate, v.name AS vehicle_name
             FROM ops_deliveries d
             LEFT JOIN ops_orders o ON o.id = d.order_id
             LEFT JOIN fin_contacts c ON c.id = o.contact_id
             LEFT JOIN ops_drivers dr ON dr.id = d.driver_id
             LEFT JOIN ops_vehicles v ON v.id = d.vehicle_id
             WHERE d.id = ?1
             LIMIT 1",
        )
        .bind(&[jstr(&link.delivery_id)])
        .map_err(|e| e.to_string())?
        .first(None)
        .await
        .map_err(|e| e.to_string())?;
    let Some(d) = row else {
        return Ok(None);
    };

    // Catat kunjungan paling sering sekali per menit (halaman auto-refresh 30 detik).
    let now_sec = now_unix_secs();
    if link.last_accessed_at.map(|last| now_sec - last >= 60).unwrap_or(true) {
        let _ = db
            .prepare("UPDATE ops_tracking_links SET last_accessed_at = ?1 WHERE id = ?2")
            .bind(&[ji64(now_sec), jstr(&link.id)])
            .map_err(|e| e.to_string())?
            .run()
            .await;
    }

    let ids = vec![d.id.clone()];
    let mut items_map = delivery_items(db, &ids).await?;
    let items: Vec<TripLine> = items_map
        .remove(&d.id)
        .unwrap_or_default()
        .into_iter()
        .map(|mut l| {
            l.name = customer_item_name(&l.name);
            l
        })
        .collect();

    let proofs = delivery_proof_keys(db, &d.id, Some(d.proof_key.as_deref())).await?;

    let mut position = None;
    if is_on_road(&d.status, d.departed_at) {
        if let Some(ref vid) = d.vehicle_id {
            if !vid.is_empty() {
                let p: Option<PosRow> = db
                    .prepare("SELECT lat, lng, at FROM ops_positions WHERE vehicle_id = ?1 ORDER BY at DESC LIMIT 1")
                    .bind(&[jstr(vid)])
                    .map_err(|e| e.to_string())?
                    .first(None)
                    .await
                    .map_err(|e| e.to_string())?;
                if let Some(pos) = p {
                    position = Some(TrackPos { lat: pos.lat, lng: pos.lng, at: pos.at });
                }
            }
        }
    }

    let wa_row: Option<SettingValRow> = db
        .prepare("SELECT value FROM settings WHERE key = 'whatsapp' LIMIT 1")
        .first(None)
        .await
        .map_err(|e| e.to_string())?;
    let office_whatsapp = wa_row
        .map(|r| r.value)
        .filter(|v| !v.trim().is_empty())
        .unwrap_or_else(|| DEFAULT_OFFICE_WA.to_string());

    let maps_url = d.maps_url.unwrap_or_default();
    let dest = coords_from_maps_url(&maps_url);

    let driver = d.driver_name.map(|name| TrackDriver {
        name,
        phone: d.driver_phone.unwrap_or_default(),
    });
    let vehicle = d.vehicle_plate.map(|plate| TrackVehicle {
        plate,
        name: d.vehicle_name.unwrap_or_default(),
    });

    Ok(Some(TrackData {
        id: d.id,
        number: d.number,
        status: d.status,
        date: d.date,
        contact_name: d.contact_name.unwrap_or_default(),
        project: d.project.unwrap_or_default(),
        address: d.address.unwrap_or_default(),
        items,
        driver,
        vehicle,
        loaded_at: d.loaded_at,
        departed_at: d.departed_at,
        arrived_at: d.arrived_at,
        delivered_at: d.delivered_at,
        delay_reason: d.delay_reason.unwrap_or_default(),
        received_by: d.received_by.unwrap_or_default(),
        proof_count: proofs.len(),
        position,
        dest,
        maps_url,
        office_whatsapp,
    }))
}

pub async fn tracking_proof_key(db: &D1Database, token: &str, idx: usize) -> Result<Option<String>, String> {
    let hash = sha256_hex(token);
    let link: Option<LinkRow> = db
        .prepare("SELECT id, delivery_id, last_accessed_at FROM ops_tracking_links WHERE token_hash = ?1 LIMIT 1")
        .bind(&[jstr(&hash)])
        .map_err(|e| e.to_string())?
        .first(None)
        .await
        .map_err(|e| e.to_string())?;
    let Some(link) = link else {
        return Ok(None);
    };
    let keys = delivery_proof_keys(db, &link.delivery_id, None).await?;
    Ok(keys.into_iter().nth(idx))
}
