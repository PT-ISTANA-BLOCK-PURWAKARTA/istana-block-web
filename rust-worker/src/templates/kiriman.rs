//! Halaman lacak pengiriman publik `/kiriman/:token` (paritas 1:1 dengan `src/app/kiriman/[token]/page.tsx`).

use maud::{html, Markup};

use crate::db::kiriman::TrackData;
use crate::domain::format::{ago_id, format_qty, tgl, to_wa_number, wib_short_datetime};
use crate::domain::status::status_label;
use crate::templates::{kiriman_doc, steps_bar};

fn headline(status: &str) -> &str {
    match status {
        "dijadwalkan" => "Pengiriman sudah dijadwalkan",
        "dimuat" => "Barang sudah dimuat, menunggu berangkat",
        "berangkat" => "Truk sedang dalam perjalanan",
        "tiba" => "Truk sudah tiba di lokasi",
        "tertunda" => "Pengiriman tertunda",
        "terkirim" => "Barang sudah diterima",
        "batal" => "Pengiriman dibatalkan",
        other => status_label(other),
    }
}

pub fn render_kiriman(t: &TrackData, token: &str, now_secs: i64) -> Markup {
    let step_status = if t.status == "tertunda" {
        if t.arrived_at.is_some() {
            "tiba"
        } else if t.departed_at.is_some() {
            "berangkat"
        } else if t.loaded_at.is_some() {
            "dimuat"
        } else {
            "dijadwalkan"
        }
    } else {
        t.status.as_str()
    };

    let driver_wa = t
        .driver
        .as_ref()
        .map(|d| to_wa_number(&d.phone))
        .unwrap_or_default();
    let driver_tel: String = t
        .driver
        .as_ref()
        .map(|d| {
            d.phone
                .chars()
                .filter(|c| c.is_ascii_digit() || *c == '+')
                .collect()
        })
        .unwrap_or_default();
    let office_wa = to_wa_number(&t.office_whatsapp);

    let first_addr = t.address.lines().next().unwrap_or("").trim();
    let dest_parts: Vec<&str> = [t.project.trim(), first_addr]
        .into_iter()
        .filter(|s| !s.is_empty())
        .collect();
    let dest_label = if dest_parts.is_empty() {
        "Diambil sendiri".to_string()
    } else {
        dest_parts.join(" · ")
    };

    let times: Vec<(&str, String)> = [
        ("Dimuat", t.loaded_at),
        ("Berangkat", t.departed_at),
        ("Tiba", t.arrived_at),
        ("Selesai", t.delivered_at),
    ]
    .into_iter()
    .filter_map(|(k, v)| v.map(|ts| (k, wib_short_datetime(ts))))
    .collect();

    let show_map = (t.position.is_some() || t.dest.is_some())
        && t.status != "batal"
        && t.status != "terkirim";
    let show_maps_link = !show_map
        && (t.maps_url.starts_with("http://") || t.maps_url.starts_with("https://"))
        && t.status != "batal"
        && t.status != "terkirim";
    let plate_label = t
        .vehicle
        .as_ref()
        .map(|v| v.plate.as_str())
        .unwrap_or("Truk");

    kiriman_doc(
        "Lacak pengiriman",
        show_map,
        html! {
            div class="kr" {
                div data-auto-refresh="30" {}
                header class="kr-head" {
                    img src="/sopir/_assets/brand/logo-istana-block-putih.webp" alt="Istana Block Purwakarta" width="112" height="34";
                    span { "Lacak pengiriman" }
                }
                main class="kr-wrap" {
                    section class="kr-card" {
                        p class="kr-sub" { "Surat jalan " (t.number) }
                        h1 { (headline(&t.status)) }
                        @if t.status == "batal" {
                            p class="kr-bad" { "Pengiriman ini dibatalkan. Hubungi kami bila ada pertanyaan." }
                        } @else {
                            (steps_bar(step_status))
                        }
                        @if t.status == "tertunda" {
                            p class="kr-warn" {
                                "Tertunda"
                                @if !t.delay_reason.is_empty() { ": " (t.delay_reason) }
                                ". Kami akan melanjutkan secepatnya."
                            }
                        }
                        @if t.status == "terkirim" {
                            p class="kr-ok" {
                                "Diterima"
                                @if !t.received_by.is_empty() { " oleh " (t.received_by) }
                                @if let Some(ts) = t.delivered_at { " · " (wib_short_datetime(ts)) }
                                ". Terima kasih."
                            }
                        }
                    }

                    section class="kr-card" {
                        h2 { "Muatan" }
                        ul class="kr-lines" {
                            @for l in &t.items {
                                li {
                                    b { (format_qty(l.qty)) " " (l.unit) }
                                    span { (l.name) }
                                }
                            }
                        }
                        dl class="kr-times" {
                            dt { "Untuk" }
                            dd { (t.contact_name) }
                            dt { "Tujuan" }
                            dd { (dest_label) }
                            dt { "Jadwal" }
                            dd { (tgl(&t.date)) }
                        }
                    }

                    @if t.driver.is_some() || t.vehicle.is_some() {
                        section class="kr-card" {
                            h2 { "Sopir & kendaraan" }
                            dl class="kr-times" {
                                @if let Some(ref d) = t.driver {
                                    dt { "Sopir" }
                                    dd { (d.name) }
                                }
                                @if let Some(ref v) = t.vehicle {
                                    dt { "Kendaraan" }
                                    dd {
                                        (v.plate)
                                        @if !v.name.is_empty() { " · " (v.name) }
                                    }
                                }
                            }
                            @if !driver_tel.is_empty() && t.status != "terkirim" && t.status != "batal" {
                                div class="kr-actions" {
                                    a class="kr-btn" href=(format!("tel:{driver_tel}")) { "Telepon sopir" }
                                    @if !driver_wa.is_empty() {
                                        a class="kr-btn" href=(format!("https://wa.me/{driver_wa}")) target="_blank" rel="noopener noreferrer" { "WhatsApp sopir" }
                                    }
                                }
                            }
                        }
                    }

                    @if !times.is_empty() {
                        section class="kr-card" {
                            h2 { "Waktu" }
                            dl class="kr-times" {
                                @for (k, v) in &times {
                                    dt { (k) }
                                    dd { (v) }
                                }
                            }
                        }
                    }

                    @if show_map {
                        section class="kr-card" {
                            h2 { "Posisi truk" }
                            div
                                class="tk-map"
                                role="img"
                                aria-label="Peta posisi truk dan tujuan"
                                data-track-map
                                data-lat=[t.position.as_ref().map(|p| p.lat.to_string())]
                                data-lng=[t.position.as_ref().map(|p| p.lng.to_string())]
                                data-dest-lat=[t.dest.map(|d| d.0.to_string())]
                                data-dest-lng=[t.dest.map(|d| d.1.to_string())]
                                data-plate=(plate_label) {}
                            p class="kr-sub" {
                                @if let Some(ref p) = t.position {
                                    "Posisi terakhir " (ago_id(p.at, now_secs)) ". "
                                    a href=(format!("https://www.google.com/maps?q={},{}", p.lat, p.lng)) target="_blank" rel="noopener noreferrer" { "Buka di Google Maps" }
                                } @else {
                                    "Posisi truk belum tersedia."
                                }
                            }
                        }
                    }

                    @if show_maps_link {
                        section class="kr-card" {
                            h2 { "Lokasi tujuan" }
                            div class="kr-actions" {
                                a class="kr-btn" href=(t.maps_url) target="_blank" rel="noopener noreferrer" { "Buka peta tujuan" }
                            }
                        }
                    }

                    @if t.proof_count > 0 {
                        section class="kr-card" {
                            h2 { "Foto bukti" }
                            div class="kr-photos" data-lightbox-gallery {
                                @for i in 0..t.proof_count {
                                    @let src = format!("/kiriman/{token}/foto/{i}");
                                    @let alt = format!("Foto bukti {}", i + 1);
                                    @let cap = format!("Foto bukti pengiriman {}", i + 1);
                                    button
                                        type="button"
                                        class="ib-thumb-btn"
                                        data-lb-src=(src)
                                        data-lb-alt=(alt)
                                        data-lb-caption=(cap)
                                        aria-label=(format!("{alt} — klik untuk perbesar")) {
                                        img src=(src) alt=(alt) loading="lazy" decoding="async";
                                    }
                                }
                            }
                        }
                    }

                    p class="kr-foot" {
                        "Halaman ini diperbarui otomatis tiap 30 detik."
                        @if !office_wa.is_empty() {
                            " Ada pertanyaan? "
                            a href=(format!("https://wa.me/{office_wa}")) target="_blank" rel="noopener noreferrer" { "Hubungi kantor kami" }
                            "."
                        }
                    }
                }
            }
        },
    )
}

pub fn render_kiriman_not_found() -> Markup {
    kiriman_doc(
        "Tautan tidak ditemukan",
        false,
        html! {
            div class="kr" {
                header class="kr-head" {
                    img src="/sopir/_assets/brand/logo-istana-block-putih.webp" alt="Istana Block Purwakarta" width="112" height="34";
                    span { "Lacak pengiriman" }
                }
                main class="kr-wrap" {
                    section class="kr-card" {
                        h1 { "Tautan pengiriman tidak ditemukan" }
                        p class="kr-sub" { "Periksa kembali tautan yang dikirimkan oleh admin Istana Block Purwakarta." }
                    }
                }
            }
        },
    )
}
