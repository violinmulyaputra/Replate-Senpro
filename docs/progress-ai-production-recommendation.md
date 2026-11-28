# Progress AI Production Recommendation — 28 November 2026

Branch: `feature/ai-production-recommendation` (dari `main` commit `5a41fe6`). Belum di-commit; semua perubahan
masih unstaged menunggu persetujuan. Panduan teknis lengkap: [`ai-service/README.md`](../ai-service/README.md).

> Semua data dan angka evaluasi di dokumen ini **SINTETIS**. Tidak ada data historis nyata yang tersedia saat
> pengembangan. Angka ini bukan performa model di dunia nyata.

## Status

| Fase | Status | Catatan |
|---|---|---|
| 1. Analisis repo & requirement | Selesai | Dokumen `AI/*.md` dibaca dari commit `0c5e532` via `git show` (file terhapus di working tree, tidak di-restore). |
| 2. Profiling data | Selesai (sintetis) | Database lokal/Azure tidak terjangkau (tanpa Docker dan `backend/.env`). Fixture sintetis berlabel. |
| 3. Pipeline & baseline | Selesai | Median hari yang sama → fallback median 14 hari → `insufficient_data`. Buffer terpisah & configurable. |
| 4. Evaluasi | Selesai (sintetis) | Backtest rolling-origin, MAE/RMSE/WAPE/bias, over/under, sensor sold-out, simulasi surplus. |
| 5. Kesiapan integrasi | Kontrak diusulkan | Kompatibel dengan Prisma `ProductionRecommendation` tanpa perubahan schema. Endpoint belum dibuat. |
| 6. Tes & dokumentasi | Selesai | 38 tes pytest lulus; tes backend/frontend yang ada tetap lulus. |

## Hasil profiling (fixture sintetis seed 42, as-of 2026-11-22)

426 record masuk, 421 valid; 5 dikarantina: `DUPLICATE_RECORD` 2, `INCONSISTENT_TOTAL` 2, `NEGATIVE_QUANTITY` 1.
2 restoran, 6 menu (5 aktif).

| Menu | Record | Tanggal hilang | Hari penjualan 0 | Hari sold-out | Status riwayat |
|---|---:|---:|---:|---:|---|
| 1 Nasi Ayam | 106 | 5 | 1 | 38 | sufficient |
| 2 Nasi Ikan | 103 | 7 | 1 | 35 | sufficient |
| 3 Sop Sayur | 104 | 7 | 1 | 36 | sufficient |
| 4 Mie Goreng (nonaktif) | 100 | 11 | 0 | 52 | sufficient |
| 5 Nasi Tahu (baru) | 6 | 0 | 0 | 3 | limited → fallback |
| 6 Bubur Ayam | 2 | 0 | 0 | 0 | insufficient → dilewati |

Tanggal hilang tidak diisi 0; hari penjualan 0 adalah record nyata dengan `soldQuantity = 0`.

## Hasil evaluasi (SINTETIS)

| Model | Cakupan | MAE | RMSE | WAPE | Bias |
|---|---:|---:|---:|---:|---:|
| baseline | 97,1% | 3,98 | 5,09 | 16,1% | -1,03 |
| sklearn_ridge | 93,9% | 4,54 | 5,65 | 18,3% | -1,64 |

Keputusan: **tetap baseline**. Laporan: [`evaluation.synthetic.md`](evidence/ai-production-recommendation/evaluation.synthetic.md).

## Bukti pengujian (Modul 10 Software Testing)

Folder [`docs/evidence/ai-production-recommendation/`](evidence/ai-production-recommendation/):
`pytest-output.txt`, `pytest-junit.xml`, `profile.synthetic.*`, `evaluation.synthetic.*`,
`recommendations.synthetic.json`.

| Area | Kasus yang diuji |
|---|---|
| Kontrak input | dokumen valid; key wajib hilang → `ContractError`; `surplusListings` opsional |
| Validasi | tiap kode issue; duplikat mengkarantina semua baris; menu nonaktif bukan issue; tanggal masa depan |
| Preprocessing | LEFT JOIN mempertahankan baris tanpa listing; sell-through; flag sold-out & zero-sales; tanggal hilang ≠ 0 |
| Baseline | nilai median tepat; fallback median terbaru; insufficient → None; leakage (data di/after target diabaikan); penjualan 0 dihitung |
| Rekomendasi | buffer, minimal unit, prediksi 0, buffer sold-out, cap, pembulatan, validasi config, panjang insight/modelVersion, skip insufficient, menu nonaktif, isolasi antar menu, determinisme |
| Evaluasi | hanya data masa lalu (uji mutasi data masa depan); metrik pada contoh kecil; sensor; cakupan; aturan seleksi; label sintetis |
| sklearn | minimal 21 baris; deterministik; prediksi tidak negatif |
| CLI | synthesize/profile/recommend/evaluate; input buruk → exit code 2 |

Hasil terakhir:

```
ai-service: 38 passed (pytest 9.2.0, Python 3.11.9)
backend:    15 passed (vitest) — tidak berubah
frontend:    1 passed (node --test) — tidak berubah
```

## File dibuat

- `ai-service/` (paket baru): `src/replate_ai/*.py`, `tests/*.py`, `fixtures/synthetic/training-data.synthetic.json`,
  `README.md`, `pyproject.toml`, `requirements*.txt`, `.gitignore`
- `docs/progress-ai-production-recommendation.md`, `docs/evidence/ai-production-recommendation/*`

Tidak ada file backend, frontend, schema Prisma, atau API yang diubah.

## Perlu keputusan / koordinasi

1. **Commit.** Semua perubahan belum di-stage atau di-commit.
2. ~~File terhapus di working tree~~ — **selesai**: `.gitignore`, `.github/workflows/main.yml`, `AI/*.md`, dan
   `backend/.env.example` sudah di-restore dari `HEAD` atas persetujuan pemilik.
3. **Kontrak endpoint** `GET /api/ai/training-data` dan `POST /api/ai/recommendations`, serta nama header API key,
   perlu disetujui tim backend.
4. **`ORDER_ITEM` sebagai input** (disebut di architecture doc) tidak dipakai: `OrderItem` adalah penjualan rescue
   surplus listing, sedangkan permintaan normal sudah ada di `soldQuantity`. Usul: hapus dari kontrak MVP.
5. **Nilai buffer** (10% + 10% bila sold-out, minimal 1 porsi, cap 2×) perlu dikonfirmasi sebagai kebijakan bisnis.
6. **Tampilan "Data belum cukup"** di dashboard untuk menu tanpa rekomendasi perlu disepakati dengan tim frontend.
7. **Data nyata.** Evaluasi perlu diulang pada SQL Server lokal/Azure SQL tim setelah endpoint tersedia.

## Sisa pekerjaan (butuh tim lain / persetujuan)

- Endpoint backend dan upsert ke `ProductionRecommendations`.
- Dashboard owner membaca rekomendasi.
- `function_app.py` Azure Functions + deployment (tidak dilakukan; dilarang deploy tanpa persetujuan).
- Evaluasi ulang pada data nyata; AI Food Safety Classifier menunggu prioritas/requirement.
