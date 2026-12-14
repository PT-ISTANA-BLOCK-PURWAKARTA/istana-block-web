# `istana-block-rust` — Cloudflare Worker Pure Rust (Wave 1: Aplikasi Sopir)

Worker Cloudflare terpisah berbasis **`workers-rs` (`worker 0.9`) + `maud` SSR** untuk migrasi bertahap (*Strangler Fig*) dari Next.js (`istana-block-web`).

Wave 1 mencakup:
- **Otentikasi lintas-runtime:** Cookie `ib_session` (HS256 JWT) & hash `PBKDF2-SHA256` 100.000 iterasi (WebCrypto `SubtleCrypto` di `wasm32`) yang 100% interoperabel dua arah dengan Next.js (`src/lib/password.ts`, `src/lib/session.ts`).
- **Aplikasi Sopir:** `/sopir/masuk`, `/sopir`, `/sopir/:id`, `/sopir/:id/status`, `/sopir/:id/foto`, `/sopir/akun`, `/sopir/keluar`.
- **GPS HP & Foto Bukti Privat:** `POST /api/lacak/hp`, `GET /sopir/bukti/*` (dan `/operasional/bukti/*`).
- **Paritas Efek Samping D1/R2:** `hidePrices()` redaksi nominal Rupiah, state machine sopir (`dijadwalkan → berangkat → tiba → terkirim` + `resume` dari `tertunda`), batch atomik stok keluar (`inv_stock_moves`, termasuk aturan Set U-Ditch 1+2 cover LD/HD) & jurnal HPP (`fin_journals`/`fin_journal_lines`, kecuali `SJ-UD/`), `ops_delivery_history`, `ops_notifications`, `refreshOrderStatus`, dan `ops_activity_logs`.

## Pengembangan & Pengujian Lokal (WSL)

Karena `workerd` di mesin Windows lama bermasalah dengan VC++ Runtime, jalankan seluruh perintah build & `wrangler` di **WSL**:

```bash
export PATH="$HOME/.cargo/bin:$HOME/.nvm/versions/node/v22.23.3/bin:$PATH"
export CARGO_TARGET_DIR="$HOME/ibw/rust-target"

# 1. Unit & cross-compat crypto tests
cargo test

# 2. Build WASM release
worker-build --release

# 3. Siapkan .dev.vars lokal (minimal 32 karakter; samakan dengan istana-block-web)
cp .dev.vars.example .dev.vars

# 4. Terapkan migrasi D1 lokal & jalankan server lokal
wrangler d1 migrations apply DB --local
wrangler dev --ip 127.0.0.1 --port 8787
```

## Strategi Cutover Strangler Fig (Produksi — Hanya Atas Perintah Eksplisit)

1. Pasang secret `AUTH_SECRET` identik dengan `istana-block-web` pada Worker `istana-block-rust`.
2. Deploy `istana-block-rust` (berbagi D1 `istana-block-web-db` & R2 `istana-block-media`).
3. Arahkan Cloudflare Worker Routes pada `istanablock.com` hanya untuk:
   - `istanablock.com/sopir`
   - `istanablock.com/sopir/*`
   - `istanablock.com/api/lacak/hp`
4. **Rollback instan (`< 5 detik`):** lepas ketiga route tersebut agar trafik langsung kembali ke `istana-block-web` (Next.js) tanpa kehilangan sesi karena cookie `ib_session` identik.
