//! Template HTML SSR memakai `maud` (paritas 1:1 dengan layout, logo, dan `Icon.tsx` Next.js).

pub mod account;
pub mod detail;
pub mod kiriman;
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
                meta name="theme-color" content="#0E2A6B";
                meta name="apple-mobile-web-app-capable" content="yes";
                meta name="apple-mobile-web-app-title" content="Sopir IB";
                meta name="apple-mobile-web-app-status-bar-style" content="black-translucent";
                link rel="manifest" href="/manifest-sopir.webmanifest";
                link rel="icon" href="/icon-192.png";
                link rel="apple-touch-icon" href="/icon-192.png";
                title { (title) " | Istana Block Purwakarta" }
                link rel="preload" href="/sopir/_assets/fonts/poppins-latin-700-normal.woff2" as="font" type="font/woff2" crossorigin;
                link rel="preload" href="/sopir/_assets/fonts/plus-jakarta-sans-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin;
                link rel="preload" href="/sopir/_assets/fonts/plus-jakarta-sans-latin-600-normal.woff2" as="font" type="font/woff2" crossorigin;
                link rel="stylesheet" href="/sopir/_assets/sopir.css?v=4";
            }
            body {
                (body)
                script defer src="/sopir/_assets/sopir.js?v=4" {}
            }
        }
    }
}

pub fn kiriman_doc(title: &str, has_map: bool, body: Markup) -> Markup {
    html! {
        (DOCTYPE)
        html lang="id" {
            head {
                meta charset="utf-8";
                meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover";
                meta name="robots" content="noindex, nofollow";
                meta name="theme-color" content="#0E2A6B";
                title { (title) " | Istana Block Purwakarta" }
                link rel="preload" href="/sopir/_assets/fonts/poppins-latin-700-normal.woff2" as="font" type="font/woff2" crossorigin;
                link rel="preload" href="/sopir/_assets/fonts/plus-jakarta-sans-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin;
                link rel="preload" href="/sopir/_assets/fonts/plus-jakarta-sans-latin-600-normal.woff2" as="font" type="font/woff2" crossorigin;
                link rel="stylesheet" href="/sopir/_assets/sopir.css?v=4";
                @if has_map {
                    link rel="stylesheet" href="/kiriman/_assets/leaflet/leaflet.css";
                }
            }
            body {
                (body)
                @if has_map {
                    script defer src="/kiriman/_assets/leaflet/leaflet.js" {}
                }
                script defer src="/sopir/_assets/sopir.js?v=4" {}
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
                        img src="/sopir/_assets/brand/logo-istana-block-putih.webp" alt="Istana Block" width="112" height="34";
                    }
                    nav class="driver-nav" aria-label="Menu sopir" {
                        a href="/internal" title="Kembali ke semua aplikasi" {
                            (icon_svg("M15 5l-7 7 7 7", 16))
                            " "
                            span { "Aplikasi" }
                        }
                        @if can(&me.roles, "lihat_ops") {
                            a href="/operasional" {
                                (icon_svg("M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z", 18))
                                " "
                                span { "Operasional" }
                            }
                        }
                        a href="/sopir/akun" {
                            (icon_svg("M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c.8-3.6 3.8-5.5 7.5-5.5s6.7 1.9 7.5 5.5", 18))
                            " "
                            span { (me.first_name()) }
                        }
                        form method="post" action="/sopir/keluar" {
                            button type="submit" {
                                (icon_svg("M14 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 16l4-4-4-4M14 12H4", 18))
                                " Keluar"
                            }
                        }
                    }
                }
                main class="driver-main" id="konten" {
                    div data-install-app data-scope="/sopir" data-label="Pasang aplikasi Sopir" data-compact="1" {}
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

/* ---------------------------------------------------------------- Exact Icon.tsx SVG Paths */

pub fn icon_svg(d: &str, size: u16) -> Markup {
    PreEscaped(format!(
        r#"<svg class="icon" width="{size}" height="{size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="{d}"/></svg>"#
    ))
}

pub fn icon_back() -> Markup {
    icon_svg("M15 5l-7 7 7 7", 16)
}

pub fn icon_truck() -> Markup {
    icon_svg("M2.5 6h11v10h-11zM13.5 9.5h4l3 3.5V16h-7M6.5 18.5a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6zM17 18.5a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6z", 16)
}

pub fn icon_route() -> Markup {
    icon_svg("M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 17h7.5a3 3 0 0 0 0-6h-7a3 3 0 0 1 0-6H16", 16)
}

pub fn icon_route_lg() -> Markup {
    icon_svg("M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 17h7.5a3 3 0 0 0 0-6h-7a3 3 0 0 1 0-6H16", 26)
}

pub fn icon_phone() -> Markup {
    icon_svg("M8 2.8h8a1 1 0 0 1 1 1v16.4a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V3.8a1 1 0 0 1 1-1zM11 18h2", 16)
}

pub fn icon_phone_tab() -> Markup {
    icon_svg("M8 2.8h8a1 1 0 0 1 1 1v16.4a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V3.8a1 1 0 0 1 1-1zM11 18h2", 18)
}

pub fn icon_mail_tab() -> Markup {
    icon_svg("M3.5 6h17v12h-17zM4 6.5l8 6 8-6", 18)
}

pub fn icon_info() -> Markup {
    icon_svg("M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v6M12 7.5h.01", 16)
}

pub fn icon_camera() -> Markup {
    PreEscaped(
        r#"<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l1.5-2.5h7L17 8h3v11H4zM12 16.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>"#
            .to_string(),
    )
}

/// Paritas 1:1 dengan `src/components/ui/PasswordInput.tsx`.
pub fn password_input(
    id: &str,
    name: &str,
    autocomplete: &str,
    minlength: Option<&str>,
    required: bool,
) -> Markup {
    html! {
        div class="pw-wrap" {
            input
                id=(id)
                name=(name)
                type="password"
                autocomplete=(autocomplete)
                autocapitalize="none"
                autocorrect="off"
                spellcheck="false"
                minlength=[minlength]
                required[required];
            button
                type="button"
                class="pw-eye"
                data-toggle-eye=(id)
                aria-pressed="false"
                aria-label="Lihat password"
                title="Lihat password" {
                (PreEscaped(
                    r#"<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>"#
                ))
            }
        }
    }
}
