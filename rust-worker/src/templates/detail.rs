//! Halaman detail surat jalan `/sopir/:id` (paritas 1:1 dengan `src/app/sopir/(app)/[id]/page.tsx` + `DriverActions.tsx`).

use maud::{html, Markup};

use crate::auth::CurrentUser;
use crate::db::driver::DriverTrip;
use crate::domain::format::{format_qty, nav_url, phone_in, tgl, wib_time_from_unix};
use crate::domain::status::{driver_base, driver_next, driver_step_label, is_on_road, MAX_DELIVERY_PROOFS};
use crate::templates::{alert_banner, driver_layout, icon_back, icon_phone, icon_route, status_badge, steps_bar};

fn step_form(id: &str, to: &str, label: &str, hint: Option<&str>, primary: bool) -> Markup {
    let btn_cls = if primary {
        "btn btn-primary btn-block"
    } else {
        "btn btn-ghost btn-block"
    };
    html! {
        form method="post" action=(format!("/sopir/{id}/status")) class="driver-action" data-submit-lock {
            input type="hidden" name="to" value=(to);
            @if let Some(h) = hint {
                p class="small muted" { (h) }
            }
            button type="submit" class=(btn_cls) data-pending="Mencatat…" { (label) }
        }
    }
}

fn proof_gallery(number: &str, keys: &[String]) -> Markup {
    html! {
        div class="dl-proofs" {
            @for (i, k) in keys.iter().enumerate() {
                @let url = format!("/sopir/bukti/{k}");
                a href=(url) target="_blank" rel="noopener" title=(format!("Foto bukti {number} ({})", i + 1)) {
                    img src=(url) alt=(format!("Foto bukti {}", i + 1)) loading="lazy";
                }
            }
        }
    }
}

pub fn render_detail(
    me: &CurrentUser,
    t: &DriverTrip,
    upload_count: usize,
    ok: Option<&str>,
    err: Option<&str>,
) -> Markup {
    let nav = nav_url(&t.maps_url, &t.address, &t.project);
    let site_tel = phone_in(&t.site_contact);
    let cust_tel = phone_in(&t.contact_phone);
    let next = if t.status == "batal" {
        None
    } else {
        driver_next(&t.status, t.loaded_at, t.departed_at, t.arrived_at)
    };
    let base = driver_base(&t.status, t.loaded_at, t.departed_at, t.arrived_at);
    let resume = if t.status == "tertunda" && base != "dijadwalkan" {
        Some(base)
    } else {
        None
    };
    let on_road = is_on_road(&t.status, t.departed_at);
    let combined_note = [t.note.as_str(), t.order_note.as_str()]
        .into_iter()
        .filter(|s| !s.trim().is_empty())
        .collect::<Vec<_>>()
        .join("\n");

    driver_layout(
        me,
        &t.number,
        html! {
            div data-auto-refresh="30" {}
            a href="/sopir" class="login-back" { (icon_back()) " Semua tugas" }
            (alert_banner(ok, err))

            div class="driver-head" {
                h1 { (t.number) }
                p {
                    (status_badge(&t.status))
                    span class="muted" {
                        (tgl(&t.date))
                        @if let Some(ref plate) = t.plate { " · " (plate) }
                    }
                }
            }

            @if t.status == "batal" {
                p class="alert alert-error" { "Surat jalan ini dibatalkan oleh kantor. Anda tidak perlu mengantarnya." }
            } @else {
                (steps_bar(if t.status == "tertunda" { base } else { &t.status }))
            }
            @if t.status == "tertunda" {
                p class="alert alert-warn" {
                    "Tertunda"
                    @if !t.delay_reason.is_empty() { ": " (t.delay_reason) }
                }
            }

            section class="driver-card" {
                h2 { "Antar ke" }
                p class="trip-who" { (t.contact_name) }
                @if !t.project.is_empty() { p { (t.project) } }
                p class="pre" { (if t.address.trim().is_empty() { "Alamat belum diisi. Hubungi admin." } else { &t.address }) }
                @if !t.site_contact.is_empty() {
                    p class="small" { "Kontak lokasi: " (t.site_contact) }
                }
                div class="trip-quick" {
                    @if let Some(ref u) = nav {
                        a href=(u) target="_blank" rel="noopener" class="btn btn-blue btn-sm" { (icon_route()) " Buka peta" }
                    }
                    @if let Some(ref tel) = site_tel {
                        a href=(format!("tel:{tel}")) class="btn btn-ghost btn-sm" { (icon_phone()) " Kontak lokasi" }
                    } @else if let Some(ref tel) = cust_tel {
                        a href=(format!("tel:{tel}")) class="btn btn-ghost btn-sm" { (icon_phone()) " Pelanggan" }
                    }
                }
            }

            section class="driver-card" {
                h2 { "Muatan" }
                ul class="load-lines" {
                    @for l in &t.lines {
                        li {
                            b class="tabular" { (format_qty(l.qty)) " " (l.unit) }
                            span { (l.name) }
                        }
                    }
                }
                @if !combined_note.is_empty() {
                    p class="small pre muted" { (combined_note) }
                }
            }

            @if on_road {
                section class="loc-share" data-loc-share {
                    label class="loc-toggle" {
                        input type="checkbox" checked;
                        span {
                            b { "Bagikan lokasi ke kantor" }
                            small { "Aktif otomatis selama surat jalan dalam perjalanan agar kantor bisa memantau posisi armada." }
                        }
                    }
                    p class="small loc-msg" data-loc-msg { "Menyiapkan GPS…" }
                }
            }

            @if t.status == "terkirim" {
                section class="driver-card" {
                    h2 { "Sudah terkirim" }
                    p {
                        "Diterima oleh "
                        b { (if t.received_by.is_empty() { "–" } else { &t.received_by }) }
                        @if let Some(ts) = t.delivered_at { " · " (wib_time_from_unix(ts)) }
                    }
                    @if !t.proof_keys.is_empty() {
                        (proof_gallery(&t.number, &t.proof_keys))
                    }
                }
            } @else if let Some(n) = next {
                div class="stack" style="gap:14px" {
                    @if let Some(r) = resume {
                        (step_form(
                            &t.id,
                            r,
                            &format!("Lanjutkan: {}", driver_step_label(r)),
                            Some("Kantor mencatat pengiriman ini tertunda. Tekan setelah Anda kembali berjalan."),
                            false,
                        ))
                    }
                    @if n == "dimuat" {
                        (step_form(&t.id, "dimuat", "Sudah dimuat", Some("Tekan setelah semua barang di atas sudah naik ke truk. Tombol berangkat muncul sesudahnya."), true))
                    } @else if n == "berangkat" {
                        (step_form(&t.id, "berangkat", "Berangkat", Some("Tekan saat truk mulai jalan. Lokasi HP dibagikan otomatis ke kantor."), true))
                    } @else if n == "tiba" {
                        (step_form(&t.id, "tiba", "Sudah tiba di lokasi", Some("Tekan saat truk sampai di tujuan."), true))
                        @if upload_count < MAX_DELIVERY_PROOFS {
                            form method="post" action=(format!("/sopir/{}/foto", t.id)) enctype="multipart/form-data" class="driver-action" data-submit-lock {
                                h2 { "Foto saat tiba" }
                                p class="small muted" { "Opsional · barang di lokasi (" (upload_count) "/" (MAX_DELIVERY_PROOFS) " foto)" }
                                div class="field" {
                                    label for="dr-arrive-proof" { "Pilih atau ambil foto" }
                                    input id="dr-arrive-proof" name="proof" type="file" accept="image/*" capture="environment" data-proof-input data-proof-preview="prev-arrive" required;
                                    img id="prev-arrive" class="proof-preview is-hidden" alt="Pratinjau foto";
                                }
                                button type="submit" class="btn btn-ghost btn-block" data-pending="Mengunggah…" { "Unggah foto bukti" }
                            }
                        }
                    } @else if n == "terkirim" {
                        form method="post" action=(format!("/sopir/{}/status", t.id)) enctype="multipart/form-data" class="driver-action" data-submit-lock {
                            input type="hidden" name="to" value="terkirim";
                            h2 { "Barang sudah diterima?" }
                            div class="field" {
                                label for="dr-recv" { "Nama penerima di lokasi" }
                                input id="dr-recv" name="receivedBy" required placeholder="mis. Pak Udin (mandor)" autocomplete="off";
                            }
                            div class="field" {
                                label for="dr-proof" {
                                    @if t.proof_keys.is_empty() { "Foto bukti" } @else { "Foto bukti tambahan" }
                                }
                                p class="small muted" {
                                    @if t.proof_keys.is_empty() {
                                        "Surat jalan yang sudah ditandatangani, atau barang di lokasi"
                                    } @else {
                                        "Sudah ada " (t.proof_keys.len()) " foto · opsional"
                                    }
                                }
                                input id="dr-proof" name="proof" type="file" accept="image/*" capture="environment" data-proof-input data-proof-preview="prev-deliver" required[t.proof_keys.is_empty()];
                                img id="prev-deliver" class="proof-preview is-hidden" alt="Pratinjau foto";
                            }
                            button type="submit" class="btn btn-primary btn-block" data-pending="Mengunggah…" { "Tandai terkirim" }
                        }
                    }
                }
            }

            @if t.status != "terkirim" && t.status != "batal" && !t.proof_keys.is_empty() {
                section class="driver-card" {
                    h2 { "Foto bukti (" (t.proof_keys.len()) ")" }
                    (proof_gallery(&t.number, &t.proof_keys))
                }
            }
        },
    )
}
