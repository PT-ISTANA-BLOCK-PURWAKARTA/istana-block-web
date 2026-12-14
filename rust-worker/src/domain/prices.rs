//! Penyamaran nominal harga untuk sopir.
//! Paritas 1:1 dengan `src/lib/ops/shared/prices.ts`.

use std::sync::OnceLock;
use regex::Regex;

fn phone_re() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"(?:\+62|\b62|\b0)8\d{8,11}\b").unwrap())
}

fn mask_money(text: &str) -> String {
    static RE1: OnceLock<Regex> = OnceLock::new();
    static RE2: OnceLock<Regex> = OnceLock::new();
    static RE3: OnceLock<Regex> = OnceLock::new();
    static RE4: OnceLock<Regex> = OnceLock::new();
    static RE5: OnceLock<Regex> = OnceLock::new();

    let re1 = RE1.get_or_init(|| {
        Regex::new(r"(?i)\b(?:rp\.?|idr)\s*[\d.,]+(?:\s*(?:rb|ribu|jt|juta))?").unwrap()
    });
    let re2 = RE2.get_or_init(|| {
        Regex::new(r"(?i)\b(harga|total|saldo|sisa|bayar|dibayar|dp|uang muka|ongkir|tagihan|tagih|nominal|cod|lunas|transfer)(\s*:?\s*)\d[\d.,]*(?:\s*(?:rb|ribu|jt|juta))?").unwrap()
    });
    let re3 = RE3.get_or_init(|| {
        Regex::new(r"(?i)\b\d+(?:[.,]\d+)?\s*(?:rb|ribu|jt|juta)\b").unwrap()
    });
    let re4 = RE4.get_or_init(|| {
        Regex::new(r"\b\d{1,3}(?:\.\d{3}){2,}(?:,\d+)?\b").unwrap()
    });
    let re5 = RE5.get_or_init(|| {
        Regex::new(r"(?i)\b\d{6,}(\s*(?:rupiah|perak|rp|idr|lunas|cod|tunai|cash|transfer)\b)").unwrap()
    });

    let s = re1.replace_all(text, "Rp •••");
    let s = re2.replace_all(&s, "$1$2•••");
    let s = re3.replace_all(&s, "•••");
    let s = re4.replace_all(&s, "•••");
    let s = re5.replace_all(&s, "•••$1");
    s.into_owned()
}

/// Samarkan nominal uang di teks bebas sebelum ditampilkan ke sopir, tanpa menyentuh nomor HP.
pub fn hide_prices(text: &str) -> String {
    if text.is_empty() {
        return String::new();
    }
    let re = phone_re();
    let mut out = String::with_capacity(text.len());
    let mut last = 0;
    for m in re.find_iter(text) {
        if m.start() > last {
            out.push_str(&mask_money(&text[last..m.start()]));
        }
        out.push_str(m.as_str());
        last = m.end();
    }
    if last < text.len() {
        out.push_str(&mask_money(&text[last..]));
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_hide_prices_masks_all_currency_patterns() {
        assert_eq!(hide_prices("Tagihan Rp 1.500.000 sudah dibayar"), "Tagihan Rp ••• sudah dibayar");
        assert_eq!(hide_prices("DP: 2.500.000, sisa 5jt"), "DP: ••• sisa •••");
        assert_eq!(hide_prices("Ongkir 350rb COD 1500000"), "Ongkir ••• COD •••");
        assert_eq!(hide_prices("Total 12.500.000,00 IDR 2jt"), "Total ••• Rp •••");
        assert_eq!(hide_prices("Bayar 1500000 rupiah di lokasi"), "Bayar ••• rupiah di lokasi");
        assert_eq!(hide_prices("Angka polos 2.500.000 di catatan"), "Angka polos ••• di catatan");
    }

    #[test]
    fn test_hide_prices_preserves_indonesian_phone_numbers() {
        let s = "Hubungi Pak Udin 081234567890 atau +6281388885141, DP Rp 5.000.000";
        assert_eq!(
            hide_prices(s),
            "Hubungi Pak Udin 081234567890 atau +6281388885141, DP Rp •••"
        );
    }
}
