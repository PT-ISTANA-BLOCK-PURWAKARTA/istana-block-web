//! Alur status surat jalan. Paritas 1:1 dengan `src/components/ops/delivery/status.ts`.

pub const FLOW_STEPS: &[&str] = &["dijadwalkan", "dimuat", "berangkat", "tiba", "terkirim"];
pub const MAX_DELIVERY_PROOFS: usize = 4;

pub fn status_label(s: &str) -> &'static str {
    match s {
        "dijadwalkan" => "Dijadwalkan",
        "dimuat" => "Sudah dimuat",
        "berangkat" => "Dalam perjalanan",
        "tiba" => "Tiba di lokasi",
        "tertunda" => "Tertunda",
        "terkirim" => "Terkirim",
        "batal" => "Batal",
        _ => "—",
    }
}

pub fn status_title(s: &str) -> &'static str {
    match s {
        "dijadwalkan" => "Dijadwalkan ulang",
        "dimuat" => "Sudah dimuat",
        "berangkat" => "Mulai perjalanan",
        "tiba" => "Tiba di lokasi",
        "tertunda" => "Tertunda",
        "terkirim" => "Terkirim",
        "batal" => "Dibatalkan",
        _ => "Diperbarui",
    }
}

pub fn status_tone(s: &str) -> &'static str {
    match s {
        "dijadwalkan" | "dimuat" => "badge-info",
        "berangkat" | "tiba" => "badge-warn",
        "tertunda" => "badge-danger",
        "terkirim" => "badge-on",
        _ => "badge-off",
    }
}

pub fn driver_step_label(s: &str) -> &'static str {
    match s {
        "dimuat" => "Sudah dimuat",
        "berangkat" => "Mulai perjalanan",
        "tiba" => "Sudah tiba di lokasi",
        "terkirim" => "Tandai terkirim",
        _ => "Buka",
    }
}

pub fn step_short_label(s: &str) -> &'static str {
    match s {
        "dijadwalkan" => "Dijadwalkan",
        "dimuat" => "Dimuat",
        "berangkat" => "Berangkat",
        "tiba" => "Tiba",
        "terkirim" => "Terkirim",
        _ => "",
    }
}

/// Transisi yang diizinkan secara global (sesuai `NEXT` di `deliveries.ts`).
pub fn allowed_next(from: &str) -> &'static [&'static str] {
    match from {
        "dijadwalkan" => &["dimuat", "berangkat", "tertunda", "batal"],
        "dimuat" => &["dijadwalkan", "berangkat", "tertunda", "batal"],
        "berangkat" => &["tiba", "terkirim", "tertunda", "dijadwalkan", "batal"],
        "tiba" => &["terkirim", "tertunda", "berangkat", "batal"],
        "tertunda" => &["dijadwalkan", "dimuat", "berangkat", "tiba", "terkirim", "batal"],
        "terkirim" => &["berangkat", "batal"],
        "batal" => &["dijadwalkan"],
        _ => &[],
    }
}

pub fn is_valid_status(s: &str) -> bool {
    matches!(s, "dijadwalkan" | "dimuat" | "berangkat" | "tiba" | "tertunda" | "terkirim" | "batal")
}

/// Stok & jurnal HPP terposting bila departed_at terisi dan status bukan dijadwalkan/dimuat/batal.
pub fn is_posted(status: &str, departed_at: Option<i64>) -> bool {
    departed_at.is_some() && !matches!(status, "dijadwalkan" | "dimuat" | "batal")
}

pub fn is_on_road(status: &str, departed_at: Option<i64>) -> bool {
    matches!(status, "berangkat" | "tiba" | "tertunda") && departed_at.is_some()
}

pub fn driver_base(status: &str, loaded_at: Option<i64>, departed_at: Option<i64>, arrived_at: Option<i64>) -> &str {
    if status == "tertunda" {
        if arrived_at.is_some() {
            "tiba"
        } else if departed_at.is_some() {
            "berangkat"
        } else if loaded_at.is_some() {
            "dimuat"
        } else {
            "dijadwalkan"
        }
    } else {
        status
    }
}

/// Langkah berikutnya yang boleh ditekan sopir, atau `None` bila selesai/batal.
/// Aturan 09/12/2026: dari `dijadwalkan` langsung ke `berangkat` (melewati `dimuat`).
pub fn driver_next(status: &str, loaded_at: Option<i64>, departed_at: Option<i64>, arrived_at: Option<i64>) -> Option<&'static str> {
    let base = driver_base(status, loaded_at, departed_at, arrived_at);
    let idx = FLOW_STEPS.iter().position(|&s| s == base)?;
    if idx >= FLOW_STEPS.len() - 1 {
        return None;
    }
    if base == "dijadwalkan" {
        Some("berangkat")
    } else {
        Some(FLOW_STEPS[idx + 1])
    }
}

pub fn flow_index(s: &str) -> Option<usize> {
    FLOW_STEPS.iter().position(|&x| x == s)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_driver_flow_skips_dimuat_from_dijadwalkan() {
        assert_eq!(driver_next("dijadwalkan", None, None, None), Some("berangkat"));
        assert_eq!(driver_next("dimuat", Some(100), None, None), Some("berangkat"));
        assert_eq!(driver_next("berangkat", Some(100), Some(200), None), Some("tiba"));
        assert_eq!(driver_next("tiba", Some(100), Some(200), Some(300)), Some("terkirim"));
        assert_eq!(driver_next("terkirim", Some(100), Some(200), Some(300)), None);
        assert_eq!(driver_next("batal", None, None, None), None);
    }

    #[test]
    fn test_driver_base_when_delayed() {
        assert_eq!(driver_base("tertunda", None, None, None), "dijadwalkan");
        assert_eq!(driver_base("tertunda", Some(10), None, None), "dimuat");
        assert_eq!(driver_base("tertunda", Some(10), Some(20), None), "berangkat");
        assert_eq!(driver_base("tertunda", Some(10), Some(20), Some(30)), "tiba");
        assert_eq!(driver_next("tertunda", Some(10), Some(20), None), Some("tiba"));
    }

    #[test]
    fn test_is_posted() {
        assert!(!is_posted("dijadwalkan", None));
        assert!(!is_posted("dijadwalkan", Some(100)));
        assert!(!is_posted("dimuat", Some(100)));
        assert!(!is_posted("batal", Some(100)));
        assert!(!is_posted("tertunda", None));
        assert!(is_posted("berangkat", Some(100)));
        assert!(is_posted("tertunda", Some(100)));
        assert!(is_posted("terkirim", Some(100)));
    }
}
