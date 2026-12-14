//! Validasi titik GPS dari HP sopir.
//! Paritas 1:1 dengan `src/lib/erp/tracking.ts`.

#[derive(Debug, Clone)]
pub struct Fix {
    pub lat: f64,
    pub lng: f64,
    pub at: i64,
    pub speed: Option<f64>,
    pub heading: Option<f64>,
    pub accuracy: Option<f64>,
}

pub fn normalize_fix_at(raw_at: Option<f64>, now_secs: i64) -> f64 {
    match raw_at {
        Some(v) if v.is_finite() => {
            // Browser mengirim `Date.now()` / `pos.timestamp` dalam milidetik (> 1e11);
            // dukung juga detik Unix secara kompatibel.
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
    speed_kmh.filter(|v| v.is_finite()).map(|v| (v * 10.0).round() / 10.0).map(|v| v.max(0.0))
}

pub fn clean_round(v: Option<f64>) -> Option<f64> {
    v.filter(|x| x.is_finite()).map(|x| x.round())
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
}
