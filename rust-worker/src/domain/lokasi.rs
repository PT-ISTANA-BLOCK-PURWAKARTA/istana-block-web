//! Parser koordinat Google Maps & pemeriksa host anti-SSRF untuk `POST /api/lokasi/expand`.
//! Paritas 1:1 dengan `src/lib/paving/lokasi.ts`.

use std::sync::OnceLock;
use percent_encoding::percent_decode_str;
use regex::Regex;
use worker::Url;

pub const MAKS_REDIRECT: usize = 5;

const HOST_GOOGLE_DIIZINKAN: &[&str] = &[
    "maps.app.goo.gl",
    "goo.gl",
    "maps.google.com",
    "www.google.com",
    "google.com",
];

fn round6(n: f64) -> f64 {
    (n * 1_000_000.0).round() / 1_000_000.0
}

pub fn valid_lat_lng(lat: f64, lng: f64) -> Option<(f64, f64)> {
    if lat.is_finite() && lng.is_finite() && lat.abs() <= 90.0 && lng.abs() <= 180.0 {
        Some((round6(lat), round6(lng)))
    } else {
        None
    }
}

pub fn host_diizinkan(host: &str) -> bool {
    let h = host.to_ascii_lowercase();
    if HOST_GOOGLE_DIIZINKAN.contains(&h.as_str()) {
        return true;
    }
    static RE: OnceLock<Regex> = OnceLock::new();
    let re = RE.get_or_init(|| {
        Regex::new(r"^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*google\.co\.id$").unwrap()
    });
    re.is_match(&h)
}

/// Hanya https, tanpa kredensial, port bawaan (443), dan host dalam daftar putih.
pub fn periksa_url_google(raw: &str) -> Result<Url, &'static str> {
    let u = Url::parse(raw).map_err(|_| "URL tidak valid.")?;
    if u.scheme() != "https" {
        return Err("Hanya https yang diizinkan.");
    }
    if !u.username().is_empty() || u.password().is_some() {
        return Err("URL tidak boleh memuat kredensial.");
    }
    if let Some(port) = u.port() {
        if port != 443 {
            return Err("Port tidak diizinkan.");
        }
    }
    let host = u.host_str().unwrap_or("");
    if !host_diizinkan(host) {
        return Err("Host tidak diizinkan.");
    }
    Ok(u)
}

pub fn adalah_link_pendek(raw: &str) -> bool {
    let t = raw.trim();
    if t.is_empty() || t.chars().any(char::is_whitespace) {
        return false;
    }
    let full = if t.contains("://") {
        t.to_string()
    } else {
        format!("https://{t}")
    };
    let Ok(u) = Url::parse(&full) else {
        return false;
    };
    let h = u.host_str().unwrap_or("").to_ascii_lowercase();
    if h == "maps.app.goo.gl" {
        return true;
    }
    if h == "goo.gl" {
        let p = u.path().to_ascii_lowercase();
        return p == "/maps" || p.starts_with("/maps/");
    }
    false
}

pub fn tujuan_redirect(dari: &Url, location: &str) -> Option<Url> {
    if location.trim().is_empty() {
        return None;
    }
    dari.join(location.trim()).ok()
}

fn parse_pair_str(teks: &str) -> Option<(f64, f64)> {
    let bersih = teks.trim();
    let bersih = bersih
        .strip_prefix("loc:")
        .or_else(|| bersih.strip_prefix("LOC:"))
        .unwrap_or(bersih)
        .replace('+', " ");
    let t = bersih.trim();

    static RE_DOT: OnceLock<Regex> = OnceLock::new();
    static RE_COMMA: OnceLock<Regex> = OnceLock::new();
    let re_dot = RE_DOT.get_or_init(|| {
        Regex::new(r"^([-+]?\d+(?:\.\d+)?)\s*[,;]\s*([-+]?\d+(?:\.\d+)?)$|^([-+]?\d+(?:\.\d+)?)\s+([-+]?\d+(?:\.\d+)?)$")
            .unwrap()
    });
    let re_comma = RE_COMMA.get_or_init(|| {
        Regex::new(r"^([-+]?\d+,\d+)(?:\s*;\s*|,\s+|\s+)([-+]?\d+,\d+)$").unwrap()
    });

    if let Some(c) = re_dot.captures(t) {
        let a = c.get(1).or_else(|| c.get(3))?.as_str().parse::<f64>().ok()?;
        let b = c.get(2).or_else(|| c.get(4))?.as_str().parse::<f64>().ok()?;
        return valid_lat_lng(a, b);
    }
    if let Some(c) = re_comma.captures(t) {
        let a = c.get(1)?.as_str().replace(',', ".").parse::<f64>().ok()?;
        let b = c.get(2)?.as_str().replace(',', ".").parse::<f64>().ok()?;
        return valid_lat_lng(a, b);
    }
    None
}

fn decode_safe(s: &str) -> String {
    percent_decode_str(s).decode_utf8_lossy().into_owned()
}

/// Ekstrak koordinat dari URL Google Maps panjang (`!3d..!4d..`, query params, path seg, `@lat,lng`).
pub fn koordinat_dari_url_google(raw: &str) -> Option<(f64, f64)> {
    let teks = decode_safe(raw.trim());

    static RE_PIN: OnceLock<Regex> = OnceLock::new();
    let re_pin = RE_PIN.get_or_init(|| {
        Regex::new(r"!3d([-+]?\d+(?:\.\d+)?)!4d([-+]?\d+(?:\.\d+)?)").unwrap()
    });
    if let Some(c) = re_pin.captures(&teks) {
        if let (Ok(lat), Ok(lng)) = (c[1].parse::<f64>(), c[2].parse::<f64>()) {
            if let Some(pt) = valid_lat_lng(lat, lng) {
                return Some(pt);
            }
        }
    }

    let candidate_url = if teks.contains("://") {
        teks.clone()
    } else {
        format!("https://{teks}")
    };
    if let Ok(u) = Url::parse(&candidate_url) {
        for (k, v) in u.query_pairs() {
            if matches!(k.as_ref(), "q" | "ll" | "query" | "destination" | "daddr" | "center") {
                if let Some(pt) = parse_pair_str(&v) {
                    return Some(pt);
                }
            }
        }
        for seg in u.path().split('/') {
            if let Some(pt) = parse_pair_str(&decode_safe(seg)) {
                return Some(pt);
            }
        }
    }

    static RE_AT: OnceLock<Regex> = OnceLock::new();
    let re_at = RE_AT.get_or_init(|| Regex::new(r"@([-+]?\d+(?:\.\d+)?),([-+]?\d+(?:\.\d+)?)").unwrap());
    if let Some(c) = re_at.captures(&teks) {
        if let (Ok(lat), Ok(lng)) = (c[1].parse::<f64>(), c[2].parse::<f64>()) {
            if let Some(pt) = valid_lat_lng(lat, lng) {
                return Some(pt);
            }
        }
    }
    None
}

/// Cadangan ekstrak koordinat dari HTML halaman Google Maps (`!3d..!4d..`, `center=lat,lng`, `/@lat,lng,zoomz`).
pub fn koordinat_dari_html_google(html: &str) -> Option<(f64, f64)> {
    static RE_PIN: OnceLock<Regex> = OnceLock::new();
    static RE_CENTER: OnceLock<Regex> = OnceLock::new();
    static RE_AT: OnceLock<Regex> = OnceLock::new();

    let re_pin = RE_PIN.get_or_init(|| {
        Regex::new(r"!3d([-+]?\d+(?:\.\d+)?)!4d([-+]?\d+(?:\.\d+)?)").unwrap()
    });
    let re_center = RE_CENTER.get_or_init(|| {
        Regex::new(r"(?i)[?&;]center=([-+]?\d+(?:\.\d+)?)(?:%2C|,)([-+]?\d+(?:\.\d+)?)").unwrap()
    });
    let re_at = RE_AT.get_or_init(|| {
        Regex::new(r"/@([-+]?\d+(?:\.\d+)?),([-+]?\d+(?:\.\d+)?),\d+(?:\.\d+)?[zm]").unwrap()
    });

    for re in [re_pin, re_center, re_at] {
        if let Some(c) = re.captures(html) {
            if let (Ok(lat), Ok(lng)) = (c[1].parse::<f64>(), c[2].parse::<f64>()) {
                if let Some(pt) = valid_lat_lng(lat, lng) {
                    return Some(pt);
                }
            }
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_ssrf_allowlist_and_short_links() {
        assert!(adalah_link_pendek("https://maps.app.goo.gl/abc123"));
        assert!(adalah_link_pendek("goo.gl/maps/xyz"));
        assert!(!adalah_link_pendek("https://evil.com/maps/xyz"));
        assert!(!adalah_link_pendek("https://goo.gl/other"));

        assert!(periksa_url_google("https://maps.app.goo.gl/abc").is_ok());
        assert!(periksa_url_google("https://www.google.co.id/maps/@-6.5,107.4,15z").is_ok());
        assert!(periksa_url_google("http://maps.app.goo.gl/abc").is_err());
        assert!(periksa_url_google("https://user:pass@maps.google.com/").is_err());
        assert!(periksa_url_google("https://maps.google.com:8443/").is_err());
        assert!(periksa_url_google("https://google.co.id.evil.com/").is_err());
        assert!(periksa_url_google("https://169.254.169.254/latest/meta-data").is_err());
    }

    #[test]
    fn test_google_coords_url_and_html() {
        assert_eq!(
            koordinat_dari_url_google("https://www.google.com/maps/place/Pabrik/@-6.58,107.46,15z/data=!3d-6.583112!4d107.46635"),
            Some((-6.583112, 107.46635))
        );
        assert_eq!(
            koordinat_dari_url_google("https://maps.google.com/?q=loc:-6.5569+107.4433"),
            Some((-6.5569, 107.4433))
        );
        assert_eq!(
            koordinat_dari_html_google(r#"<meta content="https://maps.google.com/maps/api/staticmap?center=-6.5569%2C107.4433&zoom=15">"#),
            Some((-6.5569, 107.4433))
        );
    }
}
