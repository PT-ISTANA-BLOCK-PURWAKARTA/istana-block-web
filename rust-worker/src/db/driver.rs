//! Query tugas sopir, isi muatan, dan daftar foto bukti.
//! Paritas dengan `src/lib/erp/driver.ts`, `src/lib/erp/ops.ts` (`deliveryItems`), dan `src/lib/ops/deliveries.ts`.

use std::collections::HashMap;
use serde::Deserialize;
use worker::D1Database;

use crate::auth::crypto::now_unix_secs;
use crate::db::jstr;
use crate::domain::format::{add_days, wib_date_from_unix};
use crate::domain::prices::hide_prices;
use crate::domain::uditch_set::is_set_unit;

#[derive(Debug, Clone)]
pub struct TripLine {
    pub name: String,
    pub qty: f64,
    pub unit: String,
}

#[derive(Debug, Clone)]
pub struct DriverTrip {
    pub id: String,
    pub number: String,
    pub date: String,
    pub status: String,
    pub received_by: String,
    pub proof_keys: Vec<String>,
    pub delivered_at: Option<i64>,
    pub loaded_at: Option<i64>,
    pub departed_at: Option<i64>,
    pub arrived_at: Option<i64>,
    pub delay_reason: String,
    pub note: String,
    pub order_number: String,
    pub contact_name: String,
    pub contact_phone: String,
    pub project: String,
    pub address: String,
    pub maps_url: String,
    pub site_contact: String,
    pub order_note: String,
    pub plate: Option<String>,
    pub lines: Vec<TripLine>,
}

#[derive(Debug, Deserialize)]
struct TripRow {
    id: String,
    number: String,
    date: String,
    status: String,
    received_by: Option<String>,
    legacy_proof: Option<String>,
    delivered_at: Option<i64>,
    loaded_at: Option<i64>,
    departed_at: Option<i64>,
    arrived_at: Option<i64>,
    delay_reason: Option<String>,
    note: Option<String>,
    order_number: String,
    contact_name: String,
    contact_phone: Option<String>,
    project: Option<String>,
    address: Option<String>,
    maps_url: Option<String>,
    site_contact: Option<String>,
    order_note: Option<String>,
    plate: Option<String>,
}

#[derive(Debug, Deserialize)]
struct ItemRow {
    delivery_id: String,
    qty: f64,
    unit: Option<String>,
    item_unit: Option<String>,
    name: Option<String>,
    description: Option<String>,
}

#[derive(Debug, Deserialize)]
struct ProofKeyRow {
    file_key: String,
}

#[derive(Debug, Deserialize)]
struct CountRow {
    n: i64,
}

#[derive(Debug, Deserialize)]
struct LegacyProofRow {
    proof_key: Option<String>,
}

#[derive(Debug, Deserialize)]
struct OwnerCheckRow {
    #[allow(dead_code)]
    id: String,
}

pub async fn delivery_items(
    db: &D1Database,
    delivery_ids: &[String],
) -> Result<HashMap<String, Vec<TripLine>>, String> {
    let mut out: HashMap<String, Vec<TripLine>> = HashMap::new();
    if delivery_ids.is_empty() {
        return Ok(out);
    }
    for part in delivery_ids.chunks(90) {
        let placeholders = (1..=part.len())
            .map(|i| format!("?{i}"))
            .collect::<Vec<_>>()
            .join(", ");
        let sql = format!(
            "SELECT dl.delivery_id, dl.qty, ol.unit, i.unit AS item_unit, i.name, ol.description
             FROM ops_delivery_lines dl
             JOIN ops_order_lines ol ON ol.id = dl.order_line_id
             LEFT JOIN fin_items i ON i.id = dl.item_id
             WHERE dl.delivery_id IN ({placeholders})"
        );
        let binds: Vec<_> = part.iter().map(|id| jstr(id)).collect();
        let rows: Vec<ItemRow> = db
            .prepare(&sql)
            .bind(&binds)
            .map_err(|e| e.to_string())?
            .all()
            .await
            .map_err(|e| e.to_string())?
            .results()
            .map_err(|e| e.to_string())?;
        for r in rows {
            let set_label = if is_set_unit(r.unit.as_deref()) {
                r.description
                    .as_deref()
                    .unwrap_or("")
                    .split(" — ")
                    .next()
                    .unwrap_or("")
                    .trim()
                    .to_string()
            } else {
                String::new()
            };
            let name = if !set_label.is_empty() {
                set_label
            } else {
                r.name.unwrap_or_default()
            };
            let unit = r
                .unit
                .filter(|u| !u.is_empty())
                .or(r.item_unit)
                .unwrap_or_default();
            out.entry(r.delivery_id).or_default().push(TripLine {
                name,
                qty: r.qty,
                unit,
            });
        }
    }
    Ok(out)
}

pub async fn delivery_proof_keys(
    db: &D1Database,
    delivery_id: &str,
    legacy: Option<Option<&str>>,
) -> Result<Vec<String>, String> {
    let rows: Vec<ProofKeyRow> = db
        .prepare(
            "SELECT file_key FROM ops_delivery_proofs
             WHERE delivery_id = ?1 AND kind = 'photo'
             ORDER BY created_at ASC, id ASC",
        )
        .bind(&[jstr(delivery_id)])
        .map_err(|e| e.to_string())?
        .all()
        .await
        .map_err(|e| e.to_string())?
        .results()
        .map_err(|e| e.to_string())?;

    let mut keys: Vec<String> = rows.into_iter().map(|r| r.file_key).collect();
    let old = match legacy {
        Some(v) => v.map(|s| s.to_string()),
        None => db
            .prepare("SELECT proof_key FROM ops_deliveries WHERE id = ?1 LIMIT 1")
            .bind(&[jstr(delivery_id)])
            .map_err(|e| e.to_string())?
            .first::<LegacyProofRow>(None)
            .await
            .map_err(|e| e.to_string())?
            .and_then(|r| r.proof_key),
    };
    if let Some(old_key) = old.filter(|k| !k.is_empty()) {
        if !keys.contains(&old_key) {
            keys.insert(0, old_key);
        }
    }
    Ok(keys)
}

pub async fn proof_row_count(db: &D1Database, delivery_id: &str) -> Result<usize, String> {
    let row: Option<CountRow> = db
        .prepare("SELECT count(*) AS n FROM ops_delivery_proofs WHERE delivery_id = ?1")
        .bind(&[jstr(delivery_id)])
        .map_err(|e| e.to_string())?
        .first(None)
        .await
        .map_err(|e| e.to_string())?;
    Ok(row.map(|r| r.n.max(0) as usize).unwrap_or(0))
}

/// Cek apakah foto bukti `file_key` milik surat jalan sopir `driver_id`.
pub async fn driver_owns_proof(db: &D1Database, driver_id: &str, file_key: &str) -> Result<bool, String> {
    let legacy: Option<OwnerCheckRow> = db
        .prepare("SELECT id FROM ops_deliveries WHERE proof_key = ?1 AND driver_id = ?2 LIMIT 1")
        .bind(&[jstr(file_key), jstr(driver_id)])
        .map_err(|e| e.to_string())?
        .first(None)
        .await
        .map_err(|e| e.to_string())?;
    if legacy.is_some() {
        return Ok(true);
    }
    let modern: Option<OwnerCheckRow> = db
        .prepare(
            "SELECT d.id FROM ops_delivery_proofs p
             JOIN ops_deliveries d ON d.id = p.delivery_id
             WHERE p.file_key = ?1 AND d.driver_id = ?2 LIMIT 1",
        )
        .bind(&[jstr(file_key), jstr(driver_id)])
        .map_err(|e| e.to_string())?
        .first(None)
        .await
        .map_err(|e| e.to_string())?;
    Ok(modern.is_some())
}

pub async fn driver_trips(
    db: &D1Database,
    driver_id: &str,
    only_id: Option<&str>,
) -> Result<Vec<DriverTrip>, String> {
    let today = wib_date_from_unix(now_unix_secs());
    let since = add_days(&today, -1);

    let rows: Vec<TripRow> = if let Some(id) = only_id {
        db.prepare(
            "SELECT d.id, d.number, d.date, d.status, d.received_by, d.proof_key AS legacy_proof,
                    d.delivered_at, d.loaded_at, d.departed_at, d.arrived_at,
                    coalesce(d.delay_reason, '') AS delay_reason, d.note,
                    o.number AS order_number, c.name AS contact_name, c.phone AS contact_phone,
                    o.project, o.address, o.maps_url, o.site_contact, o.note AS order_note,
                    v.plate
             FROM ops_deliveries d
             JOIN ops_orders o ON o.id = d.order_id
             JOIN fin_contacts c ON c.id = o.contact_id
             LEFT JOIN ops_vehicles v ON v.id = d.vehicle_id
             WHERE d.driver_id = ?1 AND d.id = ?2
             LIMIT 1",
        )
        .bind(&[jstr(driver_id), jstr(id)])
        .map_err(|e| e.to_string())?
        .all()
        .await
        .map_err(|e| e.to_string())?
        .results()
        .map_err(|e| e.to_string())?
    } else {
        db.prepare(
            "SELECT d.id, d.number, d.date, d.status, d.received_by, d.proof_key AS legacy_proof,
                    d.delivered_at, d.loaded_at, d.departed_at, d.arrived_at,
                    coalesce(d.delay_reason, '') AS delay_reason, d.note,
                    o.number AS order_number, c.name AS contact_name, c.phone AS contact_phone,
                    o.project, o.address, o.maps_url, o.site_contact, o.note AS order_note,
                    v.plate
             FROM ops_deliveries d
             JOIN ops_orders o ON o.id = d.order_id
             JOIN fin_contacts c ON c.id = o.contact_id
             LEFT JOIN ops_vehicles v ON v.id = d.vehicle_id
             WHERE d.driver_id = ?1
               AND (d.status IN ('dijadwalkan','dimuat','berangkat','tiba','tertunda')
                    OR (d.status = 'terkirim' AND d.date >= ?2))
             ORDER BY CASE d.status
                 WHEN 'berangkat' THEN 0 WHEN 'tiba' THEN 0 WHEN 'tertunda' THEN 0
                 WHEN 'dimuat' THEN 1 WHEN 'dijadwalkan' THEN 2 ELSE 3 END,
                 d.date, d.number
             LIMIT 60",
        )
        .bind(&[jstr(driver_id), jstr(&since)])
        .map_err(|e| e.to_string())?
        .all()
        .await
        .map_err(|e| e.to_string())?
        .results()
        .map_err(|e| e.to_string())?
    };

    let ids: Vec<String> = rows.iter().map(|r| r.id.clone()).collect();
    let mut items = delivery_items(db, &ids).await?;
    let single_proofs = if only_id.is_some() {
        if let Some(first) = rows.first() {
            Some(delivery_proof_keys(db, &first.id, Some(first.legacy_proof.as_deref())).await?)
        } else {
            None
        }
    } else {
        None
    };

    let mut out = Vec::with_capacity(rows.len());
    for (idx, r) in rows.into_iter().enumerate() {
        let proof_keys = if let Some(ref sp) = single_proofs {
            if idx == 0 { sp.clone() } else { vec![] }
        } else {
            r.legacy_proof.into_iter().filter(|k| !k.is_empty()).collect()
        };
        let lines = items.remove(&r.id).unwrap_or_default();
        out.push(DriverTrip {
            id: r.id,
            number: r.number,
            date: r.date,
            status: r.status,
            received_by: r.received_by.unwrap_or_default(),
            proof_keys,
            delivered_at: r.delivered_at,
            loaded_at: r.loaded_at,
            departed_at: r.departed_at,
            arrived_at: r.arrived_at,
            delay_reason: hide_prices(r.delay_reason.as_deref().unwrap_or("")),
            note: hide_prices(r.note.as_deref().unwrap_or("")),
            order_number: r.order_number,
            contact_name: r.contact_name,
            contact_phone: r.contact_phone.unwrap_or_default(),
            project: r.project.unwrap_or_default(),
            address: r.address.unwrap_or_default(),
            maps_url: r.maps_url.unwrap_or_default(),
            site_contact: r.site_contact.unwrap_or_default(),
            order_note: hide_prices(r.order_note.as_deref().unwrap_or("")),
            plate: r.plate,
            lines,
        });
    }
    Ok(out)
}
