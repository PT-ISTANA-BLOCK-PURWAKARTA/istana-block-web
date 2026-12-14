//! Validasi & parser titik GPS (HP sopir + perangkat Traccar/OsmAnd/JSON),
//! SHA-256 kunci/token, Haversine, dan ekstraksi koordinat peta.
//! Paritas 1:1 dengan `src/lib/erp/tracking.ts` dan `src/app/api/lacak/gps/[[...kunci]]/route.ts`.

use std::sync::OnceLock;
use percent_encoding::percent_decode_str;
use regex::Regex;
use serde_json::Value;
use sha2::{Digest, Sha256};
use subtle::ConstantTimeEq;

use crate::domain::format::days_from_civil;

#[derive(Debug, Clone)]
pub struct Fix {
    pub lat: f64,
    pub lng: f64,
    pub at: i64,
    pub speed: Option<f64>,
    pub heading: Option<f64>,
    pub accuracy: Option<f64>,
}

#[derive(Debug, Clone)]
pub struct ParsedGps {
    pub device: String,
    pub lat: Option<f64>,
    pub lng: Option<f64>,
    pub at: Option<f64>,
    pub speed: Option<f64>,
    pub heading: Option<f64>,
    pub accuracy: Option<f64>,
}

pub fn normalize_fix_at(raw_at: Option<f64>, now_secs: i64) -> f64 {
    match raw_at {
        Some(v) if v.is_finite() => {
            if v > 1e11 {
                (v / 1000.0).floor()
            } else {
                v.floor()
            }
        }
        _ => now_secs as f64,
    }
}

pub fn valid_fix(lat: f64, lng: f64, at: f64) -> bool {
    if !lat.is_finite() || !lng.is_finite() || !at.is_finite() {
        return false;
    }
    if lat.abs() > 90.0 || lng.abs() > 180.0 || (lat.abs() < 1e-6 && lng.abs() < 1e-6) {
        return false;
    }
    true
}

pub fn round6(v: f64) -> f64 {
    (v * 1_000_000.0).round() / 1_000_000.0
}

pub fn clean_speed(speed_kmh: Option<f64>) -> Option<f64> {
    speed_kmh
        .filter(|v| v.is_finite())
        .map(|v| (v * 10.0).round() / 10.0)
        .map(|v| v.max(0.0))
}

pub fn clean_round(v: Option<f64>) -> Option<f64> {
    v.filter(|x| x.is_finite()).map(|x| x.round())
}

pub fn sha256_hex(input: &str) -> String {
    let mut h = Sha256::new();
    h.update(input.as_bytes());
    let out = h.finalize();
    let mut s = String::with_capacity(64);
    for b in out {
        use std::fmt::Write;
        let _ = write!(&mut s, "{b:02x}");
    }
    s
}

pub fn constant_time_eq_str(a: &str, b: &str) -> bool {
    a.len() == b.len() && bool::from(a.as_bytes().ct_eq(b.as_bytes()))
}

/// Token tautan lacak `/kiriman/:token`: 48 huruf heksadesimal huruf kecil.
pub fn is_valid_tracking_token(token: &str) -> bool {
    token.len() == 48 && token.bytes().all(|b| matches!(b, b'0'..=b'9' | b'a'..=b'f'))
}

/// Validasi path `/media/*`: hanya `produk/`, `artikel/`, atau `halaman/`, tanpa `..`.
pub fn is_valid_media_key(path: &str) -> bool {
    if path.contains("..") {
        return false;
    }
    static RE: OnceLock<Regex> = OnceLock::new();
    let re = RE.get_or_init(|| Regex::new(r"^(produk|artikel|halaman)/[\w\-./]+$").unwrap());
    re.is_match(path)
}

/// Ekstrak koordinat dari tautan Google Maps (`@lat,lng`, `?q=lat,lng`, `!3dlat!4dlng`).
pub fn coords_from_maps_url(url: &str) -> Option<(f64, f64)> {
    if url.trim().is_empty() {
        return None;
    }
    static RE_AT: OnceLock<Regex> = OnceLock::new();
    static RE_Q: OnceLock<Regex> = OnceLock::new();
    static RE_3D: OnceLock<Regex> = OnceLock::new();

    let re_at = RE_AT.get_or_init(|| Regex::new(r"@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)").unwrap());
    let re_q = RE_Q.get_or_init(|| {
        Regex::new(r"(?i)[?&](?:q|ll|query|destination)=(-?\d{1,2}\.\d+)(?:,|%2C)\s*(-?\d{1,3}\.\d+)").unwrap()
    });
    let re_3d = RE_3D.get_or_init(|| Regex::new(r"!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)").unwrap());

    let caps = re_at
        .captures(url)
        .or_else(|| re_q.captures(url))
        .or_else(|| re_3d.captures(url))?;
    let lat: f64 = caps.get(1)?.as_str().parse().ok()?;
    let lng: f64 = caps.get(2)?.as_str().parse().ok()?;
    if lat.is_finite() && lng.is_finite() && lat.abs() <= 90.0 && lng.abs() <= 180.0 {
        Some((lat, lng))
    } else {
        None
    }
}

pub fn haversine_km(a: (f64, f64), b: (f64, f64)) -> f64 {
    const R: f64 = 6371.0;
    let d_lat = (b.0 - a.0).to_radians();
    let d_lng = (b.1 - a.1).to_radians();
    let h = (d_lat / 2.0).sin().powi(2)
        + a.0.to_radians().cos() * b.0.to_radians().cos() * (d_lng / 2.0).sin().powi(2);
    2.0 * R * h.sqrt().min(1.0).asin()
}

/// Parsing ISO-8601 (`2026-12-14T15:30:00Z` / `+07:00`) atau angka unix s/ms ke unix detik.
pub fn parse_timestamp_to_unix(raw: Option<&str>, now_secs: i64) -> Option<f64> {
    let Some(s) = raw.map(str::trim).filter(|s| !s.is_empty()) else {
        return Some(now_secs as f64);
    };
    if let Ok(n) = s.parse::<f64>() {
        if n.is_finite() {
            return Some(if n > 1e12 { (n / 1000.0).floor() } else { n.floor() });
        }
    }
    parse_iso8601_unix(s).map(|t| t as f64)
}

fn parse_iso8601_unix(s: &str) -> Option<i64> {
    static RE: OnceLock<Regex> = OnceLock::new();
    let re = RE.get_or_init(|| {
        Regex::new(r"^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:(Z)|([+-])(\d{2}):?(\d{2}))?$")
            .unwrap()
    });
    let c = re.captures(s)?;
    let y: i64 = c.get(1)?.as_str().parse().ok()?;
    let mo: u32 = c.get(2)?.as_str().parse().ok()?;
    let d: u32 = c.get(3)?.as_str().parse().ok()?;
    let h: i64 = c.get(4)?.as_str().parse().ok()?;
    let mi: i64 = c.get(5)?.as_str().parse().ok()?;
    let se: i64 = c.get(6)?.as_str().parse().ok()?;
    if !(1..=12).contains(&mo) || !(1..=31).contains(&d) || h > 23 || mi > 59 || se > 60 {
        return None;
    }
    let mut ts = days_from_civil(y, mo, d) * 86_400 + h * 3600 + mi * 60 + se;
    if let Some(sign) = c.get(8) {
        let oh: i64 = c.get(9)?.as_str().parse().ok()?;
        let om: i64 = c.get(10)?.as_str().parse().ok()?;
        let off = oh * 3600 + om * 60;
        if sign.as_str() == "+" {
            ts -= off;
        } else {
            ts += off;
        }
    }
    Some(ts)
}

fn parse_num_str(v: Option<&str>) -> Option<f64> {
    v.map(str::trim)
        .filter(|s| !s.is_empty())
        .and_then(|s| s.parse::<f64>().ok())
        .filter(|n| n.is_finite())
}

fn parse_json_num(v: Option<&Value>) -> Option<f64> {
    match v? {
        Value::Number(n) => n.as_f64().filter(|x| x.is_finite()),
        Value::String(s) => parse_num_str(Some(s)),
        _ => None,
    }
}

fn parse_json_str(v: Option<&Value>) -> Option<String> {
    match v? {
        Value::String(s) if !s.trim().is_empty() => Some(s.trim().to_string()),
        Value::Number(n) => Some(n.to_string()),
        _ => None,
    }
}

/// Format 1: OsmAnd/Traccar query string / form-urlencoded (`id`, `lat`, `lon`, `speed` knot × 1.852).
pub fn parse_osmand_params(qs: &str, now_secs: i64) -> Option<ParsedGps> {
    let mut device: Option<String> = None;
    let mut lat: Option<f64> = None;
    let mut lng: Option<f64> = None;
    let mut ts_raw: Option<String> = None;
    let mut speed_knots: Option<f64> = None;
    let mut speed_kmh: Option<f64> = None;
    let mut heading: Option<f64> = None;
    let mut accuracy: Option<f64> = None;

    for pair in qs.split('&').filter(|s| !s.is_empty()) {
        let mut it = pair.splitn(2, '=');
        let k = percent_decode_str(&it.next().unwrap_or("").replace('+', " "))
            .decode_utf8_lossy()
            .into_owned();
        let v = percent_decode_str(&it.next().unwrap_or("").replace('+', " "))
            .decode_utf8_lossy()
            .into_owned();
        match k.as_str() {
            "id" | "deviceid" | "device_id" | "imei" if device.is_none() && !v.trim().is_empty() => {
                device = Some(v.trim().to_string());
            }
            "lat" if lat.is_none() => lat = parse_num_str(Some(&v)),
            "lon" | "lng" if lng.is_none() => lng = parse_num_str(Some(&v)),
            "timestamp" | "time" if ts_raw.is_none() && !v.trim().is_empty() => ts_raw = Some(v),
            "speed" if speed_knots.is_none() => speed_knots = parse_num_str(Some(&v)),
            "speed_kmh" if speed_kmh.is_none() => speed_kmh = parse_num_str(Some(&v)),
            "bearing" | "heading" | "course" if heading.is_none() => heading = parse_num_str(Some(&v)),
            "accuracy" | "hdop" if accuracy.is_none() => accuracy = parse_num_str(Some(&v)),
            _ => {}
        }
    }

    let device = device?;
    let speed = match speed_knots {
        Some(k) => Some(k * 1.852),
        None => speed_kmh,
    };
    Some(ParsedGps {
        device,
        lat,
        lng,
        at: parse_timestamp_to_unix(ts_raw.as_deref(), now_secs),
        speed,
        heading,
        accuracy,
    })
}

fn parse_gps_json_obj(o: &serde_json::Map<String, Value>, now_secs: i64) -> Option<ParsedGps> {
    // Format 2: Traccar Client JSON { device_id, location: { timestamp, coords: { ... } } }
    if let Some(Value::Object(loc)) = o.get("location") {
        let device = parse_json_str(o.get("device_id").or_else(|| o.get("id")))?;
        let coords = loc.get("coords").and_then(|v| v.as_object());
        let ms = coords.and_then(|c| parse_json_num(c.get("speed")));
        let ts_s = parse_json_str(loc.get("timestamp"));
        return Some(ParsedGps {
            device,
            lat: coords.and_then(|c| parse_json_num(c.get("latitude"))),
            lng: coords.and_then(|c| parse_json_num(c.get("longitude"))),
            at: parse_timestamp_to_unix(ts_s.as_deref(), now_secs),
            speed: ms.filter(|&v| v >= 0.0).map(|v| v * 3.6),
            heading: coords.and_then(|c| parse_json_num(c.get("heading"))),
            accuracy: coords.and_then(|c| parse_json_num(c.get("accuracy"))),
        });
    }

    // Format 3: JSON umum
    let device = parse_json_str(
        o.get("id")
            .or_else(|| o.get("device_id"))
            .or_else(|| o.get("deviceId"))
            .or_else(|| o.get("imei")),
    )?;
    let ts_s = parse_json_str(
        o.get("time")
            .or_else(|| o.get("timestamp"))
            .or_else(|| o.get("fixTime")),
    );
    Some(ParsedGps {
        device,
        lat: parse_json_num(o.get("lat").or_else(|| o.get("latitude"))),
        lng: parse_json_num(o.get("lng").or_else(|| o.get("lon")).or_else(|| o.get("longitude"))),
        at: parse_timestamp_to_unix(ts_s.as_deref(), now_secs),
        speed: parse_json_num(o.get("speed_kmh").or_else(|| o.get("speed"))),
        heading: parse_json_num(
            o.get("heading")
                .or_else(|| o.get("course"))
                .or_else(|| o.get("bearing")),
        ),
        accuracy: parse_json_num(o.get("accuracy")),
    })
}

pub fn parse_gps_json(text: &str, now_secs: i64) -> Vec<ParsedGps> {
    let Ok(val) = serde_json::from_str::<Value>(text) else {
        return Vec::new();
    };
    let mut out = Vec::new();
    match val {
        Value::Array(arr) => {
            for item in arr {
                if let Value::Object(map) = item {
                    if let Some(p) = parse_gps_json_obj(&map, now_secs) {
                        out.push(p);
                    }
                }
            }
        }
        Value::Object(map) => {
            if let Some(p) = parse_gps_json_obj(&map, now_secs) {
                out.push(p);
            }
        }
        _ => {}
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_valid_fix() {
        assert!(valid_fix(-6.5569, 107.4433, 1_797_000_000.0));
        assert!(!valid_fix(0.0, 0.0, 1_797_000_000.0));
        assert!(!valid_fix(91.0, 107.0, 1_797_000_000.0));
        assert!(!valid_fix(-6.5, f64::NAN, 1_797_000_000.0));
        assert_eq!(normalize_fix_at(Some(1_797_000_000_500.0), 100), 1_797_000_000.0);
        assert_eq!(normalize_fix_at(Some(1_797_000_000.0), 100), 1_797_000_000.0);
        assert_eq!(normalize_fix_at(None, 1_797_000_123), 1_797_000_123.0);
    }

    #[test]
    fn test_coords_haversine_and_validators() {
        assert_eq!(
            coords_from_maps_url("https://www.google.com/maps/@-6.5569,107.4433,15z"),
            Some((-6.5569, 107.4433))
        );
        assert_eq!(
            coords_from_maps_url("https://maps.google.com/?q=-6.5831,107.4663"),
            Some((-6.5831, 107.4663))
        );
        assert_eq!(
            coords_from_maps_url("https://www.google.com/maps/place/X/data=!3d-6.55!4d107.44"),
            Some((-6.55, 107.44))
        );
        let d = haversine_km((-6.5569, 107.4433), (-6.5831, 107.4663));
        assert!(d > 3.5 && d < 4.2, "dist={d}");
        assert!(is_valid_tracking_token(&"a".repeat(48)));
        assert!(!is_valid_tracking_token(&"A".repeat(48)));
        assert!(!is_valid_tracking_token("short"));
        assert!(is_valid_media_key("produk/abc-123.webp"));
        assert!(!is_valid_media_key("pengiriman/secret.png"));
        assert!(!is_valid_media_key("produk/../etc/passwd"));
    }

    #[test]
    fn test_gps_parsers() {
        let now = 1_797_000_000;
        let p = parse_osmand_params("id=TRUK01&lat=-6.55&lon=107.44&speed=10&bearing=90&timestamp=1797000000000", now).unwrap();
        assert_eq!(p.device, "TRUK01");
        assert!((p.speed.unwrap() - 18.52).abs() < 0.01);
        assert_eq!(p.at, Some(1_797_000_000.0));

        let j1 = parse_gps_json(
            r#"{"device_id":"TRUK02","location":{"timestamp":"2026-12-14T15:00:00Z","coords":{"latitude":-6.56,"longitude":107.45,"speed":10,"heading":180,"accuracy":12}}}"#,
            now,
        );
        assert_eq!(j1.len(), 1);
        assert_eq!(j1[0].device, "TRUK02");
        assert!((j1[0].speed.unwrap() - 36.0).abs() < 0.01);

        let j2 = parse_gps_json(
            r#"[{"imei":"86001","lat":-6.57,"lng":107.46,"speed_kmh":45.5}]"#,
            now,
        );
        assert_eq!(j2.len(), 1);
        assert_eq!(j2[0].device, "86001");
        assert_eq!(j2[0].speed, Some(45.5));
    }
}
