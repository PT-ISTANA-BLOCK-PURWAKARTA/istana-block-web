//! Template HTML SSR memakai `maud` (auto-escaping compile-time, zero runtime parser).

pub mod account;
pub mod detail;
pub mod login;
pub mod trips;

use maud::{html, Markup, PreEscaped, DOCTYPE};

use crate::auth::CurrentUser;
use crate::domain::roles::can;
use crate::domain::status::{flow_index, status_label, status_tone, step_short_label, FLOW_STEPS};

pub fn base_doc(title: &str, body: Markup) -> Markup {
    html! {
        (DOCTYPE)
        html lang="id" {
            head {
                meta charset="utf-8";
                meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover";
                meta name="robots" content="noindex, nofollow";
                meta name="theme-color" content="#0e2a6b";
                title { (title) " · Istana Block" }
                link rel="stylesheet" href="/sopir/_assets/sopir.css";
            }
            body {
                (body)
                script defer src="/sopir/_assets/sopir.js" {}
            }
        }
    }
}

pub fn driver_layout(me: &CurrentUser, title: &str, content: Markup) -> Markup {
    base_doc(
        &format!("{title} · Sopir"),
        html! {
            div class="admin driver" {
                header class="driver-bar hexpat" {
                    a href="/sopir" class="driver-brand" {
                        (icon_logo_mark())
                        span { "Istana Block" }
                    }
                    nav class="driver-nav" aria-label="Menu sopir" {
                        a href="/internal" title="Kembali ke semua aplikasi" {
                            (icon_back())
                            span { "Aplikasi" }
                        }
                        @if can(&me.roles, "lihat_ops") {
                            a href="/operasional" {
                                (icon_home())
                                span { "Operasional" }
                            }
                        }
                        a href="/sopir/akun" {
                            (icon_user())
                            span { (me.first_name()) }
                        }
                        form method="post" action="/sopir/keluar" {
                            button type="submit" {
                                (icon_logout())
                                " Keluar"
                            }
                        }
                    }
                }
                main class="driver-main" id="konten" {
                    (content)
                }
            }
        },
    )
}

pub fn status_badge(s: &str) -> Markup {
    let cls = format!("badge {}", status_tone(s));
    html! { span class=(cls) { (status_label(s)) } }
}

pub fn steps_bar(status: &str) -> Markup {
    let at = flow_index(status);
    html! {
        ol class="dl-steps" aria-label="Progres pengiriman" {
            @for (i, &step) in FLOW_STEPS.iter().enumerate() {
                @let is_done = at.map(|a| i < a || (i == a && step == "terkirim")).unwrap_or(false);
                @let is_now = at == Some(i) && !is_done;
                @let li_cls = if is_done { "is-done" } else if is_now { "is-now" } else { "" };
                li class=(li_cls) aria-current=[if at == Some(i) { Some("step") } else { None }] {
                    span class="dl-dot" aria-hidden="true" {
                        @if is_done { "✓" } @else { (i + 1) }
                    }
                    span class="dl-lbl" { (step_short_label(step)) }
                }
            }
        }
    }
}

pub fn alert_banner(ok: Option<&str>, err: Option<&str>) -> Markup {
    html! {
        @if let Some(msg) = ok.filter(|s| !s.is_empty()) {
            @let clean = msg.strip_prefix('~').unwrap_or(msg);
            p class="alert alert-ok" role="status" { (clean) }
        }
        @if let Some(msg) = err.filter(|s| !s.is_empty()) {
            p class="alert alert-error" role="alert" { (msg) }
        }
    }
}

/* ---------------------------------------------------------------- Inline SVG Icons */

pub fn icon_logo_mark() -> Markup {
    PreEscaped(
        r##"<svg width="28" height="32" viewBox="0 0 40 46" fill="none" aria-hidden="true"><path d="M20 2L38 12.5V33.5L20 44L2 33.5V12.5L20 2Z" stroke="#fff" stroke-width="2.4" fill="#254186"/><path d="M11 28L13.5 17L20 22L26.5 17L29 28H11Z" fill="#fff"/><circle cx="20" cy="14" r="2.2" fill="#fe5722"/></svg>"##
            .to_string(),
    )
}

pub fn icon_back() -> Markup {
    PreEscaped(r#"<svg class="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>"#.to_string())
}

pub fn icon_home() -> Markup {
    PreEscaped(r#"<svg class="icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>"#.to_string())
}

pub fn icon_user() -> Markup {
    PreEscaped(r#"<svg class="icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 20c1.6-4 5-6 8-6s6.4 2 8 6"/></svg>"#.to_string())
}

pub fn icon_logout() -> Markup {
    PreEscaped(r#"<svg class="icon" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/></svg>"#.to_string())
}

pub fn icon_truck() -> Markup {
    PreEscaped(r#"<svg class="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1" y="4" width="15" height="12" rx="1"/><path d="M16 8h4l3 4v4h-7V8z"/><circle cx="6" cy="18" r="2"/><circle cx="19" cy="18" r="2"/></svg>"#.to_string())
}

pub fn icon_route() -> Markup {
    PreEscaped(r#"<svg class="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/></svg>"#.to_string())
}

pub fn icon_phone() -> Markup {
    PreEscaped(r#"<svg class="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.8 19.8 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.58 2.81.7A2 2 0 0 1 22 16.92z"/></svg>"#.to_string())
}

pub fn icon_mail() -> Markup {
    PreEscaped(r#"<svg class="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M22 6l-10 7L2 6"/></svg>"#.to_string())
}

pub fn icon_info() -> Markup {
    PreEscaped(r#"<svg class="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>"#.to_string())
}
