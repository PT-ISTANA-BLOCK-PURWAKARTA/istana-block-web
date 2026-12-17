//! Template HTML SSR untuk Portal Internal (`/internal`, `/internal/ganti-password`, `/internal/pengguna`).
//! Paritas 1:1 dengan `src/app/internal/page.tsx`, `ganti-password/page.tsx`, `pengguna/{page,layout,UserForms,UserSignature}.tsx`.

use std::collections::HashMap;
use maud::{html, Markup};

use crate::auth::CurrentUser;
use crate::db::internal::{DriverOption, MailBoxSummary, ManagedUser, SecretBanner, OTHER_BOX};
use crate::domain::format::{signature_url, tanggal_panjang};
use crate::domain::roles::{
    can_open, format_phone, job_title_of, module_home, role_label, role_short, ModuleKey,
    ALL_ROLES, FIELD_ROLES, MODULES,
};
use crate::templates::{
    alert_banner, icon_back_md, icon_check, icon_chevron, icon_lock, icon_logout_sm, icon_mail_sm,
    icon_mail_tab, icon_phone, icon_portal_app, icon_users, internal_doc, password_input,
};

struct AppMeta {
    css_key: &'static str,
    title: &'static str,
    lead: &'static str,
    how: &'static str,
}

fn app_meta(key: ModuleKey) -> AppMeta {
    match key {
        ModuleKey::Sopir => AppMeta {
            css_key: "sopir",
            title: "Sopir",
            lead: "Tugas antar, peta tujuan, telepon penerima, konfirmasi muat & terkirim.",
            how: "Nomor HP & PIN",
        },
        ModuleKey::Web => AppMeta {
            css_key: "web",
            title: "Situs",
            lead: "Produk, harga, artikel, dan halaman istanablock.com.",
            how: "Masuk dengan email / username",
        },
        ModuleKey::Operasional => AppMeta {
            css_key: "operasional",
            title: "Operasional",
            lead: "Pesanan, pengiriman, stok gudang, dan posisi truk.",
            how: "Nomor HP & PIN, atau email / username",
        },
        ModuleKey::Keuangan => AppMeta {
            css_key: "keuangan",
            title: "Keuangan",
            lead: "Faktur, kas & bank, pembelian, gaji, kasbon, dan laporan keuangan.",
            how: "Masuk dengan email / username",
        },
        ModuleKey::Anak => AppMeta {
            css_key: "anak",
            title: "Anak Perusahaan",
            lead: "Ekspedisi Istana Block (Cepi) dan cashflow U-Ditch — terpisah dari pabrik.",
            how: "Masuk dengan email / username",
        },
    }
}

pub fn render_portal(
    me: Option<&CurrentUser>,
    boxes: &[MailBoxSummary],
    err_code: Option<&str>,
) -> Markup {
    let unread: i64 = boxes.iter().map(|b| b.unread).sum();
    let is_owner = me.map(|u| u.roles.iter().any(|r| r == "owner")).unwrap_or(false);
    let all_open = me
        .map(|u| MODULES.iter().all(|m| can_open(&u.roles, m.key)))
        .unwrap_or(false);
    let box_labels: Vec<&str> = boxes
        .iter()
        .filter(|b| b.address != OTHER_BOX)
        .map(|b| b.address.as_str())
        .collect();
    let box_sub = if box_labels.is_empty() {
        "Kotak surat kantor".to_string()
    } else {
        box_labels.join(", ")
    };

    internal_doc(
        "Aplikasi internal",
        html! {
            main class="portal hexpat" {
                header class="portal-top" {
                    a href="/" class="portal-logo" {
                        img src="/sopir/_assets/brand/logo-istana-block-putih.webp" alt="Istana Block Purwakarta" width="160" height="48";
                    }
                    @if let Some(u) = me {
                        @let role_summary = {
                            let v: Vec<&str> = u.roles.iter().map(|r| role_short(r)).collect();
                            if v.is_empty() { "Tanpa peran".to_string() } else { v.join(", ") }
                        };
                        div class="portal-who" {
                            span {
                                b { (u.name) }
                                small { (role_summary) }
                            }
                            form method="post" action="/internal/keluar" {
                                button type="submit" class="portal-out" {
                                    (icon_logout_sm()) " Keluar"
                                }
                            }
                        }
                    }
                }

                section class="portal-body" aria-labelledby="portal-title" {
                    h1 id="portal-title" {
                        @if let Some(u) = me {
                            "Halo, " (u.first_name()) ". Buka aplikasi:"
                        } @else {
                            "Masuk ke aplikasi kerja"
                        }
                    }
                    p class="portal-lead" {
                        @if me.is_none() {
                            "Pilih aplikasi sesuai pekerjaan Anda. Sopir masuk ke Sopir; staf gudang & lapangan ke Operasional — keduanya dengan nomor HP & PIN."
                        } @else if all_open {
                            "Semua aplikasi terbuka untuk akun Anda."
                        } @else {
                            "Aplikasi yang bukan bagian Anda tetap tampil, tapi terkunci. Masuk dengan akun lain bila perlu."
                        }
                    }
                    div data-install-app data-scope="/internal" data-label="Pasang Aplikasi Internal (desktop & HP)" {}
                    @if err_code == Some("akses") {
                        p class="portal-alert" role="alert" {
                            "Akun itu belum diberi akses ke aplikasi tersebut. Minta pemilik mengatur perannya."
                        }
                    }

                    div class="portal-grid" {
                        @for m in MODULES {
                            @let meta = app_meta(m.key);
                            @let open = me.map(|u| can_open(&u.roles, m.key)).unwrap_or(false);
                            @let locked = me.is_some() && !open;
                            @let href = if open { module_home(m.key) } else { m.login };
                            @let cls = if locked {
                                format!("app-tile app-{} is-locked", meta.css_key)
                            } else {
                                format!("app-tile app-{}", meta.css_key)
                            };
                            @let desc_id = format!("app-{}-desc", meta.css_key);
                            a href=(href) class=(cls) aria-describedby=(desc_id) {
                                span class="app-mark" aria-hidden="true" { (icon_portal_app(m.key)) }
                                span class="app-name" { (meta.title) }
                                span class="app-desc" id=(desc_id) { (meta.lead) }
                                span class="app-foot" {
                                    @if open {
                                        (icon_check()) " Buka"
                                    } @else if locked {
                                        (icon_lock()) " Bukan akses Anda · masuk dengan akun lain"
                                    } @else {
                                        @if m.pin { (icon_phone()) } @else { (icon_mail_sm()) }
                                        " " (meta.how)
                                    }
                                    span class="app-go" aria-hidden="true" { (icon_chevron()) }
                                }
                            }
                        }
                    }

                    @if !boxes.is_empty() || is_owner {
                        div class="portal-admin-row" {
                            @if !boxes.is_empty() {
                                a href="/internal/email" class="portal-admin" {
                                    (icon_mail_tab())
                                    " Email @istanablock.com"
                                    @if unread > 0 { " · " (unread) " belum dibaca" }
                                    small { (box_sub) }
                                }
                            }
                            @if is_owner {
                                a href="/internal/pengguna" class="portal-admin" {
                                    (icon_users())
                                    " Pengguna & peran"
                                    small { "Buat akun staf, atur peran, nomor HP & PIN" }
                                }
                            }
                        }
                    }
                }

                footer class="portal-foot" {
                    a href="/" target="_blank" rel="noopener" { "Buka website istanablock.com" }
                }
            }
        },
    )
}

pub fn render_ganti_password(
    me: &CurrentUser,
    next: &str,
    err: Option<&str>,
) -> Markup {
    internal_doc(
        "Buat password baru",
        html! {
            main class="portal hexpat" {
                header class="portal-top" {
                    a href="/" class="portal-logo" {
                        img src="/sopir/_assets/brand/logo-istana-block-putih.webp" alt="Istana Block Purwakarta" width="160" height="48";
                    }
                    form method="post" action="/internal/keluar" {
                        button type="submit" class="portal-out" {
                            (icon_logout_sm()) " Keluar"
                        }
                    }
                }
                section class="portal-body" aria-labelledby="gp-title" style="max-width:480px" {
                    h1 id="gp-title" { "Halo, " (me.first_name()) ". Buat password baru" }
                    p class="portal-lead" style="margin-bottom:20px" {
                        "Anda masuk dengan password sementara. Buat password baru milik Anda sendiri sebelum membuka aplikasi."
                    }
                    form method="post" action="/internal/ganti-password" class="form-section card" style="color:var(--tinta)" data-submit-lock {
                        input type="hidden" name="dest" value=(next);
                        @if let Some(e) = err.filter(|s| !s.is_empty()) {
                            p class="alert alert-error" role="alert" { (e) }
                        }
                        div class="field" {
                            label for="gp-new" {
                                "Password baru "
                                span class="help" { "minimal 6 karakter" }
                            }
                            (password_input("gp-new", "next", "new-password", Some("6"), true))
                        }
                        div class="field" {
                            label for="gp-confirm" { "Ulangi password baru" }
                            (password_input("gp-confirm", "confirm", "new-password", Some("6"), true))
                        }
                        div {
                            button type="submit" class="btn btn-blue" data-pending="Menyimpan…" { "Simpan & lanjut" }
                        }
                    }
                }
            }
        },
    )
}

/* ---------------------------------------------------------------- /internal/pengguna */

fn render_secret_box(s: &SecretBanner) -> Markup {
    let chars: Vec<char> = s.value.chars().collect();
    html! {
        div class="secret-wrap" {
            div class="secret-box" role="region" aria-label=(s.label) {
                div class="secret-head" {
                    span class="secret-label" { (s.label) }
                    span class="secret-login" { "Masuk: " b { (s.login) } }
                }
                div class="secret-row" {
                    div class="secret-value" aria-label=(s.value) {
                        @for chunk in chars.chunks(4) {
                            span class="secret-group" {
                                @for ch in chunk {
                                    @let cls = if ch.is_ascii_digit() {
                                        "secret-char is-digit"
                                    } else if ch.is_ascii_uppercase() {
                                        "secret-char is-upper"
                                    } else if !ch.is_ascii_alphanumeric() {
                                        "secret-char is-symbol"
                                    } else {
                                        "secret-char"
                                    };
                                    span class=(cls) { (*ch) }
                                }
                            }
                        }
                    }
                    button type="button" class="btn btn-blue secret-copy" data-copy-secret=(s.value) { "Salin" }
                }
                p class="secret-legend" {
                    span class="secret-key" { "Huruf kecil" }
                    span class="secret-key is-digit" { "Angka" }
                }
            }
        }
    }
}

fn render_driver_select(
    id: &str,
    drivers: &[DriverOption],
    selected: Option<&str>,
    user_name: Option<&str>,
    visible: bool,
) -> Markup {
    html! {
        div class=(if visible { "field full" } else { "field full is-hidden" }) data-driver-select-wrap {
            label for=(id) {
                "Data sopir "
                span class="help" { "untuk menampilkan tugas antar & armadanya" }
            }
            select id=(id) name="driverId" required[visible] disabled[!visible] {
                option value="" selected[selected.is_none()] { "Pilih sopir…" }
                @for d in drivers {
                    @let taken_other = d.linked_to.as_deref().is_some_and(|n| Some(n) != user_name);
                    @let is_sel = selected == Some(d.id.as_str());
                    option value=(d.id) selected[is_sel] disabled[taken_other] {
                        (d.name)
                        @if !d.phone.is_empty() { " · " (d.phone) }
                        @if let Some(ref who) = d.linked_to {
                            @if Some(who.as_str()) != user_name { " · sudah dipakai " (who) }
                        }
                    }
                }
            }
            @if drivers.is_empty() {
                span class="help" { "Belum ada data sopir. Tambahkan dulu di Operasional → Sopir." }
            }
        }
    }
}

fn render_role_checks(
    id_prefix: &str,
    selected: &[String],
    field_only: bool,
    filterable_by_kind: bool,
) -> Markup {
    html! {
        fieldset class="role-checks" data-role-checks {
            legend class="sr-only" { "Peran" }
            @for &r in ALL_ROLES {
                @let is_field = FIELD_ROLES.contains(&r);
                @let hidden = field_only && !is_field;
                @if !hidden || filterable_by_kind {
                    @let checked = selected.iter().any(|x| x == r);
                    @let input_id = format!("{id_prefix}-{r}");
                    label class=(if hidden { "check is-hidden" } else { "check" }) for=(input_id) data-role-item=(if is_field { "field" } else { "office" }) {
                        input
                            id=(input_id)
                            type="checkbox"
                            name="roles"
                            value=(r)
                            checked[checked]
                            disabled[hidden]
                            data-role-cb=(r);
                        span { (role_label(r)) }
                    }
                }
            }
        }
    }
}

fn render_user_signature(u: &ManagedUser) -> Markup {
    let sig_url = signature_url(u.signature_key.as_deref());
    let file_id = format!("sig-file-{}", u.id);
    html! {
        div class="stack" style="gap:8px" data-sig-widget {
            strong class="small" { "Tanda tangan " (u.name) }
            @if let Some(ref url) = sig_url {
                img src=(url) alt=(format!("Tanda tangan {}", u.name)) style="max-height:64px;max-width:220px;object-fit:contain;background:#fff;border:1px solid #e2e8f0;border-radius:6px;padding:4px";
            } @else {
                span class="small muted" { "Belum ada tanda tangan." }
            }
            div class="seg" {
                button type="button" class="is-on" data-sig-mode="foto" { "Unggah foto" }
                button type="button" data-sig-mode="gambar" { "Gambar" }
            }
            form method="post" action=(format!("/internal/pengguna/{}/ttd", u.id)) class="stack" style="gap:8px" data-submit-lock {
                input type="hidden" name="data" value="" data-sig-data;
                div data-sig-panel="foto" {
                    input id=(file_id) type="file" accept="image/*" aria-label=(format!("Foto tanda tangan {}", u.name)) data-sig-file;
                }
                div class="is-hidden" data-sig-panel="gambar" {
                    canvas class="sig-canvas" aria-label=(format!("Kotak tanda tangan {}", u.name)) data-sig-canvas {}
                }
                img class="is-hidden sig-preview" alt="Pratinjau (latar putih sudah dihapus)" data-sig-preview;
                p class="small text-bahaya is-hidden" style="margin:0" data-sig-err {}
                div style="display:flex;gap:8px;flex-wrap:wrap" {
                    button type="submit" class="btn btn-blue btn-sm" data-pending="Menyimpan…" { "Simpan tanda tangan" }
                    button type="button" class="btn btn-ghost btn-sm is-hidden" data-sig-clear { "Ulangi" }
                }
            }
            @if sig_url.is_some() {
                form method="post" action=(format!("/internal/pengguna/{}/ttd", u.id)) data-submit-lock {
                    input type="hidden" name="hapus" value="1";
                    button type="submit" class="link-btn" data-pending="Menghapus…" { "Hapus tanda tangan" }
                }
            }
        }
    }
}

fn role_how(role: &str) -> &'static str {
    match role {
        "owner" | "web" | "keuangan" | "manajer_qc" | "pimpinan" | "ekspedisi" | "tutup_buku" | "uditch" => "email / user",
        "operasional" => "email / user / HP",
        "gudang" | "sopir" | "mandor" | "satpam" => "HP & PIN",
        "qc" | "absensi" | "qcbeton" => "HP & PIN / user",
        _ => "",
    }
}

const MATRIX_ROWS: &[(&str, &[(&str, &str)])] = &[
    ("Produk, harga, artikel, halaman situs", &[("owner", "ya"), ("web", "ya")]),
    ("Faktur, penerimaan, pembelian, kas, jurnal, laporan keuangan", &[("owner", "ya"), ("keuangan", "ya")]),
    ("Membuat & mengubah pesanan (PO), data pelanggan", &[("owner", "ya"), ("operasional", "ya"), ("keuangan", "lihat"), ("gudang", "lihat")]),
    ("Menjadwalkan surat jalan, armada, sopir, konfirmasi terkirim", &[("owner", "ya"), ("operasional", "ya"), ("keuangan", "lihat"), ("gudang", "lihat")]),
    ("Menandai truk berangkat (barang keluar gudang), tombol Sudah dimuat", &[("owner", "ya"), ("operasional", "ya"), ("gudang", "ya"), ("mandor", "ya"), ("satpam", "ya")]),
    ("Hasil produksi, penyesuaian & saldo awal stok", &[("owner", "ya"), ("gudang", "ya"), ("keuangan", "lihat")]),
    ("Mengisi hasil produksi lapangan (mandor & QC Beton: precast, QC: paving, kantor: keduanya)", &[("owner", "ya"), ("operasional", "ya"), ("mandor", "ya"), ("qc", "ya"), ("qcbeton", "ya")]),
    ("Mencatat barang masuk di gerbang", &[("owner", "ya"), ("operasional", "ya"), ("satpam", "ya")]),
    ("Melihat daftar barang masuk", &[("owner", "ya"), ("operasional", "ya"), ("qc", "ya"), ("satpam", "ya"), ("manajer_qc", "ya"), ("pimpinan", "ya")]),
    ("Uji lumpur pasir: memulai & mengisi hasil", &[("owner", "ya"), ("qc", "ya"), ("satpam", "ya")]),
    ("Melihat hasil uji lumpur pasir", &[("owner", "ya"), ("qc", "ya"), ("manajer_qc", "ya"), ("pimpinan", "ya")]),
    ("QC: mix desain, catatan harian, uji kuat tekan", &[("owner", "ya"), ("operasional", "ya"), ("qc", "ya"), ("manajer_qc", "ya")]),
    ("ACC catatan & uji kuat tekan (tanda tangan Diperiksa)", &[("owner", "ya"), ("manajer_qc", "ya")]),
    ("Tanda tangan Mengetahui pimpinan, nilai harga bahan", &[("owner", "ya"), ("pimpinan", "ya")]),
    ("Nilai mutu bahan (QC) dan kecepatan kirim (kantor)", &[("owner", "ya"), ("operasional", "ya"), ("qc", "ya")]),
    ("Kalender rapat & training (melihat)", &[("owner", "ya"), ("operasional", "ya"), ("qc", "ya"), ("mandor", "ya"), ("manajer_qc", "ya"), ("pimpinan", "ya"), ("qcbeton", "ya")]),
    ("Membuat acara kalender, mengisi hasil rapat, melihat rekap piket", &[("owner", "ya"), ("operasional", "ya")]),
    ("Laporan pimpinan harian/mingguan/bulanan", &[("owner", "ya"), ("pimpinan", "ya")]),
    ("Rekap & form ISO (F-IB)", &[("owner", "ya"), ("operasional", "ya"), ("qc", "ya"), ("mandor", "ya"), ("manajer_qc", "ya"), ("pimpinan", "ya"), ("qcbeton", "ya")]),
    ("Absen piket (wajib bagi satpam & mandor sebelum mencatat)", &[("owner", "ya"), ("mandor", "ya"), ("satpam", "ya")]),
    ("Menyelesaikan PO/pengiriman dari kantor", &[("owner", "ya"), ("operasional", "ya")]),
    ("Keamanan data: log aktivitas & backup", &[("owner", "ya")]),
    ("Rekap Pelanggan: konsumen, impor/ekspor Excel, penilaian pembeli", &[("owner", "ya"), ("operasional", "ya")]),
    ("Stok opname (hitung fisik, selisih jadi penyesuaian stok)", &[("owner", "ya"), ("operasional", "ya"), ("gudang", "ya"), ("qc", "ya"), ("qcbeton", "ya")]),
    ("Cat genteng (konversi natural ke hitam/merah)", &[("owner", "ya"), ("operasional", "ya"), ("gudang", "ya"), ("qc", "ya"), ("mandor", "ya")]),
    ("Spesifikasi & berat produk (kelola)", &[("owner", "ya"), ("operasional", "ya"), ("qc", "ya")]),
    ("Tanda tangan Sekretaris uji lumpur pasir", &[("owner", "ya"), ("operasional", "ya")]),
    ("Melihat stok barang di gudang", &[("owner", "ya"), ("gudang", "ya"), ("operasional", "ya"), ("keuangan", "ya"), ("ekspedisi", "lihat"), ("absensi", "ya"), ("qcbeton", "ya")]),
    ("Melihat posisi truk di peta", &[("owner", "ya"), ("operasional", "ya")]),
    ("Tugas antar sendiri: berangkat, tandai terkirim + foto, bagikan lokasi", &[("sopir", "ya")]),
    ("Melihat harga pokok, nilai persediaan & nilai faktur", &[("owner", "ya"), ("keuangan", "ya")]),
    ("Biaya armada: mencatat pengeluaran mobil (PIC Kendaraan)", &[("owner", "ya"), ("operasional", "ya"), ("keuangan", "ya"), ("ekspedisi", "ya")]),
    ("Melihat hasil & target produksi", &[("owner", "ya"), ("operasional", "ya"), ("gudang", "ya"), ("keuangan", "ya"), ("mandor", "ya"), ("qc", "ya"), ("absensi", "ya"), ("qcbeton", "ya")]),
    ("QC Beton: mix desain & uji mutu beton, waktu terbuang", &[("owner", "ya"), ("operasional", "ya"), ("qcbeton", "ya"), ("manajer_qc", "lihat"), ("pimpinan", "lihat")]),
    ("Tutup buku & buka kembali periode akuntansi (kunci transaksi)", &[("owner", "ya"), ("tutup_buku", "ya")]),
    ("Proyek U-Ditch: Operational U-Ditch, Invoice U-Ditch, Surat Jalan IBN (terpisah dari keuangan IB)", &[("owner", "ya"), ("keuangan", "ya"), ("uditch", "ya")]),
    ("Ekspedisi: biaya armada, invoice angkutan, Dana & Piutang Cepi, kasbon sopir", &[("owner", "ya"), ("keuangan", "ya"), ("ekspedisi", "ya")]),
    ("Mengelola pengguna & peran", &[("owner", "ya")]),
];

pub fn render_pengguna(
    me: &CurrentUser,
    users: &[ManagedUser],
    drivers: &[DriverOption],
    driver_name: &HashMap<String, String>,
    ok: Option<&str>,
    err: Option<&str>,
    secret: Option<&SecretBanner>,
) -> Markup {
    internal_doc(
        "Pengguna & peran",
        html! {
            div class="admin portal-page" {
                header class="portal-bar hexpat" {
                    a href="/internal" class="portal-bar-back" {
                        (icon_back_md()) " Semua aplikasi"
                    }
                    img src="/sopir/_assets/brand/logo-istana-block-putih.webp" alt="Istana Block Purwakarta" width="120" height="36" class="portal-bar-logo";
                    div class="portal-bar-who" {
                        span { (me.name) }
                        form method="post" action="/internal/keluar" {
                            button type="submit" class="portal-out" {
                                (icon_logout_sm()) " Keluar"
                            }
                        }
                    }
                }
                main class="portal-page-main" id="konten" {
                    div class="admin-head" {
                        div {
                            h1 { "Pengguna & peran" }
                            p class="muted" style="margin-top:4px;max-width:760px" {
                                "Staf kantor masuk dengan "
                                b { "email / username & password" }
                                ". Gudang, sopir, dan staf lapangan masuk ke Operasional dengan "
                                b { "nomor HP & PIN 6 angka" }
                                ". Menu dan tombol yang bukan haknya tidak tampil. Satu orang boleh punya beberapa peran."
                            }
                        }
                    }

                    div class="stack" style="gap:16px" {
                        (alert_banner(ok, err))
                        @if let Some(sec) = secret {
                            (render_secret_box(sec))
                        }

                        div class="admin-table" {
                            table {
                                thead {
                                    tr {
                                        th { "Nama" }
                                        th { "Masuk dengan" }
                                        th { "Peran" }
                                        th { "Dibuat" }
                                        th class="num" { "Aksi" }
                                    }
                                }
                                tbody {
                                    @for u in users {
                                        @let is_self = u.id == me.id;
                                        @let has_email = u.email.is_some();
                                        @let has_field = u.roles.iter().any(|r| FIELD_ROLES.contains(&r.as_str()));
                                        @let has_sopir = u.roles.iter().any(|r| r == "sopir");
                                        @let job = job_title_of(&u.roles, &u.job_title);
                                        tr {
                                            td style="font-weight:700" {
                                                (u.name)
                                                @if is_self {
                                                    " "
                                                    span class="badge badge-on" style="margin-left:4px" { "Anda" }
                                                }
                                                div class="small muted" style="font-weight:400" { (job) }
                                            }
                                            td class="small" {
                                                @if let Some(ref email) = u.email {
                                                    div { (email) }
                                                }
                                                @if let Some(ref phone) = u.phone {
                                                    div {
                                                        (format_phone(Some(phone))) " · PIN"
                                                        @if has_email {
                                                            " "
                                                            form method="post" action=(format!("/internal/pengguna/{}/cabut-pin", u.id)) style="display:inline" data-submit-lock {
                                                                button type="submit" class="linklike small" style="margin-left:8px" { "cabut" }
                                                            }
                                                        }
                                                    }
                                                }
                                            }
                                            td {
                                                div class="role-badges" {
                                                    @if u.roles.is_empty() {
                                                        span class="muted small" { "Tanpa akses" }
                                                    } @else {
                                                        @for r in &u.roles {
                                                            span class=(format!("badge role-{r}")) {
                                                                (role_short(r))
                                                                @if r == "sopir" {
                                                                    @if let Some(ref did) = u.driver_id {
                                                                        ": " (driver_name.get(did).map(String::as_str).unwrap_or("?"))
                                                                    }
                                                                }
                                                            }
                                                        }
                                                    }
                                                }
                                                details class="role-edit" style="margin-top:6px" {
                                                    summary {
                                                        "Ubah "
                                                        @if has_email { "username / " }
                                                        "jabatan / peran"
                                                        @if has_email && !is_self { " / password" }
                                                        @if has_field { " / PIN" }
                                                        " / tanda tangan"
                                                    }
                                                    div class="stack" style="gap:14px;padding-top:10px" {
                                                        @if let Some(ref email) = u.email {
                                                            form method="post" action=(format!("/internal/pengguna/{}/login", u.id)) class="inline-form" data-submit-lock {
                                                                div class="field" style="flex:1 1 240px" {
                                                                    label for=(format!("lg{}", u.id)) { "Email atau username" }
                                                                    input id=(format!("lg{}", u.id)) name="email" value=(email) required autocapitalize="none" autocomplete="off" spellcheck="false";
                                                                    span class="help" { "Dipakai untuk masuk. Password & peran tidak berubah." }
                                                                }
                                                                button type="submit" class="btn btn-ghost btn-sm" data-pending="Menyimpan…" { "Simpan username" }
                                                            }
                                                        }
                                                        form method="post" action=(format!("/internal/pengguna/{}/jabatan", u.id)) class="inline-form" data-submit-lock {
                                                            div class="field" style="flex:1 1 200px" {
                                                                label for=(format!("jt{}", u.id)) { "Jabatan (tampil di aplikasi)" }
                                                                input id=(format!("jt{}", u.id)) name="jobTitle" value=(u.job_title) maxlength="80" placeholder="kosong = mengikuti peran";
                                                            }
                                                            div class="field" style="flex:1 1 200px" {
                                                                label for=(format!("st{}", u.id)) { "Jabatan saat tanda tangan" }
                                                                input id=(format!("st{}", u.id)) name="signTitle" value=(u.sign_title) maxlength="80" placeholder="kosong = sama dengan jabatan";
                                                            }
                                                            button type="submit" class="btn btn-ghost btn-sm" data-pending="Menyimpan…" { "Simpan jabatan" }
                                                        }
                                                        form method="post" action=(format!("/internal/pengguna/{}/peran", u.id)) class="stack" style="gap:10px" data-role-form data-submit-lock {
                                                            (render_role_checks(&format!("r{}", u.id), &u.roles, !has_email, false))
                                                            (render_driver_select(&format!("d{}", u.id), drivers, u.driver_id.as_deref(), Some(&u.name), has_sopir))
                                                            @if is_self {
                                                                p class="small muted" { "Peran pemilik tidak bisa dilepas dari akun sendiri." }
                                                            }
                                                            @if !has_email {
                                                                p class="small muted" { "Akun tanpa email/username hanya bisa diberi peran lapangan." }
                                                            }
                                                            div {
                                                                button type="submit" class="btn btn-blue btn-sm" data-pending="Menyimpan…" { "Simpan peran" }
                                                            }
                                                        }
                                                        @if has_email && !is_self {
                                                            form method="post" action=(format!("/internal/pengguna/{}/reset-password", u.id)) class="inline-form" data-submit-lock {
                                                                div class="field" style="flex:1 1 220px" {
                                                                    span class="help" { "Lupa password? Sistem membuat password sementara; saat masuk ia wajib membuat password baru." }
                                                                }
                                                                button type="submit" class="btn btn-ghost btn-sm" data-pending="Membuat…" { "Buat password sementara" }
                                                            }
                                                        }
                                                        @if has_field {
                                                            @let local_phone = u.phone.as_deref().map(|p| if let Some(rest) = p.strip_prefix("62") { format!("0{rest}") } else { p.to_string() }).unwrap_or_default();
                                                            form method="post" action=(format!("/internal/pengguna/{}/pin", u.id)) class="inline-form" data-submit-lock {
                                                                div class="field" style="flex:1 1 180px" {
                                                                    label for=(format!("ph{}", u.id)) { "Nomor HP" }
                                                                    input id=(format!("ph{}", u.id)) name="phone" type="tel" inputmode="tel" value=(local_phone) required;
                                                                }
                                                                div class="field" style="flex:1 1 140px" {
                                                                    label for=(format!("pn{}", u.id)) { @if u.phone.is_some() { "PIN baru" } @else { "PIN" } }
                                                                    input id=(format!("pn{}", u.id)) name="pin" type="text" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" autocomplete="off" class="pin-input pin-sm" placeholder="6 angka" data-pin required;
                                                                }
                                                                button type="submit" class="btn btn-ghost btn-sm" data-pending="Menyimpan…" {
                                                                    @if u.phone.is_some() { "Atur ulang PIN" } @else { "Beri akses HP & PIN" }
                                                                }
                                                            }
                                                        }
                                                        (render_user_signature(u))
                                                    }
                                                }
                                            }
                                            td { (tanggal_panjang(u.created_at)) }
                                            td class="num" {
                                                @if !is_self {
                                                    form method="post" action=(format!("/internal/pengguna/{}/hapus", u.id)) data-confirm=(format!("Hapus akses {}?", u.name)) data-submit-lock {
                                                        button type="submit" class="link-btn" { "Hapus" }
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        // Form Tambah Pengguna (Lapangan / Kantor)
                        form method="post" action="/internal/pengguna/buat" class="form-section" data-new-user-form data-role-form data-submit-lock {
                            h2 { "Tambah pengguna" }
                            fieldset class="kind-pick" {
                                legend class="label" { "Jenis akun" }
                                label class="kind-opt is-on" data-kind-opt="lapangan" {
                                    input type="radio" name="kind" value="lapangan" checked data-new-user-kind;
                                    b { "Lapangan: nomor HP & PIN" }
                                    span { "Gudang, sopir, staf lapangan. Hanya bisa membuka Operasional." }
                                }
                                label class="kind-opt" data-kind-opt="kantor" {
                                    input type="radio" name="kind" value="kantor" data-new-user-kind;
                                    b { "Kantor: email / username & password" }
                                    span { "Super admin, admin situs, keuangan, admin operasional." }
                                }
                            }
                            div class="form-grid" {
                                div class="field full" {
                                    label for="nu-name" { "Nama" }
                                    input id="nu-name" name="name" required placeholder="mis. Yayan (gudang)" data-nu-name;
                                }
                                // Kolom Lapangan (default aktif)
                                div class="field" data-kind-panel="lapangan" {
                                    label for="nu-phone" { "Nomor HP" }
                                    input id="nu-phone" name="phone" type="tel" inputmode="tel" required placeholder="0812 3456 7890";
                                }
                                div class="field" data-kind-panel="lapangan" {
                                    label for="nu-pin" {
                                        "PIN awal "
                                        span class="help" { "6 angka, bukan berurutan" }
                                    }
                                    input id="nu-pin" name="pin" type="text" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" autocomplete="off" class="pin-input pin-sm" placeholder="6 angka" data-pin required;
                                }
                                // Kolom Kantor (sembunyi awal, disabled agar validasi HTML5 hanya cek panel aktif)
                                div class="field is-hidden" data-kind-panel="kantor" {
                                    label for="nu-email" { "Email atau username" }
                                    input id="nu-email" name="email" type="text" inputmode="email" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="mis. rina atau rina@istanablock.com" required disabled;
                                }
                                div class="field is-hidden" data-kind-panel="kantor" {
                                    label for="nu-pass" {
                                        "Password sementara "
                                        span class="help" { "minimal 6 karakter; wajib diganti saat pertama masuk" }
                                    }
                                    div class="pw-wrap" {
                                        input id="nu-pass" name="password" type="password" autocomplete="new-password" autocapitalize="none" autocorrect="off" spellcheck="false" minlength="6" required disabled;
                                        button type="button" class="pw-eye" data-toggle-eye="nu-pass" aria-pressed="false" aria-label="Lihat password" title="Lihat password" {
                                            (maud::PreEscaped(r#"<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>"#))
                                        }
                                    }
                                }
                                div class="field full" {
                                    span class="label" { "Peran" }
                                    (render_role_checks("nu-role", &[], true, true))
                                }
                                (render_driver_select("nu-driver", drivers, None, None, false))
                            }
                            div {
                                button type="submit" class="btn btn-blue" data-pending="Menyimpan…" { "Tambah pengguna" }
                            }
                        }

                        // Matriks Siapa bisa apa (39 baris)
                        section class="admin-table" {
                            table class="perm-matrix" {
                                caption { "Siapa bisa apa" }
                                thead {
                                    tr {
                                        th { "Pekerjaan" }
                                        @for &r in ALL_ROLES {
                                            th { (role_short(r)) }
                                        }
                                    }
                                }
                                tbody {
                                    tr {
                                        td { "Cara masuk" }
                                        @for &r in ALL_ROLES {
                                            td class="small" { (role_how(r)) }
                                        }
                                    }
                                    @for (label, cells) in MATRIX_ROWS {
                                        tr {
                                            td { (label) }
                                            @for &r in ALL_ROLES {
                                                @let val = cells.iter().find(|(k, _)| *k == r).map(|(_, v)| *v);
                                                td {
                                                    @if val == Some("ya") {
                                                        span class="perm-yes" aria-label="ya" { "✓" }
                                                    } @else if val == Some("lihat") {
                                                        span class="perm-view" { "lihat" }
                                                    } @else {
                                                        span class="perm-view" aria-label="tidak" { "–" }
                                                    }
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        },
    )
}
