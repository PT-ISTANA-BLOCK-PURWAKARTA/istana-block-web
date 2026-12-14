//! Aturan Set U-Ditch (1 set = 1 U-Ditch + 2 cover LD/HD).
//! Paritas 1:1 dengan `src/lib/erp/uditchSet.ts`.

use std::sync::OnceLock;
use regex::Regex;

pub const SET_COVERS: f64 = 2.0;

pub fn is_set_unit(unit: Option<&str>) -> bool {
    unit.map(|u| u.trim().eq_ignore_ascii_case("set")).unwrap_or(false)
}

pub fn set_grade(text: Option<&str>) -> &'static str {
    static RE: OnceLock<Regex> = OnceLock::new();
    let re = RE.get_or_init(|| Regex::new(r"(?i)\bLD\b").unwrap());
    if text.map(|t| re.is_match(t)).unwrap_or(false) { "LD" } else { "HD" }
}

pub fn cover_name_of(uditch_name: &str, grade: &str) -> Option<String> {
    static RE: OnceLock<Regex> = OnceLock::new();
    let re = RE.get_or_init(|| Regex::new(r"(\d+)\s*[×x]").unwrap());
    let width = re.captures(uditch_name)?.get(1)?.as_str();
    Some(format!("Tutup U-Ditch {width}×60 {grade}"))
}

/// Nama barang untuk dokumen tamu (`/kiriman/:token`): hapus keterangan mutu internal `(Grade B)`.
pub fn customer_item_name(name: &str) -> String {
    static RE: OnceLock<Regex> = OnceLock::new();
    let re = RE.get_or_init(|| Regex::new(r"(?i)\s*\(grade\s*b\)\s*").unwrap());
    re.replace_all(name, " ").trim().to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_uditch_set() {
        assert!(is_set_unit(Some(" set ")));
        assert!(!is_set_unit(Some("pcs")));
        assert_eq!(set_grade(Some("Set U-Ditch 40×60×120 + 2 Cover LD")), "LD");
        assert_eq!(set_grade(Some("Set U-Ditch 40×60×120 + 2 Cover HD")), "HD");
        assert_eq!(set_grade(None), "HD");
        assert_eq!(
            cover_name_of("U-Ditch 40×60×120", "LD").as_deref(),
            Some("Tutup U-Ditch 40×60 LD")
        );
        assert_eq!(customer_item_name("Paving Truepave 6cm (Grade B)"), "Paving Truepave 6cm");
        assert_eq!(customer_item_name("U-Ditch 40×60×120"), "U-Ditch 40×60×120");
    }
}
