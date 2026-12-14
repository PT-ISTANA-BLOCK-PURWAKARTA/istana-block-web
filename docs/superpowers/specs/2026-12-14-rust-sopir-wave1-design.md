# Wave 1 Design Spec: Migrasi `/sopir` + Auth PIN/JWT ke Pure Rust (`workers-rs`)

**Tanggal:** 2026-12-14  
**Branch:** `feat/rust-sopir-wave1` (bercabang dari `origin/main` `252685b`)  
**Strategi:** Strangler Fig — Worker Cloudflare terpisah (`istana-block-rust`) di dalam folder mandiri `rust-worker/`, berbagi D1 (`istana-block-web-db`), R2 (`istana-block-media`), dan `AUTH_SECRET` dengan aplikasi Next.js (`istana-block-web`), tanpa mengubah satu pun berkas Next.js di Wave 1.

---

## 1. Tujuan & Batas Ruang Lingkup

Membuktikan arsitektur Cloudflare Workers pure-Rust (`workers-rs`) end-to-end pada modul produksi nyata berisiko rendah namun mencakup seluruh lapisan stack:
- **Otentikasi & Sesi Lintas-Runtime:** Cookie `ib_session` (`HS256` JWT) dan hash `PBKDF2-SHA256` 100.000 iterasi yang 100% interoperabel dua arah antara Next.js dan Rust.
- **Database D1 Read & Write Atomik:** Daftar & detail tugas sopir, transisi status surat jalan beserta efek samping stok keluar (`inv_stock_moves`) & jurnal HPP (`fin_journals`/`fin_journal_lines`), riwayat status, notifikasi kantor, pembaruan status pesanan, dan pencatatan GPS HP (`ops_positions`).
- **Objek Media R2:** Unggah foto bukti terima (`pengiriman/<tahun>/<uuid>-<slug>.<ext>`, maks 5 MB, maks 4 foto/surat jalan) dan sajian privat dengan verifikasi kepemilikan sopir.
- **SSR HTML + Thin Vanilla JS:** Tampilan mobile-first seragam identitas Istana Block tanpa ketergantungan bundel React/Next.js (`_next/static`).

### Di luar ruang lingkup Wave 1
- Tidak mengubah file Next.js, tidak men-deploy ke produksi/staging tanpa perintah eksplisit.
- Route non-sopir (`/`, `/admin`, `/keuangan`, `/operasional`, `/anak-perusahaan`, `/internal`, `/api/ops/push`) tetap dilayani `istana-block-web`.

---

## 2. Arsitektur & Struktur Crate (`rust-worker/`)

```text
rust-worker/
├── Cargo.toml               # worker 0.7 (d1), maud, serde, serde_json, regex, base64, getrandom, hmac, sha2, pbkdf2, subtle, uuid, chrono, percent-encoding
├── wrangler.jsonc           # Worker istana-block-rust: binding DB (D1), MEDIA (R2), vars/secrets
├── assets/
│   ├── sopir.css            # Token & gaya .driver/.login/.dl-steps mandiri selaras Istana Block
│   └── sopir.js             # Thin Vanilla JS: GPS watchPosition, preview foto, anti double-submit, PushToggle
└── src/
    ├── lib.rs               # Entrypoint #[event(fetch)], Router, headers keamanan
    ├── auth/
    │   ├── mod.rs           # CurrentUser, require_module, require_user, rate-limit login_attempts
    │   ├── crypto.rs        # PBKDF2-SHA256 (WebCrypto di wasm32, pbkdf2 crate di native test) + HS256 JWT
    │   └── cookie.rs        # Parser & builder Set-Cookie ib_session (HttpOnly, SameSite=Lax, Secure)
    ├── domain/
    │   ├── mod.rs
    │   ├── roles.rs         # Role, Permission, ModuleKey, FIELD_ROLES, effective_roles, normalize_phone, weak_pin, safe_next
    │   ├── status.rs        # DeliveryStatus, FLOW_STEPS, NEXT, driver_base, driver_next, is_posted, label/tone
    │   ├── prices.rs        # hide_prices() 1:1 dengan src/lib/ops/shared/prices.ts
    │   ├── uditch_set.rs    # is_set_unit, set_grade, cover_name_of, SET_COVERS
    │   ├── tracking.rs      # Fix, valid_fix, coords_from_maps_url
    │   └── format.rs        # today_wib, add_days, tgl, jam_wib, format_qty, slugify, phone_in, nav_url
    ├── db/
    │   ├── mod.rs           # Helper D1 query/exec/batch
    │   ├── driver.rs        # driver_trips, delivery_items, delivery_proof_keys, proof_row_count
    │   ├── delivery.rs      # transition_driver_status (atomic D1 batch: unpost/postDeliveryOps, history, notif, proof, refreshOrderStatus, activity log)
    │   └── tracking.rs      # active_trip_of_driver, record_fixes
    ├── media.rs             # Validasi MIME/size (<= 5MB), save_image/delete_image/get_proof pada R2 MEDIA
    ├── templates/
    │   ├── mod.rs           # Base HTML shell, DriverLayout, Icons SVG inline, StatusBadge, Steps
    │   ├── login.rs         # /sopir/masuk (tab PIN & Email/Username)
    │   ├── trips.rs         # /sopir (Sedang diantar, Sudah dimuat, Hari ini, Berikutnya, Terkirim)
    │   ├── detail.rs        # /sopir/:id (tujuan, muatan, LocationShare, DriverActions, galeri bukti)
    │   └── account.rs       # /sopir/akun (ProfileForm, PushToggle, PinForm / PasswordForm)
    └── routes/
        ├── mod.rs           # CSRF same-origin guard, helper redirect/HTML/JSON
        ├── assets.rs        # GET /sopir/_assets/sopir.css & sopir.js & logo SVG
        ├── auth.rs          # GET/POST /sopir/masuk, POST /sopir/keluar
        ├── sopir.rs         # GET /sopir, GET /sopir/:id, POST /sopir/:id/status, POST /sopir/:id/foto
        ├── account.rs       # GET /sopir/akun, POST /sopir/akun/profil, POST /sopir/akun/pin, POST /sopir/akun/password
        ├── media.rs         # GET /sopir/bukti/* dan GET /operasional/bukti/* (cek kepemilikan sopir)
        └── tracking.rs      # POST /api/lacak/hp
```

---

## 3. Paritas Kritis & Kontrak Keamanan

### 3.1 Auth & Sesi (`src/lib/password.ts`, `src/lib/session.ts`, `src/lib/auth.ts`)
- **Hash:** `pbkdf2$<iter>$<salt_b64>$<hash_b64>` dengan SHA-256, 16-byte salt, 32-byte key, 100.000 iterasi, perbandingan constant-time. Di `wasm32`, memakai `web_sys::SubtleCrypto` agar dieksekusi native BoringSSL di luar budget CPU WASM; di target host (`cargo test`), memakai crate `pbkdf2` + `hmac` + `sha2` dengan vektor uji silang terhadap Node/WebCrypto.
- **JWT Cookie:** Nama `ib_session`, `HS256` dengan secret `AUTH_SECRET` (>= 32 char), klaim `{ sub: "<user_id>", via: "pw" | "pin", iat, exp }` (`exp = iat + 604800`). Flag: `HttpOnly; SameSite=Lax; Path=/; Max-Age=604800` (+ `; Secure` bila skema `https`).
- **Invalidasi Sesi:** Setiap request memuat baris `users` dari D1. Sesi ditolak jika:
  - `session.iat < user.updated_at` (di D1, `updated_at` disimpan sebagai integer unix detik oleh Drizzle `{ mode: "timestamp" }`).
  - `via == "pin"` namun `pin_hash` atau `phone` kosong; atau `via == "pw"` namun `password_hash` atau `email` kosong.
- **Rate Limit:** Tabel `login_attempts` jendela 900 detik: maks 10 gagal per `login:<ip>` dan maks 5 gagal per `pin:<phone>` / `email:<identifier>`. Hapus kunci akun saat sukses.
- **CSRF / Same-Origin:** Semua endpoint `POST` memeriksa header `Origin` (atau `Referer`) cocok dengan `Host` permintaan.

### 3.2 Redaksi Harga (`src/lib/ops/shared/prices.ts`)
- Semua teks `note`, `order_note`, `delay_reason` yang keluar ke tampilan `/sopir` dan `/sopir/:id` wajib melewati `hide_prices()`:
  - Memisahkan nomor HP (`(?:\+62|\b62|\b0)8\d{8,11}\b`) agar tidak ikut disamarkan.
  - Menyamarkan `Rp/IDR ...`, kata kunci uang (`harga|total|saldo|sisa|bayar|dibayar|dp|uang muka|ongkir|tagihan|tagih|nominal|cod|lunas|transfer`) + angka, singkatan `rb/ribu/jt/juta`, format ribuan >= 1.000.000, dan angka >= 6 digit yang diikuti satuan/konteks uang.

### 3.3 State Machine Pengiriman & Efek Samping D1 (`deliveries.ts` + `ops.ts`)
- **Urutan Sopir (aturan 09/12/2026):** `dijadwalkan → berangkat → tiba → terkirim` (melewati `dimuat` dari `dijadwalkan`), plus aksi `resume` jika status `tertunda` dan `base != "dijadwalkan"`. Idempoten jika tombol ditekan berulang (`to == from` atau `iTo <= iBase`).
- **Arsip & Periode Tutup Buku:** Tolak ID berawalan `iops-` (`assert_live`). Cek `settings.fin_lock_date` saat `!was_posted && will_post` (tanggal bisnis WIB hari ini).
- **Bukti Foto & Penerima:** Pada transisi ke `terkirim`, sopir wajib mengisi `receivedBy` (non-kosong, maks 120 huruf) dan memiliki minimal 1 foto bukti (dari unggahan lama/baru). Maks 4 foto di `ops_delivery_proofs` (`MAX_DELIVERY_PROOFS`).
- **Batch Atomik D1:**
  1. `UPDATE ops_deliveries` (status, date saat baru berangkat, timestamp `loaded_at`/`departed_at`/`arrived_at`/`delivered_at`, `delay_reason`, `received_by`, `updated_at`).
  2. `unpostDeliveryOps`: hapus `inv_stock_moves`, `fin_journal_lines`, `fin_journals` dengan `source='pengiriman' AND source_id=delivery_id`.
  3. `postDeliveryOps`: hitung stok keluar per `ops_delivery_lines` (termasuk aturan Set U-Ditch: `unit = 'set'` + `production_line = 'uditch'` mengeluarkan 2 × `Tutup U-Ditch <lebar>×60 <LD|HD>`), nilai HPP rata-rata berbobot dari `inv_stock_moves` (fallback `buy_price`), posting `Dr HPP / Cr Persediaan` kecuali nomor surat jalan berawalan `SJ-UD/`.
  4. Insert `ops_delivery_history` (`changed_by`, `changed_by_driver`, `note`).
  5. Insert `ops_notifications` (`status_kirim`/`dimuat`) dan tutup notifikasi `po_baru` yang belum dibaca bila `to` bukan `dijadwalkan`/`tertunda`.
  6. Insert `ops_delivery_proofs` bila ada foto baru.
- **Pasca-Batch:** `refresh_order_status` (hitung progres `ops_delivery_lines` vs `ops_order_lines` → update `ops_orders.status` menjadi `dikirim_sebagian` / `terkirim` bila berubah) dan `log_activity` ke `ops_activity_logs` (best-effort, tidak boleh menggagalkan aksi).

### 3.4 GPS Tracking (`POST /api/lacak/hp`)
- Same-origin check, wajib login izin `antar` + punya `driver_id`, wajib sedang punya trip aktif di jalan (`berangkat`/`tiba`/`tertunda` dengan `departed_at IS NOT NULL`) dan `vehicle_id IS NOT NULL`.
- Abaikan fix dengan `accuracy > 300.0`, konversi `speed` dari `m/s` ke `km/h` (`* 3.6`), validasi koordinat & rentang waktu (`min(at, now + 300)`, buang `< now - 30d`), deduplikasi `at` per `vehicle_id`, insert ke `ops_positions` dengan `source = 'hp'`.

---

## 4. Rencana Verifikasi (5 Lapis)

1. `cargo test` (native host): unit test penuh untuk seluruh modul `domain` dan `auth::crypto` + vektor uji silang dari Node.js (`password.ts` & `jose`).
2. `worker-build --release` (WSL): verifikasi kompilasi WASM bersih & ukuran `< 1 MB`.
3. `wrangler dev` lokal (WSL) + D1 lokal (43 migrasi `drizzle/*.sql` + seed data uji) + R2 lokal: uji integrasi HTTP & verifikasi isi tabel D1 (`inv_stock_moves`, `fin_journals`, `ops_delivery_history`, `ops_notifications`, `ops_positions`, `ops_orders.status`).
4. E2E Browser Live (`agent-browser` mobile 390×844 + screenshot): seluruh alur login PIN → daftar tugas (cek redaksi harga) → berangkat → GPS → tiba → upload foto & terkirim → akun (ubah nama & ganti PIN) → keluar.
5. Interoperabilitas Sesi: cookie `ib_session` dari Rust diverifikasi dengan skrip Node/`jose` Next.js dan cookie dari Node/`jose` diterima langsung oleh endpoint `/sopir` di Rust.
