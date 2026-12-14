//! Halaman `/sopir/akun` (profil, push info, ganti PIN/password).

use maud::{html, Markup};

use crate::auth::CurrentUser;
use crate::domain::roles::Via;
use crate::templates::{alert_banner, driver_layout};

pub fn render_account(me: &CurrentUser, ok: Option<&str>, err: Option<&str>) -> Markup {
    driver_layout(
        me,
        "Akun saya",
        html! {
            div class="driver-head" {
                h1 { "Akun saya" }
                p class="muted" { (me.handle()) }
            }
            (alert_banner(ok, err))

            div class="stack" style="gap:16px" {
                form method="post" action="/sopir/akun/profil" class="form-section" data-submit-lock {
                    h2 { "Profil" }
                    div class="field" {
                        label for="pf-name" { "Nama tampilan" }
                        input id="pf-name" name="name" value=(me.name) minlength="2" maxlength="80" required;
                    }
                    div {
                        button type="submit" class="btn btn-primary" data-pending="Menyimpan…" { "Simpan nama" }
                    }
                }

                section class="form-section" data-push-toggle {
                    h2 { "Notifikasi perangkat" }
                    p class="small muted" { "Aktifkan agar tugas baru dan perubahan muatan langsung muncul di HP ini." }
                    p class="small muted" data-push-status { "Memeriksa dukungan notifikasi…" }
                }

                @if me.via == Via::Pin {
                    form method="post" action="/sopir/akun/pin" class="form-section" data-submit-lock {
                        h2 { "Ganti PIN" }
                        p class="small muted" { "PIN 6 angka. Hindari tanggal lahir, angka sama semua, atau angka berurutan." }
                        div class="field" {
                            label for="pin-cur" { "PIN saat ini" }
                            input id="pin-cur" name="current" type="password" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" class="pin-input pin-sm" autocomplete="current-password" data-pin required;
                        }
                        div class="form-grid" {
                            div class="field" {
                                label for="pin-new" { "PIN baru" }
                                input id="pin-new" name="next" type="password" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" class="pin-input pin-sm" autocomplete="new-password" data-pin required;
                            }
                            div class="field" {
                                label for="pin-conf" { "Ulangi PIN baru" }
                                input id="pin-conf" name="confirm" type="password" inputmode="numeric" pattern="[0-9]{6}" minlength="6" maxlength="6" class="pin-input pin-sm" autocomplete="new-password" data-pin required;
                            }
                        }
                        div {
                            button type="submit" class="btn btn-primary" data-pending="Menyimpan…" { "Ganti PIN" }
                        }
                    }
                } @else {
                    form method="post" action="/sopir/akun/password" class="form-section" data-submit-lock {
                        h2 { "Ganti password" }
                        div class="field" {
                            label for="pw-cur" { "Password saat ini" }
                            input id="pw-cur" name="current" type="password" autocomplete="current-password" required;
                        }
                        div class="form-grid" {
                            div class="field" {
                                label for="pw-new" { "Password baru" }
                                input id="pw-new" name="next" type="password" autocomplete="new-password" minlength="6" required;
                            }
                            div class="field" {
                                label for="pw-conf" { "Ulangi password baru" }
                                input id="pw-conf" name="confirm" type="password" autocomplete="new-password" minlength="6" required;
                            }
                        }
                        div {
                            button type="submit" class="btn btn-primary" data-pending="Menyimpan…" { "Ganti password" }
                        }
                    }
                }
            }
        },
    )
}
