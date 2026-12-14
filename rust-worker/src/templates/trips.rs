//! Halaman daftar tugas `/sopir` (paritas 1:1 dengan `src/app/sopir/(app)/page.tsx`).

use maud::{html, Markup};

use crate::auth::CurrentUser;
use crate::db::driver::DriverTrip;
use crate::domain::format::{format_qty, nav_url, phone_in, tgl};
use crate::domain::status::{driver_next, driver_step_label};
use crate::templates::{driver_layout, icon_phone, icon_route, icon_truck, status_badge};

fn render_trip_card(t: &DriverTrip, today: &str) -> Markup {
    let nav = nav_url(&t.maps_url, &t.address, &t.project);
    let tel = phone_in(&t.site_contact).or_else(|| phone_in(&t.contact_phone));
    let next = driver_next(&t.status, t.loaded_at, t.departed_at, t.arrived_at);
    let first_addr = t.address.lines().next().unwrap_or("").trim();
    let where_text = if first_addr.is_empty() { "Alamat belum diisi" } else { first_addr };
    let items_summary = t
        .lines
        .iter()
        .map(|l| format!("{} {} {}", format_qty(l.qty), l.unit, l.name))
        .collect::<Vec<_>>()
        .join(" · ");
    let date_label = if t.date == today {
        "Hari ini".to_string()
    } else {
        tgl(&t.date)
    };
    let card_cls = format!("trip-card is-{}", t.status);
    let href = format!("/sopir/{}", t.id);

    html! {
        article class=(card_cls) {
            a href=(href) class="trip-main" {
                span class="trip-top" {
                    b { (t.number) }
                    " "
                    (status_badge(&t.status))
                    span class="trip-date" { (date_label) }
                }
                span class="trip-who" { (t.contact_name) }
                span class="trip-where" {
                    @if !t.project.is_empty() { (t.project) " · " }
                    (where_text)
                }
                @if !items_summary.is_empty() {
                    span class="trip-items" { (items_summary) }
                }
                @if t.status == "tertunda" && !t.delay_reason.is_empty() {
                    span class="trip-where text-warn" { "Tertunda: " (t.delay_reason) }
                }
                @if let Some(ref plate) = t.plate {
                    span class="trip-plate" { (icon_truck()) " " (plate) }
                }
            }
            @if t.status != "terkirim" {
                div class="trip-quick" {
                    @if let Some(ref u) = nav {
                        a href=(u) target="_blank" rel="noopener" class="btn btn-ghost btn-sm" { (icon_route()) " Peta" }
                    }
                    @if let Some(ref p) = tel {
                        a href=(format!("tel:{p}")) class="btn btn-ghost btn-sm" { (icon_phone()) " Telepon" }
                    }
                    a href=(href) class="btn btn-primary btn-sm" {
                        (next.map(driver_step_label).unwrap_or("Buka"))
                    }
                }
            }
        }
    }
}

pub fn render_trips_empty_driver(me: &CurrentUser) -> Markup {
    driver_layout(
        me,
        "Tugas antar",
        html! {
            div class="driver-empty" {
                h1 { "Halo, " (me.first_name()) }
                p {
                    "Akun Anda belum terhubung ke data sopir, jadi tugas antar belum bisa ditampilkan. Minta admin kantor menghubungkannya di halaman Pengguna & peran."
                }
            }
        },
    )
}

pub fn render_trips(me: &CurrentUser, trips: &[DriverTrip], today: &str) -> Markup {
    let on_road: Vec<&DriverTrip> = trips
        .iter()
        .filter(|t| t.status == "berangkat" || t.status == "tiba" || (t.status == "tertunda" && t.departed_at.is_some()))
        .collect();
    let loaded: Vec<&DriverTrip> = trips
        .iter()
        .filter(|t| t.status == "dimuat" || (t.status == "tertunda" && t.departed_at.is_none() && t.loaded_at.is_some()))
        .collect();
    let todo: Vec<&DriverTrip> = trips
        .iter()
        .filter(|t| {
            (t.status == "dijadwalkan" && t.date.as_str() <= today)
                || (t.status == "tertunda" && t.departed_at.is_none() && t.loaded_at.is_none())
        })
        .collect();
    let later: Vec<&DriverTrip> = trips
        .iter()
        .filter(|t| t.status == "dijadwalkan" && t.date.as_str() > today)
        .collect();
    let done: Vec<&DriverTrip> = trips.iter().filter(|t| t.status == "terkirim").collect();

    driver_layout(
        me,
        "Tugas antar",
        html! {
            div data-auto-refresh="30" {}
            div class="driver-head" {
                h1 { "Tugas antar" }
                p class="muted" { (tgl(today)) " · " (me.name) }
            }
            @if !on_road.is_empty() {
                section class="driver-sec" {
                    h2 { "Sedang diantar" }
                    @for t in &on_road { (render_trip_card(t, today)) }
                }
            }
            @if !loaded.is_empty() {
                section class="driver-sec" {
                    h2 { "Sudah dimuat, siap berangkat" }
                    @for t in &loaded { (render_trip_card(t, today)) }
                }
            }
            section class="driver-sec" {
                h2 { "Jadwal hari ini" }
                @for t in &todo { (render_trip_card(t, today)) }
                @if todo.is_empty() {
                    p class="muted small" { "Tidak ada muatan yang dijadwalkan untuk Anda hari ini." }
                }
            }
            @if !later.is_empty() {
                section class="driver-sec" {
                    h2 { "Berikutnya" }
                    @for t in &later { (render_trip_card(t, today)) }
                }
            }
            @if !done.is_empty() {
                section class="driver-sec" {
                    h2 { "Sudah terkirim" }
                    @for t in &done { (render_trip_card(t, today)) }
                }
            }
        },
    )
}
