//! Peran, izin, modul, normalisasi nomor HP, validasi PIN & login ID.
//! Paritas 1:1 dengan `src/lib/roles.ts` dan `src/lib/login-id.ts`.

use std::collections::HashSet;
use std::sync::OnceLock;
use regex::Regex;

pub const ALL_ROLES: &[&str] = &[
    "owner", "web", "keuangan", "operasional", "gudang", "sopir", "qc", "mandor",
    "satpam", "manajer_qc", "pimpinan", "ekspedisi", "absensi", "qcbeton", "tutup_buku", "uditch",
];

pub const FIELD_ROLES: &[&str] = &[
    "operasional", "gudang", "sopir", "qc", "mandor", "satpam", "absensi", "qcbeton",
];

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Via {
    Pw,
    Pin,
}

impl Via {
    pub fn as_str(&self) -> &'static str {
        match self {
            Via::Pw => "pw",
            Via::Pin => "pin",
        }
    }

    pub fn from_str(s: &str) -> Self {
        if s == "pin" { Via::Pin } else { Via::Pw }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ModuleKey {
    Sopir,
    Web,
    Operasional,
    Keuangan,
    Anak,
}

pub struct ModuleDef {
    pub key: ModuleKey,
    pub href: &'static str,
    pub login: &'static str,
    pub label: &'static str,
    pub perms: &'static [&'static str],
    pub pin: bool,
}

pub const MODULES: &[ModuleDef] = &[
    ModuleDef { key: ModuleKey::Sopir, href: "/sopir", login: "/sopir/masuk", label: "Sopir", perms: &["antar"], pin: true },
    ModuleDef { key: ModuleKey::Web, href: "/situs", login: "/situs/masuk", label: "Situs", perms: &["web", "lihat_web"], pin: false },
    ModuleDef { key: ModuleKey::Operasional, href: "/operasional", login: "/operasional/masuk", label: "Operasional", perms: &["lihat_ops"], pin: true },
    ModuleDef { key: ModuleKey::Keuangan, href: "/akuntansi", login: "/akuntansi/masuk", label: "Keuangan", perms: &["keuangan", "lihat_keuangan"], pin: false },
    ModuleDef { key: ModuleKey::Anak, href: "/anak-usaha", login: "/anak-usaha/masuk", label: "Anak Perusahaan", perms: &["ekspedisi", "uditch", "lihat_anak"], pin: false },
];

pub fn module_of(key: ModuleKey) -> &'static ModuleDef {
    MODULES.iter().find(|m| m.key == key).expect("known module")
}

pub const ALL_PERMS: &[&str] = &[
    "web", "keuangan", "lihat_ops", "pesanan", "pengiriman", "muat", "stok", "lacak", "antar",
    "qc", "setujui_qc", "ttd_pimpinan", "uji_pasir", "lihat_uji_pasir", "barang_masuk", "lihat_barang_masuk",
    "nilai_mutu", "nilai_kirim", "nilai_harga", "produksi_lapangan", "kalender", "kalender_kelola", "laporan",
    "iso", "piket", "selesaikan", "keamanan", "rekap_pelanggan", "opname", "cat_genteng", "spesifikasi_produk",
    "ttd_sekretaris", "ekspedisi", "lihat_produksi", "qc_beton", "insiden", "absensi_pekerja", "tutup_buku",
    "uditch", "lihat_keuangan", "lihat_web", "lihat_anak", "penawaran",
];

pub fn role_perms(role: &str) -> Vec<&'static str> {
    match role {
        "owner" => ALL_PERMS.iter().copied().filter(|&p| p != "antar").collect(),
        "web" => vec!["web"],
        "keuangan" => vec!["keuangan", "lihat_ops"],
        "operasional" => vec![
            "lihat_ops", "pesanan", "pengiriman", "muat", "lacak", "qc", "barang_masuk", "lihat_barang_masuk",
            "nilai_kirim", "produksi_lapangan", "kalender", "kalender_kelola", "iso", "selesaikan",
            "rekap_pelanggan", "opname", "cat_genteng", "spesifikasi_produk", "ttd_sekretaris",
            "qc_beton", "insiden", "absensi_pekerja",
        ],
        "gudang" => vec!["lihat_ops", "stok", "muat", "opname", "cat_genteng"],
        "sopir" => vec!["antar"],
        "qc" => vec![
            "lihat_ops", "qc", "uji_pasir", "lihat_uji_pasir", "lihat_barang_masuk", "nilai_mutu",
            "produksi_lapangan", "kalender", "iso", "opname", "cat_genteng", "spesifikasi_produk", "insiden",
        ],
        "mandor" => vec!["lihat_ops", "muat", "produksi_lapangan", "kalender", "iso", "piket", "cat_genteng", "insiden"],
        "satpam" => vec!["lihat_ops", "muat", "barang_masuk", "lihat_barang_masuk", "uji_pasir", "piket", "insiden"],
        "manajer_qc" => vec!["lihat_ops", "qc", "setujui_qc", "lihat_uji_pasir", "lihat_barang_masuk", "iso", "kalender"],
        "pimpinan" => ALL_PERMS
            .iter()
            .copied()
            .filter(|p| !matches!(*p, "antar" | "keuangan" | "web" | "ekspedisi" | "uditch" | "tutup_buku" | "keamanan"))
            .collect(),
        "ekspedisi" => vec!["ekspedisi"],
        "absensi" => vec!["lihat_ops", "lihat_produksi", "absensi_pekerja"],
        "qcbeton" => vec!["lihat_ops", "qc_beton", "insiden", "produksi_lapangan", "lihat_produksi", "opname", "kalender", "iso", "stok"],
        "tutup_buku" => vec!["tutup_buku"],
        "uditch" => vec!["uditch"],
        _ => vec![],
    }
}

pub fn normalize_roles(raw: &[String]) -> Vec<String> {
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    for r in raw {
        if ALL_ROLES.contains(&r.as_str()) && seen.insert(r.clone()) {
            out.push(r.clone());
        }
    }
    out
}

pub fn parse_roles_json(json_str: &str) -> Vec<String> {
    serde_json::from_str::<Vec<String>>(json_str)
        .map(|v| normalize_roles(&v))
        .unwrap_or_default()
}

pub fn effective_roles(roles: &[String], via: Via) -> Vec<String> {
    match via {
        Via::Pin => roles.iter().filter(|r| FIELD_ROLES.contains(&r.as_str())).cloned().collect(),
        Via::Pw => roles.to_vec(),
    }
}

pub fn can(roles: &[String], perm: &str) -> bool {
    roles.iter().any(|r| role_perms(r).contains(&perm))
}

pub fn can_write(roles: &[String], perm: &str) -> bool {
    const PIMPINAN_WRITE: &[&str] = &["pesanan", "penawaran", "ttd_pimpinan", "nilai_harga", "kalender", "laporan"];
    roles.iter().any(|r| {
        if r == "pimpinan" {
            PIMPINAN_WRITE.contains(&perm)
        } else {
            role_perms(r).contains(&perm)
        }
    })
}

pub fn can_open(roles: &[String], module: ModuleKey) -> bool {
    module_of(module).perms.iter().any(|p| can(roles, p))
}

pub fn module_home(module: ModuleKey) -> &'static str {
    module_of(module).href
}

pub fn home_for(roles: &[String]) -> Option<&'static str> {
    let mods: Vec<&ModuleDef> = MODULES.iter().filter(|m| can_open(roles, m.key)).collect();
    if mods.len() == 1 {
        Some(mods[0].href)
    } else if !mods.is_empty() {
        Some("/internal")
    } else {
        None
    }
}

pub fn safe_next(next: Option<&str>, roles: &[String]) -> Option<String> {
    let n = next.unwrap_or("");
    if !n.starts_with('/') || n.starts_with("//") || n.contains('\\') {
        return None;
    }
    if n == "/internal/pengguna" || n.starts_with("/internal/pengguna/") {
        return if roles.iter().any(|r| r == "owner") { Some(n.to_string()) } else { None };
    }
    let m = MODULES.iter().find(|m| n == m.href || n.starts_with(&format!("{}/", m.href)))?;
    if n.starts_with(m.login) {
        return None;
    }
    if !can_open(roles, m.key) {
        return None;
    }
    Some(n.to_string())
}

/// Normalisasi nomor HP Indonesia ke bentuk `628xxxxxxxxx`; `None` bila tidak valid.
pub fn normalize_phone(raw: &str) -> Option<String> {
    let mut d: String = raw.chars().filter(|c| c.is_ascii_digit() || *c == '+').collect();
    if let Some(stripped) = d.strip_prefix('+') {
        d = stripped.to_string();
    }
    if let Some(stripped) = d.strip_prefix('0') {
        d = format!("62{stripped}");
    } else if d.starts_with('8') {
        d = format!("62{d}");
    }
    static RE: OnceLock<Regex> = OnceLock::new();
    let re = RE.get_or_init(|| Regex::new(r"^628\d{7,12}$").unwrap());
    if re.is_match(&d) { Some(d) } else { None }
}

/// Tampilkan `62812…` sebagai `0812-xxxx-xxxx`.
pub fn format_phone(p: Option<&str>) -> String {
    let Some(p) = p else { return String::new() };
    if p.is_empty() {
        return String::new();
    }
    let local = if let Some(rest) = p.strip_prefix("62") {
        format!("0{rest}")
    } else {
        p.to_string()
    };
    if local.len() > 8 && local.chars().all(|c| c.is_ascii_digit()) {
        format!("{}-{}-{}", &local[0..4], &local[4..8], &local[8..])
    } else {
        local
    }
}

/// PIN 6 digit yang terlalu mudah ditebak ditolak.
pub fn weak_pin(pin: &str) -> Option<&'static str> {
    let b = pin.as_bytes();
    if b.len() != 6 || !b.iter().all(|c| c.is_ascii_digit()) {
        return Some("PIN harus 6 angka.");
    }
    if b.iter().all(|&c| c == b[0]) {
        return Some("PIN tidak boleh angka yang sama semua.");
    }
    const ASC: &str = "0123456789012345";
    const DESC: &str = "9876543210987654";
    if ASC.contains(pin) || DESC.contains(pin) {
        return Some("PIN tidak boleh angka berurutan.");
    }
    if (&b[0..2] == &b[2..4] && &b[0..2] == &b[4..6]) || &b[0..3] == &b[3..6] {
        return Some("PIN terlalu mudah ditebak; pakai kombinasi lain.");
    }
    None
}

pub fn normalize_login_id(raw: &str) -> String {
    raw.trim().to_ascii_lowercase()
}

pub fn is_valid_username(value: &str) -> bool {
    static RE: OnceLock<Regex> = OnceLock::new();
    let re = RE.get_or_init(|| Regex::new(r"^[a-z0-9][a-z0-9._-]{0,62}[a-z0-9]$").unwrap());
    re.is_match(value) && !value.contains("..")
}

pub fn is_valid_email(value: &str) -> bool {
    static RE: OnceLock<Regex> = OnceLock::new();
    let re = RE.get_or_init(|| Regex::new(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$").unwrap());
    re.is_match(value)
}

pub fn is_valid_login_id(raw: &str) -> bool {
    let v = normalize_login_id(raw);
    if v.is_empty() {
        return false;
    }
    if v.contains('@') { is_valid_email(&v) } else { is_valid_username(&v) }
}

pub const TEMP_PASSWORD_CHARS: &[u8] = b"acdefhjkmnprtuvwxy34678";
pub const TEMP_PASSWORD_LENGTH: usize = 12;

pub fn role_short(role: &str) -> &'static str {
    match role {
        "owner" => "Super admin",
        "web" => "Situs",
        "keuangan" => "Keuangan",
        "operasional" => "Operasional",
        "gudang" => "Gudang",
        "sopir" => "Sopir",
        "qc" => "QC",
        "mandor" => "Mandor",
        "satpam" => "Satpam",
        "manajer_qc" => "Manajer QC",
        "pimpinan" => "Pimpinan",
        "ekspedisi" => "PIC Kendaraan",
        "absensi" => "Absensi",
        "qcbeton" => "QC Beton",
        "tutup_buku" => "Tutup Buku",
        "uditch" => "U-Ditch",
        _ => "Lainnya",
    }
}

pub fn role_label(role: &str) -> &'static str {
    match role {
        "owner" => "Super admin: semua aplikasi dan kelola pengguna",
        "web" => "Situs: produk, harga, artikel, halaman",
        "keuangan" => "Keuangan: faktur, penerimaan, pembelian, kas, laporan (tanpa Anak Perusahaan & Situs)",
        "operasional" => "Operasional: pesanan (PO), jadwal kirim, surat jalan, pelanggan, armada, lacak truk",
        "gudang" => "Gudang: stok, hasil produksi, penyesuaian, muat & berangkatkan truk",
        "sopir" => "Sopir: tugas antar miliknya, konfirmasi terkirim dengan foto, bagikan lokasi",
        "qc" => "QC: mix desain, catatan harian, uji kuat tekan, uji lumpur pasir, nilai mutu bahan, hasil produksi paving",
        "mandor" => "Mandor: hasil produksi precast, tandai sudah dimuat, absen piket",
        "satpam" => "Satpam: catat barang masuk, uji lumpur pasir, tandai sudah dimuat, absen piket",
        "manajer_qc" => "Manajer QC: ACC catatan & uji kuat tekan (tanda tangan Diperiksa), template mix desain",
        "pimpinan" => "Pimpinan: melihat semua (operasional, keuangan, anak perusahaan, situs) tanpa mengubah; boleh input orderan & penawaran, tanda tangan dokumen",
        "ekspedisi" => "PIC Kendaraan (Ekspedisi): hanya area Ekspedisi di Anak Perusahaan — biaya armada, invoice angkutan, Dana & Piutang Cepi, kasbon sopir",
        "absensi" => "Absensi: PIC absensi pekerja, lihat hasil produksi & stok",
        "qcbeton" => "QC Beton: mix desain & uji mutu beton, waktu terbuang, hasil produksi precast, stok opname, kalender, form ISO",
        "tutup_buku" => "Tutup Buku: menutup & membuka kembali periode akuntansi (beri hanya ke beberapa orang; gabungkan dengan peran Keuangan)",
        "uditch" => "U-Ditch (Lina): hanya area Proyek U-Ditch di Anak Perusahaan — Operational U-Ditch, Invoice U-Ditch, Surat Jalan IBN; terpisah dari keuangan IB",
        _ => "",
    }
}

pub fn role_title(roles: &[String]) -> &'static str {
    if roles.iter().any(|r| r == "owner") {
        return "Super admin";
    }
    if roles.iter().any(|r| r == "pimpinan") {
        return "Pimpinan";
    }
    if roles.iter().any(|r| r == "keuangan") {
        return "Keuangan";
    }
    if roles.iter().any(|r| r == "ekspedisi") {
        return "PIC Kendaraan (Ekspedisi)";
    }
    if roles.iter().any(|r| r == "uditch") {
        return "PIC U-Ditch & IBN";
    }
    roles.first().map(|r| role_short(r)).unwrap_or("")
}

pub fn job_title_of(roles: &[String], job_title: &str) -> String {
    let trimmed = job_title.trim();
    if !trimmed.is_empty() {
        trimmed.to_string()
    } else {
        role_title(roles).to_string()
    }
}

/// Password sementara acak (12 karakter tanpa karakter ambigu, rejection sampling bebas bias).
pub fn generate_temp_password(len: usize) -> String {
    let n = TEMP_PASSWORD_CHARS.len();
    let limit = 256 - (256 % n);
    let mut out = String::with_capacity(len);
    let mut buf = [0u8; 32];
    while out.len() < len {
        let _ = getrandom::getrandom(&mut buf);
        for b in buf {
            if (b as usize) < limit {
                out.push(TEMP_PASSWORD_CHARS[(b as usize) % n] as char);
                if out.len() >= len {
                    break;
                }
            }
        }
    }
    out
}

pub fn escape_like(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    for ch in value.chars() {
        if matches!(ch, '\\' | '%' | '_') {
            out.push('\\');
        }
        out.push(ch);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_normalize_phone() {
        assert_eq!(normalize_phone("0812 3456 7890").as_deref(), Some("6281234567890"));
        assert_eq!(normalize_phone("+62 812-3456-7890").as_deref(), Some("6281234567890"));
        assert_eq!(normalize_phone("8123456789").as_deref(), Some("628123456789"));
        assert_eq!(normalize_phone("0211234567"), None);
        assert_eq!(normalize_phone("0812"), None);
    }

    #[test]
    fn test_format_phone() {
        assert_eq!(format_phone(Some("6281234567890")), "0812-3456-7890");
        assert_eq!(format_phone(None), "");
    }

    #[test]
    fn test_weak_pin() {
        assert!(weak_pin("12345").is_some());
        assert!(weak_pin("111111").is_some());
        assert!(weak_pin("123456").is_some());
        assert!(weak_pin("654321").is_some());
        assert!(weak_pin("121212").is_some());
        assert!(weak_pin("123123").is_some());
        assert!(weak_pin("849271").is_none());
    }

    #[test]
    fn test_effective_roles_and_perms() {
        let roles = vec!["owner".to_string(), "sopir".to_string()];
        let pin_roles = effective_roles(&roles, Via::Pin);
        assert_eq!(pin_roles, vec!["sopir".to_string()]);
        assert!(can(&pin_roles, "antar"));
        assert!(!can(&pin_roles, "keuangan"));
        assert!(can_open(&pin_roles, ModuleKey::Sopir));
        assert!(!can_open(&pin_roles, ModuleKey::Keuangan));
    }

    #[test]
    fn test_safe_next() {
        let sopir = vec!["sopir".to_string()];
        assert_eq!(safe_next(Some("/sopir/abc"), &sopir).as_deref(), Some("/sopir/abc"));
        assert_eq!(safe_next(Some("/sopir/masuk"), &sopir), None);
        assert_eq!(safe_next(Some("https://evil.com"), &sopir), None);
        assert_eq!(safe_next(Some("//evil.com"), &sopir), None);
        assert_eq!(safe_next(Some("/akuntansi"), &sopir), None);
    }

    #[test]
    fn test_temp_password_and_titles() {
        let pw = generate_temp_password(TEMP_PASSWORD_LENGTH);
        assert_eq!(pw.len(), 12);
        assert!(pw.bytes().all(|b| TEMP_PASSWORD_CHARS.contains(&b)));
        assert_eq!(job_title_of(&["owner".to_string()], ""), "Super admin");
        assert_eq!(job_title_of(&["web".to_string()], "IT & CS"), "IT & CS");
        assert_eq!(role_short("uditch"), "U-Ditch");
    }
}
