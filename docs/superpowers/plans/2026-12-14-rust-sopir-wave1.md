# Wave 1 Implementation Plan: `rust-worker` (`/sopir` + Auth PIN/JWT)

**Spec:** [2026-12-14-rust-sopir-wave1-design.md](../specs/2026-12-14-rust-sopir-wave1-design.md)  
**Worktree:** `istana-block-web-rust-wave1` (branch `feat/rust-sopir-wave1`)  
**Build Environment:** WSL Debian 13 (`CARGO_TARGET_DIR=~/ibw/rust-target`, Node v22 via `~/.nvm`)

---

## Task 1: Pasang Toolchain Rust + WASM di WSL
- Pasang `rustup` (stable), tambah target `wasm32-unknown-unknown`, pasang `worker-build`.
- Pastikan `rustc --version`, `cargo --version`, `rustup target list --installed`, `worker-build --version`, dan `wrangler --version` sukses.

## Task 2: Scaffold `rust-worker/` & Konfigurasi Wrangler
- Buat `rust-worker/Cargo.toml` dengan profil release hemat ukuran (`opt-level = "s"`, `lto = true`, `codegen-units = 1`, `strip = true`) dan `rust-worker/wrangler.jsonc` (binding `DB`, `MEDIA`, local vars).
- Tambahkan `rust-worker/.dev.vars.example` (dan pastikan `.dev.vars` + `target/` di-gitignore).

## Task 3: Domain Logic & Crypto (TDD dengan `cargo test`)
- Implementasikan `domain::{roles, status, prices, uditch_set, tracking, format}` dengan unit test paritas penuh terhadap TypeScript SSOT.
- Implementasikan `auth::{crypto, cookie}` (PBKDF2-SHA256 dual backend: WebCrypto pada `wasm32`, `pbkdf2`+`hmac`+`sha2` pada host test; HS256 JWT; constant-time compare).
- Jalankan skrip cross-verify Node.js (`src/lib/password.ts` & `jose`) ↔ `cargo test` untuk memastikan 100% kompatibilitas token & hash.

## Task 4: Lapisan D1 & R2 (`db/*`, `auth/mod.rs`, `media.rs`)
- Implementasikan auth middleware D1 (`current_user`, `require_module`, `login_attempts` rate limit).
- Implementasikan `db::driver` (`driver_trips`, `delivery_items`, `delivery_proof_keys`, `proof_row_count`).
- Implementasikan `db::delivery` (`transition_driver_status` + `unpost_delivery_ops` + `post_delivery_ops` + Set U-Ditch + `refresh_order_status` + `ops_delivery_history` + `ops_notifications` + `ops_activity_logs` + `upload_delivery_proof`).
- Implementasikan `db::tracking` (`active_trip_of_driver`, `record_fixes`) dan `media` (R2 put/get/delete + validasi MIME/5MB).

## Task 5: SSR Templates (`maud`), CSS & Thin Vanilla JS, dan HTTP Routes
- Ekstrak CSS mandiri `assets/sopir.css` dari `globals.css` + `panel.css` + `delivery.css` (identitas warna & tipografi Istana Block) dan `assets/sopir.js` (GPS `watchPosition`, preview foto, anti double-submit, PushToggle).
- Implementasikan `templates::{mod, login, trips, detail, account}` dan `routes::{assets, auth, sopir, account, media, tracking}` + `src/lib.rs`.

## Task 6: Verifikasi 5 Lapis End-to-End
1. `cargo test` semua lulus.
2. `worker-build --release` lulus dan ukuran `.wasm` < 1 MB.
3. Migrasi 43 `drizzle/*.sql` ke D1 lokal + seed skenario uji, jalankan `wrangler dev` lokal di WSL.
4. Jalankan uji E2E live di Chromium (`agent-browser` viewport mobile 390×844) untuk seluruh alur sopir + tangkap bukti screenshot + verifikasi tabel D1 (stok, jurnal HPP, GPS, history, status order, redaksi harga).
5. Verifikasi interoperabilitas cookie `ib_session` Rust ↔ Node/`jose`.

## Task 7: Commit Bersih & Update Obsidian
- Commit hasil terverifikasi di branch `feat/rust-sopir-wave1` (tanpa push/deploy produksi).
- Catat progres & keputusan arsitektur di Obsidian vault (`04 - Zettelkasten/`, `06 - MOCs/🧠 Memori Claude.md`, `log.md`).
