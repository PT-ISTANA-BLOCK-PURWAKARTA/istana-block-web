
## Aturan deploy (wajib, permintaan tim 02/12/2026)
Semua perubahan kode WAJIB digabung (merge) ke `main` SEBELUM deploy, dan deploy hanya dari `main` yang sudah up-to-date dengan origin.
Jangan menumpuk branch fitur berantai atau deploy dari branch fitur. Urutan: `git fetch` -> merge branch kerja ke main -> push main -> deploy dari main.
