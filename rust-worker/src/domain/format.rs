//! Tanggal WIB (UTC+7), format jumlah Indonesia, ekstraksi telepon, tautan navigasi, dan slug.
//! Paritas dengan `src/lib/erp/util.ts`, `src/lib/erp/driver.ts`, dan `src/lib/format.ts`.

use std::sync::OnceLock;
use percent_encoding::{utf8_percent_encode, NON_ALPHANUMERIC};
use regex::Regex;

const WIB_OFFSET_SECS: i64 = 7 * 3600;
const BULAN: [&str; 12] = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const BULAN_PANJANG: [&str; 12] = [
    "Januari", "Februari", "Maret", "April", "Mei", "Juni",
    "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

/// Konversi jumlah hari sejak 1970-01-01 ke (tahun, bulan 1..=12, hari 1..=31) — algoritma Howard Hinnant.
pub fn civil_from_days(z: i64) -> (i64, u32, u32) {
    let z = z + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146_096) / 365;
    let y = (yoe as i64) + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = if m <= 2 { y + 1 } else { y };
    (y, m as u32, d as u32)
}

/// Konversi (tahun, bulan 1..=12, hari 1..=31) ke hari sejak 1970-01-01.
pub fn days_from_civil(y: i64, m: u32, d: u32) -> i64 {
    let y = if m <= 2 { y - 1 } else { y };
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = (y - era * 400) as u64;
    let m = m as u64;
    let d = d as u64;
    let doy = (153 * (if m > 2 { m - 3 } else { m + 9 }) + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + (doe as i64) - 719_468
}

/// Tanggal bisnis WIB `"YYYY-MM-DD"` dari unix epoch detik.
pub fn wib_date_from_unix(unix_secs: i64) -> String {
    let local = unix_secs + WIB_OFFSET_SECS;
    let days = local.div_euclid(86_400);
    let (y, m, d) = civil_from_days(days);
    format!("{y:04}-{m:02}-{d:02}")
}

/// Jam WIB `"HH.MM"` (gaya id-ID) dari unix epoch detik.
pub fn wib_time_from_unix(unix_secs: i64) -> String {
    let local = unix_secs + WIB_OFFSET_SECS;
    let sod = local.rem_euclid(86_400);
    let h = sod / 3600;
    let m = (sod % 3600) / 60;
    format!("{h:02}.{m:02}")
}

pub fn utc_year_from_unix(unix_secs: i64) -> i64 {
    let days = unix_secs.div_euclid(86_400);
    civil_from_days(days).0
}

pub fn parse_ymd(s: &str) -> Option<(i64, u32, u32)> {
    let mut parts = s.trim().split('-');
    let y: i64 = parts.next()?.parse().ok()?;
    let m: u32 = parts.next()?.parse().ok()?;
    let d: u32 = parts.next()?.parse().ok()?;
    if parts.next().is_some() || !(1..=12).contains(&m) || !(1..=31).contains(&d) {
        return None;
    }
    Some((y, m, d))
}

pub fn add_days(ymd: &str, delta: i64) -> String {
    if let Some((y, m, d)) = parse_ymd(ymd) {
        let (ny, nm, nd) = civil_from_days(days_from_civil(y, m, d) + delta);
        format!("{ny:04}-{nm:02}-{nd:02}")
    } else {
        ymd.to_string()
    }
}

/// `"2026-10-17"` (atau epoch ms string) → `"17 Okt 2026"`.
pub fn tgl(raw: &str) -> String {
    let s = raw.trim();
    if s.is_empty() {
        return String::new();
    }
    let iso = if s.len() >= 10 && s.chars().all(|c| c.is_ascii_digit()) {
        let ms: i64 = s.parse().unwrap_or(0);
        wib_date_from_unix(ms / 1000)
    } else {
        s.to_string()
    };
    if let Some((y, m, d)) = parse_ymd(&iso) {
        if let Some(mon) = BULAN.get((m - 1) as usize) {
            return format!("{d} {mon} {y}");
        }
    }
    iso
}

/// Format angka qty gaya Indonesia (`1250.5` → `"1.250,5"`).
pub fn format_qty(n: f64) -> String {
    if !n.is_finite() {
        return String::new();
    }
    let r = (n * 1000.0).round() / 1000.0;
    let neg = r < 0.0;
    let abs = r.abs();
    let s = format!("{abs}");
    let mut parts = s.splitn(2, '.');
    let int_part = parts.next().unwrap_or("0");
    let dec_part = parts.next().map(|d| d.trim_end_matches('0')).filter(|d| !d.is_empty());

    let mut grouped = String::with_capacity(int_part.len() + int_part.len() / 3);
    for (i, ch) in int_part.chars().rev().enumerate() {
        if i > 0 && i % 3 == 0 {
            grouped.push('.');
        }
        grouped.push(ch);
    }
    let grouped: String = grouped.chars().rev().collect();
    match dec_part {
        Some(d) => format!("{}{grouped},{d}", if neg { "−" } else { "" }),
        None => format!("{}{grouped}", if neg { "−" } else { "" }),
    }
}

/// Nomor telepon pertama di teks bebas (mis. `"Pak Udin 0811 0000 2201"`).
pub fn phone_in(text: &str) -> Option<String> {
    static RE: OnceLock<Regex> = OnceLock::new();
    let re = RE.get_or_init(|| Regex::new(r"(\+?62|0)8[\d\s.-]{7,15}\d").unwrap());
    let m = re.find(text)?;
    let digits: String = m.as_str().chars().filter(|c| c.is_ascii_digit() || *c == '+').collect();
    if digits.is_empty() { None } else { Some(digits) }
}

/// Tautan navigasi Google Maps: pakai `maps_url` bila valid, atau cari alamat/proyek.
pub fn nav_url(maps_url: &str, address: &str, project: &str) -> Option<String> {
    if maps_url.starts_with("http://") || maps_url.starts_with("https://") {
        return Some(maps_url.to_string());
    }
    let q = [address.trim(), project.trim()]
        .into_iter()
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join(", ");
    if q.is_empty() {
        None
    } else {
        let encoded = utf8_percent_encode(&q, NON_ALPHANUMERIC).to_string();
        Some(format!("https://www.google.com/maps/search/?api=1&query={encoded}"))
    }
}

pub fn slugify(s: &str) -> String {
    let mut out = String::new();
    let mut prev_dash = false;
    for ch in s.chars() {
        let lower = ch.to_ascii_lowercase();
        if lower.is_ascii_alphanumeric() {
            out.push(lower);
            prev_dash = false;
        } else if !out.is_empty() && !prev_dash {
            out.push('-');
            prev_dash = true;
        }
    }
    while out.ends_with('-') {
        out.pop();
    }
    out
}

pub fn is_archive_id(id: &str) -> bool {
    id.starts_with("iops-")
}

/// Nomor WhatsApp format internasional (`08xx` → `628xx`), paritas `toWhatsAppNumber`.
pub fn to_wa_number(phone: &str) -> String {
    let digits: String = phone.chars().filter(|c| c.is_ascii_digit()).collect();
    if let Some(rest) = digits.strip_prefix('0') {
        format!("62{rest}")
    } else {
        digits
    }
}

/// Format tanggal+jam singkat WIB (`"14 Des, 21.30"`), paritas `wib()` di `/kiriman/[token]/page.tsx`.
pub fn wib_short_datetime(unix_secs: i64) -> String {
    let local = unix_secs + WIB_OFFSET_SECS;
    let days = local.div_euclid(86_400);
    let sod = local.rem_euclid(86_400);
    let (_, m, d) = civil_from_days(days);
    let h = sod / 3600;
    let min = (sod % 3600) / 60;
    let mon = BULAN.get((m - 1) as usize).copied().unwrap_or("");
    format!("{d} {mon}, {h:02}.{min:02}")
}

/// Waktu relatif gaya Indonesia (`baru saja`, `5 menit lalu`, `2 jam lalu`, `3 hari lalu`).
pub fn ago_id(unix_secs: i64, now_secs: i64) -> String {
    let s = (now_secs - unix_secs).max(0);
    if s < 90 {
        "baru saja".to_string()
    } else if s < 3600 {
        format!("{} menit lalu", ((s as f64) / 60.0).round() as i64)
    } else if s < 86_400 {
        format!("{} jam lalu", ((s as f64) / 3600.0).round() as i64)
    } else {
        format!("{} hari lalu", ((s as f64) / 86_400.0).round() as i64)
    }
}

/// Awal hari WIB (`YYYY-MM-DD 00:00:00+07:00`) sebagai Unix detik.
pub fn wib_day_start_unix(ymd: &str) -> Option<i64> {
    let (y, m, d) = parse_ymd(ymd)?;
    Some(days_from_civil(y, m, d) * 86_400 - WIB_OFFSET_SECS)
}

pub fn is_valid_date_ymd(s: &str) -> bool {
    let b = s.as_bytes();
    b.len() == 10
        && b[4] == b'-'
        && b[7] == b'-'
        && parse_ymd(s).is_some()
}

/// Format tanggal panjang UTC (`14 Desember 2026`), paritas `tanggal()` di `src/lib/format.ts`.
pub fn tanggal_panjang(unix_secs: i64) -> String {
    let days = unix_secs.div_euclid(86_400);
    let (y, m, d) = civil_from_days(days);
    let mon = BULAN_PANJANG.get((m - 1) as usize).copied().unwrap_or("");
    format!("{d} {mon} {y}")
}

/// URL gambar tanda tangan privat (`/internal/ttd/...`), paritas `signatureUrl()`.
pub fn signature_url(key: Option<&str>) -> Option<String> {
    let k = key?.trim();
    if k.is_empty() {
        return None;
    }
    if k.starts_with('/') || k.starts_with("http") {
        Some(k.to_string())
    } else {
        Some(format!("/internal/ttd/{k}"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_dates_and_wib() {
        // 2026-12-14 00:30:00 WIB = 2026-12-13 17:30:00 UTC
        let unix = days_from_civil(2026, 12, 13) * 86_400 + 17 * 3600 + 30 * 60;
        assert_eq!(wib_date_from_unix(unix), "2026-12-14");
        assert_eq!(wib_time_from_unix(unix), "00.30");
        assert_eq!(wib_short_datetime(unix), "14 Des, 00.30");
        assert_eq!(add_days("2026-12-31", 1), "2027-01-01");
        assert_eq!(add_days("2024-02-28", 1), "2024-02-29");
        assert_eq!(tgl("2026-12-14"), "14 Des 2026");
        assert_eq!(to_wa_number("0813 8888 5141"), "6281388885141");
        assert_eq!(ago_id(1000, 1050), "baru saja");
        assert_eq!(ago_id(1000, 1300), "5 menit lalu");
        assert_eq!(ago_id(1000, 8200), "2 jam lalu");
        assert!(is_valid_date_ymd("2026-12-14"));
        assert!(!is_valid_date_ymd("2026-13-01"));
    }

    #[test]
    fn test_format_qty() {
        assert_eq!(format_qty(1250.0), "1.250");
        assert_eq!(format_qty(12.5), "12,5");
        assert_eq!(format_qty(0.125), "0,125");
    }

    #[test]
    fn test_phone_in_and_nav_url() {
        assert_eq!(phone_in("Pak Udin (mandor) 0811 0000 2201").as_deref(), Some("081100002201"));
        assert_eq!(
            nav_url("https://maps.app.goo.gl/xyz", "Jl. A", "Proyek").as_deref(),
            Some("https://maps.app.goo.gl/xyz")
        );
        assert!(nav_url("", "Purwakarta", "Tol").unwrap().starts_with("https://www.google.com/maps/search/?api=1&query="));
    }

    #[test]
    fn test_slugify() {
        assert_eq!(slugify("Foto Bukti #1 (OK)!"), "foto-bukti-1-ok");
    }
}
