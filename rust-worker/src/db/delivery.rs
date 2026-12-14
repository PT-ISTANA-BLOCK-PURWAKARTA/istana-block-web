//! Transisi status surat jalan oleh sopir, unggah foto bukti, posting stok & jurnal HPP,
//! dan pembaruan status pesanan.
//! Paritas 1:1 dengan `src/app/operasional/actions/deliveries.ts` + `src/lib/erp/ops.ts` + `src/lib/erp/orders.ts`.

use std::collections::HashMap;
use serde::Deserialize;
use worker::{Bucket, D1Database, D1PreparedStatement};

use crate::auth::crypto::{now_unix_secs, uuid_v4};
use crate::auth::CurrentUser;
use crate::db::driver::{delivery_proof_keys, proof_row_count};
use crate::db::{jf64, ji64, jopt_i64, jopt_str, jstr};
use crate::domain::format::{is_archive_id, wib_date_from_unix};
use crate::domain::roles::can;
use crate::domain::status::{
    allowed_next, driver_base, driver_step_label, flow_index, is_posted, is_valid_status,
    status_label, status_title, FLOW_STEPS, MAX_DELIVERY_PROOFS,
};
use crate::domain::uditch_set::{cover_name_of, is_set_unit, set_grade, SET_COVERS};
use crate::media::{delete_image, save_delivery_image};

const EPS: f64 = 1e-9;

#[derive(Debug, Deserialize)]
struct DeliveryRow {
    id: String,
    number: String,
    order_id: String,
    date: String,
    driver_id: Option<String>,
    status: String,
    loaded_at: Option<i64>,
    departed_at: Option<i64>,
    arrived_at: Option<i64>,
    delivered_at: Option<i64>,
    delay_reason: Option<String>,
    received_by: Option<String>,
    proof_key: Option<String>,
}

#[derive(Debug, Deserialize)]
struct SettingRow {
    value: String,
}

#[derive(Debug, Deserialize)]
struct ContextRow {
    customer: String,
    driver: Option<String>,
}

#[derive(Debug, Deserialize)]
struct AccountRow {
    id: String,
    system_key: Option<String>,
}

#[derive(Debug, Deserialize)]
struct OrderRow {
    #[allow(dead_code)]
    id: String,
    number: String,
    contact_id: String,
    status: String,
}

#[derive(Debug, Deserialize)]
struct PostLineRow {
    qty: f64,
    item_id: String,
    item_name: String,
    item_kind: String,
    item_buy_price: i64,
    item_track_stock: i64,
    item_production_line: Option<String>,
    ol_unit: Option<String>,
    ol_description: Option<String>,
}

#[derive(Debug, Deserialize)]
struct CoverItemRow {
    id: String,
    name: String,
    kind: String,
    buy_price: i64,
    track_stock: i64,
}

#[derive(Debug, Deserialize)]
struct StockLevelRow {
    item_id: String,
    qty: f64,
    value: f64,
}

#[derive(Debug, Deserialize)]
struct OrderLineQty {
    id: String,
    qty: f64,
}

#[derive(Debug, Deserialize)]
struct OrderShipAgg {
    id: String,
    shipped: f64,
    delivered: f64,
}

pub struct UploadedFile {
    pub filename: String,
    pub content_type: String,
    pub bytes: Vec<u8>,
}

pub struct TransitionResult {
    pub id: String,
    pub to: String,
    pub code: String,
    pub noop: bool,
}

impl TransitionResult {
    pub fn done_message(&self) -> String {
        if self.noop {
            format!("~Surat jalan sudah berstatus {}.", status_label(&self.to).to_lowercase())
        } else {
            format!("~Status surat jalan {}: {}.", self.code, status_label(&self.to))
        }
    }
}

async fn get_lock_date(db: &D1Database) -> String {
    let row: Option<SettingRow> = match db
        .prepare("SELECT value FROM settings WHERE key = 'fin_lock_date' LIMIT 1")
        .first(None)
        .await
    {
        Ok(r) => r,
        Err(_) => None,
    };
    let s = row.map(|r| r.value).unwrap_or_default();
    if s.len() == 10 && s.as_bytes()[4] == b'-' && s.as_bytes()[7] == b'-' {
        s
    } else {
        String::new()
    }
}

fn unpost_delivery_ops(db: &D1Database, delivery_id: &str) -> Result<Vec<D1PreparedStatement>, String> {
    let s1 = db
        .prepare("DELETE FROM inv_stock_moves WHERE source = 'pengiriman' AND source_id = ?1")
        .bind(&[jstr(delivery_id)])
        .map_err(|e| e.to_string())?;
    let s2 = db
        .prepare(
            "DELETE FROM fin_journal_lines WHERE journal_id IN (SELECT id FROM fin_journals WHERE source = 'pengiriman' AND source_id = ?1)",
        )
        .bind(&[jstr(delivery_id)])
        .map_err(|e| e.to_string())?;
    let s3 = db
        .prepare("DELETE FROM fin_journals WHERE source = 'pengiriman' AND source_id = ?1")
        .bind(&[jstr(delivery_id)])
        .map_err(|e| e.to_string())?;
    Ok(vec![s1, s2, s3])
}

async fn post_delivery_ops(
    db: &D1Database,
    delivery_id: &str,
    delivery_number: &str,
    delivery_date: &str,
    order_id: &str,
    created_by: Option<i64>,
    now: i64,
) -> Result<Vec<D1PreparedStatement>, String> {
    let acc_rows: Vec<AccountRow> = db
        .prepare("SELECT id, system_key FROM fin_accounts WHERE system_key IS NOT NULL")
        .all()
        .await
        .map_err(|e| e.to_string())?
        .results()
        .map_err(|e| e.to_string())?;
    let by_sys: HashMap<String, String> = acc_rows
        .into_iter()
        .filter_map(|a| a.system_key.map(|k| (k, a.id)))
        .collect();
    let sys_acc = |key: &str| -> Result<String, String> {
        by_sys
            .get(key)
            .cloned()
            .ok_or_else(|| format!("Akun sistem \"{key}\" tidak ditemukan. Periksa bagan akun."))
    };

    let rows: Vec<PostLineRow> = db
        .prepare(
            "SELECT dl.qty, i.id AS item_id, i.name AS item_name, i.kind AS item_kind,
                    i.buy_price AS item_buy_price, i.track_stock AS item_track_stock,
                    i.production_line AS item_production_line,
                    ol.unit AS ol_unit, ol.description AS ol_description
             FROM ops_delivery_lines dl
             JOIN fin_items i ON i.id = dl.item_id
             LEFT JOIN ops_order_lines ol ON ol.id = dl.order_line_id
             WHERE dl.delivery_id = ?1",
        )
        .bind(&[jstr(delivery_id)])
        .map_err(|e| e.to_string())?
        .all()
        .await
        .map_err(|e| e.to_string())?
        .results()
        .map_err(|e| e.to_string())?;

    let has_sets = rows
        .iter()
        .any(|r| is_set_unit(r.ol_unit.as_deref()) && r.item_production_line.as_deref() == Some("uditch"));
    let covers: Vec<CoverItemRow> = if has_sets {
        db.prepare(
            "SELECT id, name, kind, buy_price, track_stock FROM fin_items
             WHERE production_line = 'tutup_uditch' AND active = 1",
        )
        .all()
        .await
        .map_err(|e| e.to_string())?
        .results()
        .map_err(|e| e.to_string())?
    } else {
        vec![]
    };

    struct ExpLine {
        qty: f64,
        item_id: String,
        name: String,
        kind: String,
        buy_price: i64,
        track_stock: bool,
    }
    let mut expanded: Vec<ExpLine> = Vec::with_capacity(rows.len());
    for r in rows {
        let is_set = is_set_unit(r.ol_unit.as_deref()) && r.item_production_line.as_deref() == Some("uditch");
        let cover_match = if is_set {
            let grade = set_grade(r.ol_description.as_deref());
            cover_name_of(&r.item_name, grade).and_then(|cname| {
                covers
                    .iter()
                    .find(|c| c.name.eq_ignore_ascii_case(&cname))
            })
        } else {
            None
        };
        expanded.push(ExpLine {
            qty: r.qty,
            item_id: r.item_id,
            name: r.item_name,
            kind: r.item_kind,
            buy_price: r.item_buy_price,
            track_stock: r.item_track_stock != 0,
        });
        if let Some(c) = cover_match {
            expanded.push(ExpLine {
                qty: r.qty * SET_COVERS,
                item_id: c.id.clone(),
                name: c.name.clone(),
                kind: c.kind.clone(),
                buy_price: c.buy_price,
                track_stock: c.track_stock != 0,
            });
        }
    }

    let order: Option<OrderRow> = db
        .prepare("SELECT id, number, contact_id, status FROM ops_orders WHERE id = ?1 LIMIT 1")
        .bind(&[jstr(order_id)])
        .map_err(|e| e.to_string())?
        .first(None)
        .await
        .map_err(|e| e.to_string())?;

    let level_rows: Vec<StockLevelRow> = db
        .prepare(
            "SELECT item_id, coalesce(sum(qty), 0) AS qty, coalesce(sum(value), 0) AS value
             FROM inv_stock_moves
             WHERE coalesce(source_id, '') <> ?1
             GROUP BY item_id",
        )
        .bind(&[jstr(delivery_id)])
        .map_err(|e| e.to_string())?
        .all()
        .await
        .map_err(|e| e.to_string())?
        .results()
        .map_err(|e| e.to_string())?;
    let levels: HashMap<String, (f64, f64)> = level_rows
        .into_iter()
        .map(|l| (l.item_id, (l.qty, l.value)))
        .collect();

    let is_uditch_sj = delivery_number.starts_with("SJ-UD/");
    let mut ops: Vec<D1PreparedStatement> = Vec::new();

    struct JLine {
        account_id: String,
        debit: i64,
        credit: i64,
        memo: String,
        contact_id: Option<String>,
    }
    let mut jlines: Vec<JLine> = Vec::new();

    for line in expanded {
        let is_stock = line.track_stock && matches!(line.kind.as_str(), "barang_jadi" | "bahan_baku");
        if !is_stock || line.qty <= 0.0 {
            continue;
        }
        let unit_cost = match levels.get(&line.item_id) {
            Some(&(q, v)) if q > 0.0005 && v > 0.0 => v / q,
            _ => line.buy_price as f64,
        };
        let value = (line.qty * unit_cost).round() as i64;
        let move_id = uuid_v4();
        let stmt = db
            .prepare(
                "INSERT INTO inv_stock_moves (id, item_id, date, qty, value, source, source_id, note, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, 'pengiriman', ?6, ?7, ?8, ?8)",
            )
            .bind(&[
                jstr(&move_id),
                jstr(&line.item_id),
                jstr(delivery_date),
                jf64(-line.qty),
                ji64(-value),
                jstr(delivery_id),
                jstr(delivery_number),
                ji64(now),
            ])
            .map_err(|e| e.to_string())?;
        ops.push(stmt);

        if value != 0 && !is_uditch_sj {
            let hpp_acc = sys_acc("hpp")?;
            let inv_acc = if line.kind == "bahan_baku" {
                sys_acc("persediaan_bahan")?
            } else {
                sys_acc("persediaan_jadi")?
            };
            let (d_val, c_val) = if value < 0 { (0, -value) } else { (value, 0) };
            jlines.push(JLine {
                account_id: hpp_acc,
                debit: d_val,
                credit: c_val,
                memo: line.name.clone(),
                contact_id: order.as_ref().map(|o| o.contact_id.clone()),
            });
            jlines.push(JLine {
                account_id: inv_acc,
                debit: c_val,
                credit: d_val,
                memo: line.name,
                contact_id: None,
            });
        }
    }

    if !jlines.is_empty() {
        let debit_sum: i64 = jlines.iter().map(|l| l.debit).sum();
        let credit_sum: i64 = jlines.iter().map(|l| l.credit).sum();
        if debit_sum != credit_sum {
            return Err(format!("Jurnal tidak seimbang: debit {debit_sum} ≠ kredit {credit_sum}."));
        }
        let journal_id = uuid_v4();
        let memo = match &order {
            Some(o) => format!("HPP surat jalan {delivery_number} · {}", o.number),
            None => format!("HPP surat jalan {delivery_number}"),
        };
        ops.push(
            db.prepare(
                "INSERT INTO fin_journals (id, number, date, memo, source, source_id, created_by, created_at, updated_at)
                 VALUES (?1, ?2, ?3, ?4, 'pengiriman', ?5, ?6, ?7, ?7)",
            )
            .bind(&[
                jstr(&journal_id),
                jstr(delivery_number),
                jstr(delivery_date),
                jstr(&memo),
                jstr(delivery_id),
                jopt_i64(created_by),
                ji64(now),
            ])
            .map_err(|e| e.to_string())?,
        );
        for (idx, jl) in jlines.into_iter().enumerate() {
            let line_id = uuid_v4();
            ops.push(
                db.prepare(
                    "INSERT INTO fin_journal_lines (id, journal_id, date, account_id, debit, credit, memo, contact_id, sort)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
                )
                .bind(&[
                    jstr(&line_id),
                    jstr(&journal_id),
                    jstr(delivery_date),
                    jstr(&jl.account_id),
                    ji64(jl.debit),
                    ji64(jl.credit),
                    jstr(&jl.memo),
                    jopt_str(jl.contact_id.as_deref()),
                    ji64(idx as i64),
                ])
                .map_err(|e| e.to_string())?,
            );
        }
    }

    Ok(ops)
}

async fn refresh_order_status(db: &D1Database, order_id: &str, now: i64) -> Result<(), String> {
    let Some(order) = db
        .prepare("SELECT id, number, contact_id, status FROM ops_orders WHERE id = ?1 LIMIT 1")
        .bind(&[jstr(order_id)])
        .map_err(|e| e.to_string())?
        .first::<OrderRow>(None)
        .await
        .map_err(|e| e.to_string())?
    else {
        return Ok(());
    };
    if matches!(order.status.as_str(), "batal" | "selesai" | "draft") {
        return Ok(());
    }
    let lines: Vec<OrderLineQty> = db
        .prepare("SELECT id, qty FROM ops_order_lines WHERE order_id = ?1 ORDER BY sort ASC")
        .bind(&[jstr(order_id)])
        .map_err(|e| e.to_string())?
        .all()
        .await
        .map_err(|e| e.to_string())?
        .results()
        .map_err(|e| e.to_string())?;
    let ship: Vec<OrderShipAgg> = db
        .prepare(
            "SELECT dl.order_line_id AS id,
                    sum(CASE WHEN d.departed_at IS NOT NULL AND d.status NOT IN ('dijadwalkan','dimuat','batal') THEN dl.qty ELSE 0 END) AS shipped,
                    sum(CASE WHEN d.status = 'terkirim' THEN dl.qty ELSE 0 END) AS delivered
             FROM ops_delivery_lines dl
             JOIN ops_deliveries d ON d.id = dl.delivery_id
             WHERE d.order_id = ?1
             GROUP BY dl.order_line_id",
        )
        .bind(&[jstr(order_id)])
        .map_err(|e| e.to_string())?
        .all()
        .await
        .map_err(|e| e.to_string())?
        .results()
        .map_err(|e| e.to_string())?;
    let map: HashMap<String, (f64, f64)> = ship.into_iter().map(|s| (s.id, (s.shipped, s.delivered))).collect();

    let next_status = if lines.is_empty() {
        "dikonfirmasi"
    } else if lines.iter().all(|l| map.get(&l.id).map(|v| v.1).unwrap_or(0.0) + EPS >= l.qty) {
        "terkirim"
    } else if lines.iter().any(|l| map.get(&l.id).map(|v| v.0).unwrap_or(0.0) > EPS) {
        "dikirim_sebagian"
    } else {
        "dikonfirmasi"
    };

    if next_status != order.status {
        db.prepare("UPDATE ops_orders SET status = ?1, updated_at = ?2 WHERE id = ?3")
            .bind(&[jstr(next_status), ji64(now), jstr(order_id)])
            .map_err(|e| e.to_string())?
            .run()
            .await
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

pub async fn log_activity(
    db: &D1Database,
    me: &CurrentUser,
    action: &str,
    label: &str,
    summary: &str,
    ip: &str,
    ua: Option<&str>,
) {
    let roles = me.roles.join(",");
    let sum_clipped: String = summary.chars().take(300).collect();
    let dev_clipped = ua.map(|u| u.chars().take(200).collect::<String>());
    let now = now_unix_secs();
    if let Ok(stmt) = db
        .prepare(
            "INSERT INTO ops_activity_logs (at, user_id, user_name, role, action, label, summary, success, ip, device)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 1, ?8, ?9)",
        )
        .bind(&[
            ji64(now),
            ji64(me.id),
            jstr(&me.name),
            jstr(&roles),
            jstr(action),
            jstr(label),
            jstr(&sum_clipped),
            jstr(ip),
            jopt_str(dev_clipped.as_deref()),
        ])
    {
        let _ = stmt.run().await;
    }
}

pub async fn transition_driver_status(
    db: &D1Database,
    bucket: &Bucket,
    me: &CurrentUser,
    delivery_id: &str,
    to: &str,
    received_by_raw: &str,
    proof_file: Option<UploadedFile>,
    ip: &str,
    ua: Option<&str>,
) -> Result<TransitionResult, String> {
    if !can(&me.roles, "antar") {
        return Err("Akun Anda tidak punya izin sopir.".to_string());
    }
    let Some(ref my_driver_id) = me.driver_id else {
        return Err("Akun Anda belum terhubung ke data sopir.".to_string());
    };
    let Some(d) = db
        .prepare(
            "SELECT id, number, order_id, date, driver_id, status, loaded_at, departed_at, arrived_at, delivered_at,
                    delay_reason, received_by, proof_key
             FROM ops_deliveries WHERE id = ?1 LIMIT 1",
        )
        .bind(&[jstr(delivery_id)])
        .map_err(|e| e.to_string())?
        .first::<DeliveryRow>(None)
        .await
        .map_err(|e| e.to_string())?
    else {
        return Err("Surat jalan tidak ditemukan.".to_string());
    };

    if is_archive_id(&d.id) {
        return Err("Surat jalan ini arsip dari aplikasi lama dan bersifat baca-saja.".to_string());
    }
    if !is_valid_status(to) {
        return Err("Status tujuan tidak dikenal.".to_string());
    }
    if d.driver_id.as_deref() != Some(my_driver_id.as_str()) {
        return Err("Surat jalan ini bukan tugas Anda.".to_string());
    }

    let from = d.status.as_str();
    if to == from {
        return Ok(TransitionResult {
            id: d.id,
            to: to.to_string(),
            code: d.number,
            noop: true,
        });
    }
    if from == "batal" {
        return Err("Surat jalan ini sudah dibatalkan oleh kantor.".to_string());
    }

    let Some(i_to) = flow_index(to) else {
        return Err("Sopir hanya bisa menandai sudah dimuat, berangkat, tiba, dan terkirim. Hubungi admin pengiriman untuk perubahan lain.".to_string());
    };
    if i_to < 1 {
        return Err("Sopir hanya bisa menandai sudah dimuat, berangkat, tiba, dan terkirim. Hubungi admin pengiriman untuk perubahan lain.".to_string());
    }
    let base = driver_base(from, d.loaded_at, d.departed_at, d.arrived_at);
    let i_base = flow_index(base).unwrap_or(0);
    let resume = from == "tertunda" && i_to == i_base;
    if !resume {
        if i_to <= i_base {
            return Ok(TransitionResult {
                id: d.id,
                to: to.to_string(),
                code: d.number,
                noop: true,
            });
        }
        let skip = base == "dijadwalkan" && to == "berangkat";
        if i_to > i_base + 1 && !skip {
            let expected = if base == "dijadwalkan" { "berangkat" } else { FLOW_STEPS[i_base + 1] };
            return Err(format!("Ikuti urutan: tekan \"{}\" dulu.", driver_step_label(expected)));
        }
    }
    if !allowed_next(from).contains(&to) {
        return Err("Perubahan status ini tidak diizinkan.".to_string());
    }

    // Validasi penerima & foto untuk `terkirim`
    let mut uploaded_key: Option<String> = None;
    let mut uploaded_orig_name = String::new();
    if to == "terkirim" {
        if received_by_raw.trim().is_empty() {
            return Err("Isi nama penerima di lokasi.".to_string());
        }
        if let Some(file) = proof_file.filter(|f| !f.bytes.is_empty()) {
            if proof_row_count(db, &d.id).await? >= MAX_DELIVERY_PROOFS {
                return Err(format!("Foto bukti maksimal {MAX_DELIVERY_PROOFS} per surat jalan."));
            }
            uploaded_orig_name = file.filename.chars().take(200).collect();
            let key = save_delivery_image(bucket, &file.filename, &file.content_type, file.bytes).await?;
            uploaded_key = Some(key);
        }
        let existing_count = delivery_proof_keys(db, &d.id, Some(d.proof_key.as_deref())).await?.len();
        if existing_count + usize::from(uploaded_key.is_some()) < 1 {
            return Err("Ambil foto bukti terima dulu (surat jalan bertanda tangan atau barang di lokasi).".to_string());
        }
    }

    let res = transition_commit(
        db,
        me,
        &d,
        to,
        received_by_raw,
        uploaded_key.as_deref(),
        &uploaded_orig_name,
        ip,
        ua,
    )
    .await;

    if res.is_err() {
        if let Some(ref k) = uploaded_key {
            delete_image(bucket, k).await;
        }
    }
    res
}

async fn transition_commit(
    db: &D1Database,
    me: &CurrentUser,
    d: &DeliveryRow,
    to: &str,
    received_by_raw: &str,
    new_proof_key: Option<&str>,
    new_proof_name: &str,
    ip: &str,
    ua: Option<&str>,
) -> Result<TransitionResult, String> {
    let now = now_unix_secs();
    let from = d.status.as_str();
    let mut loaded_at = d.loaded_at;
    let mut departed_at = d.departed_at;
    let mut arrived_at = d.arrived_at;
    let mut delivered_at = d.delivered_at;
    let mut delay_reason = d.delay_reason.clone();
    let mut received_by = d.received_by.clone().unwrap_or_default();

    match to {
        "dimuat" => {
            loaded_at = loaded_at.or(Some(now));
            departed_at = None;
            arrived_at = None;
            delivered_at = None;
            delay_reason = None;
        }
        "berangkat" => {
            loaded_at = loaded_at.or(Some(now));
            departed_at = departed_at.or(Some(now));
            arrived_at = None;
            delivered_at = None;
            delay_reason = None;
        }
        "tiba" => {
            loaded_at = loaded_at.or(Some(now));
            departed_at = departed_at.or(Some(now));
            arrived_at = arrived_at.or(Some(now));
            delivered_at = None;
            delay_reason = None;
        }
        "terkirim" => {
            loaded_at = loaded_at.or(Some(now));
            departed_at = departed_at.or(Some(now));
            delivered_at = Some(now);
            delay_reason = None;
            received_by = received_by_raw.trim().chars().take(120).collect();
        }
        _ => {}
    }

    let was_posted = is_posted(from, d.departed_at);
    let will_post = is_posted(to, departed_at);
    let date = if !was_posted && will_post {
        wib_date_from_unix(now)
    } else {
        d.date.clone()
    };

    let lock_date = get_lock_date(db).await;
    if !lock_date.is_empty() && !was_posted && will_post && date <= lock_date {
        return Err(format!(
            "Surat jalan bertanggal {date} berada di periode yang sudah ditutup (s.d. {lock_date})."
        ));
    }

    let ctx: Option<ContextRow> = db
        .prepare(
            "SELECT c.name AS customer, dr.name AS driver
             FROM ops_orders o
             JOIN fin_contacts c ON c.id = o.contact_id
             LEFT JOIN ops_drivers dr ON dr.id = ?1
             WHERE o.id = ?2 LIMIT 1",
        )
        .bind(&[jopt_str(d.driver_id.as_deref()), jstr(&d.order_id)])
        .map_err(|e| e.to_string())?
        .first(None)
        .await
        .map_err(|e| e.to_string())?;

    let hist_note = match to {
        "dimuat" => "Barang sudah dimuat (dikonfirmasi sopir)".to_string(),
        "terkirim" => format!(
            "Diterima oleh {}",
            if received_by.is_empty() { "—" } else { received_by.as_str() }
        ),
        _ => String::new(),
    };
    let notif_title = format!("{} · {}", d.number, status_title(to));
    let mut msg_parts: Vec<String> = Vec::new();
    if let Some(ref c) = ctx {
        if !c.customer.is_empty() {
            msg_parts.push(c.customer.clone());
        }
        if let Some(ref drv) = c.driver {
            if !drv.is_empty() {
                msg_parts.push(format!("sopir {drv}"));
            }
        }
    }
    let notif_msg = msg_parts.join(" · ");
    let notif_kind = if to == "dimuat" { "dimuat" } else { "status_kirim" };
    let closes_po_notice = to != "dijadwalkan" && to != "tertunda";

    let mut batch: Vec<D1PreparedStatement> = Vec::new();
    batch.push(
        db.prepare(
            "UPDATE ops_deliveries
             SET status = ?1, date = ?2, loaded_at = ?3, departed_at = ?4, arrived_at = ?5,
                 delivered_at = ?6, delay_reason = ?7, received_by = ?8, updated_at = ?9
             WHERE id = ?10",
        )
        .bind(&[
            jstr(to),
            jstr(&date),
            jopt_i64(loaded_at),
            jopt_i64(departed_at),
            jopt_i64(arrived_at),
            jopt_i64(delivered_at),
            jopt_str(delay_reason.as_deref()),
            jstr(&received_by),
            ji64(now),
            jstr(&d.id),
        ])
        .map_err(|e| e.to_string())?,
    );

    batch.extend(unpost_delivery_ops(db, &d.id)?);
    batch.extend(post_delivery_ops(db, &d.id, &d.number, &date, &d.order_id, Some(me.id), now).await?);

    let hist_id = uuid_v4();
    batch.push(
        db.prepare(
            "INSERT INTO ops_delivery_history (id, delivery_id, from_status, to_status, changed_by, changed_by_driver, note, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
        )
        .bind(&[
            jstr(&hist_id),
            jstr(&d.id),
            jstr(from),
            jstr(to),
            ji64(me.id),
            jopt_str(me.driver_id.as_deref()),
            jstr(&hist_note),
            ji64(now),
        ])
        .map_err(|e| e.to_string())?,
    );

    let notif_id = uuid_v4();
    batch.push(
        db.prepare(
            "INSERT INTO ops_notifications (id, kind, ref_id, title, message, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        )
        .bind(&[
            jstr(&notif_id),
            jstr(notif_kind),
            jstr(&d.id),
            jstr(&notif_title),
            jstr(&notif_msg),
            ji64(now),
        ])
        .map_err(|e| e.to_string())?,
    );

    if closes_po_notice {
        batch.push(
            db.prepare(
                "UPDATE ops_notifications SET read_at = ?1
                 WHERE kind = 'po_baru' AND ref_id = ?2 AND read_at IS NULL",
            )
            .bind(&[ji64(now), jstr(&d.order_id)])
            .map_err(|e| e.to_string())?,
        );
    }

    if let Some(key) = new_proof_key {
        let proof_id = uuid_v4();
        batch.push(
            db.prepare(
                "INSERT INTO ops_delivery_proofs (id, delivery_id, kind, file_key, original_name, created_by, created_by_driver, created_at)
                 VALUES (?1, ?2, 'photo', ?3, ?4, ?5, ?6, ?7)",
            )
            .bind(&[
                jstr(&proof_id),
                jstr(&d.id),
                jstr(key),
                jstr(new_proof_name),
                ji64(me.id),
                jopt_str(me.driver_id.as_deref()),
                ji64(now),
            ])
            .map_err(|e| e.to_string())?,
        );
    }

    db.batch(batch).await.map_err(|e| e.to_string())?;
    refresh_order_status(db, &d.order_id, now).await?;
    log_activity(
        db,
        me,
        "pengiriman.status",
        "Mengubah status surat jalan",
        &format!("{}: {} → {}", d.number, status_label(from), status_label(to)),
        ip,
        ua,
    )
    .await;

    Ok(TransitionResult {
        id: d.id.clone(),
        to: to.to_string(),
        code: d.number.clone(),
        noop: false,
    })
}

pub async fn upload_driver_proof(
    db: &D1Database,
    bucket: &Bucket,
    me: &CurrentUser,
    delivery_id: &str,
    file: UploadedFile,
    ip: &str,
    ua: Option<&str>,
) -> Result<String, String> {
    if !can(&me.roles, "antar") {
        return Err("Akun Anda tidak punya izin sopir.".to_string());
    }
    let Some(ref my_driver_id) = me.driver_id else {
        return Err("Akun Anda belum terhubung ke data sopir.".to_string());
    };
    let Some(d) = db
        .prepare(
            "SELECT id, number, order_id, date, driver_id, status, loaded_at, departed_at, arrived_at, delivered_at,
                    delay_reason, received_by, proof_key
             FROM ops_deliveries WHERE id = ?1 LIMIT 1",
        )
        .bind(&[jstr(delivery_id)])
        .map_err(|e| e.to_string())?
        .first::<DeliveryRow>(None)
        .await
        .map_err(|e| e.to_string())?
    else {
        return Err("Surat jalan tidak ditemukan.".to_string());
    };
    if is_archive_id(&d.id) {
        return Err("Surat jalan ini arsip dari aplikasi lama dan bersifat baca-saja.".to_string());
    }
    if d.driver_id.as_deref() != Some(my_driver_id.as_str()) {
        return Err("Surat jalan ini bukan tugas Anda.".to_string());
    }
    if d.status == "batal" {
        return Err("Surat jalan sudah dibatalkan.".to_string());
    }
    if proof_row_count(db, &d.id).await? >= MAX_DELIVERY_PROOFS {
        return Err(format!("Foto bukti maksimal {MAX_DELIVERY_PROOFS} per surat jalan."));
    }

    let orig_name: String = file.filename.chars().take(200).collect();
    let key = save_delivery_image(bucket, &file.filename, &file.content_type, file.bytes).await?;
    let now = now_unix_secs();
    let proof_id = uuid_v4();
    let res = db
        .prepare(
            "INSERT INTO ops_delivery_proofs (id, delivery_id, kind, file_key, original_name, created_by, created_by_driver, created_at)
             VALUES (?1, ?2, 'photo', ?3, ?4, ?5, ?6, ?7)",
        )
        .bind(&[
            jstr(&proof_id),
            jstr(&d.id),
            jstr(&key),
            jstr(&orig_name),
            ji64(me.id),
            jstr(my_driver_id),
            ji64(now),
        ])
        .map_err(|e| e.to_string())?
        .run()
        .await;

    if let Err(e) = res {
        delete_image(bucket, &key).await;
        return Err(e.to_string());
    }
    log_activity(db, me, "pengiriman.foto", "Mengunggah foto bukti pengiriman", &d.number, ip, ua).await;
    Ok("Foto bukti tersimpan.".to_string())
}
