//! Halaman `/sopir/masuk` (paritas pixel-per-pixel dengan `LoginScreen` + `OpsLogin` + `SubmitButton`).

use maud::{html, Markup};

use crate::templates::{base_doc, icon_back, icon_info, icon_mail_tab, icon_phone_tab, icon_route_lg};

pub struct LoginPageData<'a> {
    pub next: &'a str,
    pub tab: &'a str, // "pin" | "email"
    pub error: Option<&'a str>,
    pub warn: Option<&'a str>,
    pub phone_val: &'a str,
    pub email_val: &'a str,
}

pub fn render_login(d: &LoginPageData<'_>) -> Markup {
    let is_email = d.tab == "email";
    base_doc(
        "Masuk · Sopir",
        html! {
            main class="login-wrap hexpat-light" {
                div class="login-card" {
                    a href="/internal" class="login-back" {
                        (icon_back()) " Pilih aplikasi lain"
                    }
                    div class="login-app" {
                        span class="app-mark app-sopir" aria-hidden="true" { (icon_route_lg()) }
                        div {
                            span class="login-kicker" { "Istana Block" }
                            h1 { "Sopir" }
                        }
                    }
                    p class="muted small" {
                        "Tugas antar, peta tujuan, telepon penerima, konfirmasi muat & terkirim."
                    }
                    @if let Some(w) = d.warn.filter(|s| !s.is_empty()) {
                        p class="alert alert-warn" role="alert" { (w) }
                    }
                    @if let Some(e) = d.error.filter(|s| !s.is_empty()) {
                        p class="alert alert-error" role="alert" { (e) }
                    }

                    div class="login-tabs" role="tablist" aria-label="Cara masuk" data-login-tabs {
                        button type="button" role="tab" data-tab="pin" aria-selected=(if !is_email { "true" } else { "false" }) {
                            (icon_phone_tab()) " Nomor HP & PIN"
                        }
                        button type="button" role="tab" data-tab="email" aria-selected=(if is_email { "true" } else { "false" }) {
                            (icon_mail_tab()) " Email / Username"
                        }
                    }

                    // Tab PIN
                    form method="post" action="/sopir/masuk" class=(if is_email { "stack login-form is-hidden" } else { "stack login-form" }) data-tab-panel="pin" data-submit-lock {
                        input type="hidden" name="mode" value="pin";
                        input type="hidden" name="next" value=(d.next);
                        div class="field" {
                            label for="phone" { "Nomor HP" }
                            input id="phone" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="0812 3456 7890" value=(d.phone_val) required autofocus[!is_email];
                        }
                        div class="field" {
                            label for="pin" { "PIN 6 angka" }
                            div class="pin-wrap" {
                                input id="pin" name="pin" class="pin-input" type="password" inputmode="numeric" autocomplete="current-password" pattern="[0-9]{6}" minlength="6" maxlength="6" data-pin required;
                                button type="button" class="pin-toggle" data-toggle-secret="pin" aria-pressed="false" { "Lihat" }
                            }
                        }
                        button type="submit" class="btn btn-blue" data-pending="Memeriksa…" { "Masuk" }
                        p class="small muted login-help" {
                            (icon_info()) " Lupa PIN atau nomor berganti? Minta admin kantor mengatur ulang PIN Anda."
                        }
                    }

                    // Tab Email/Username
                    form method="post" action="/sopir/masuk" class=(if !is_email { "stack login-form is-hidden" } else { "stack login-form" }) data-tab-panel="email" data-submit-lock {
                        input type="hidden" name="mode" value="email";
                        input type="hidden" name="next" value=(d.next);
                        div class="field" {
                            label for="email" { "Email atau username" }
                            input id="email" name="email" type="text" inputmode="email" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="username" placeholder="nama@istanablock.com atau username" value=(d.email_val) required autofocus[is_email];
                        }
                        div class="field" {
                            label for="password" { "Password" }
                            div class="pin-wrap" {
                                input id="password" name="password" type="password" autocomplete="current-password" required;
                                button type="button" class="pin-toggle" data-toggle-secret="password" aria-pressed="false" { "Lihat" }
                            }
                        }
                        button type="submit" class="btn btn-blue" data-pending="Memeriksa…" { "Masuk" }
                        p class="small muted login-help" {
                            "Untuk pemilik dan admin kantor yang punya akun email atau username."
                        }
                    }
                }
            }
        },
    )
}
