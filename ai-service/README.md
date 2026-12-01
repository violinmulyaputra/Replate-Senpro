# Replate AI — Production Recommendation (MVP)

Pipeline Python untuk **AI Production Recommendation**: memprediksi permintaan per menu untuk `target_date`
dan menghasilkan rekomendasi jumlah produksi yang kompatibel dengan model Prisma `ProductionRecommendation`.
Mengikuti dokumen AI tim (scope, dataset schema, integration architecture — `AI/*.md` di commit `0c5e532`).

> **Status:** pipeline, evaluasi, dan tes selesai secara lokal. Belum ada integrasi backend, dashboard, maupun
> Azure Functions. Semua angka evaluasi di repo ini berasal dari **data sintetis**, bukan performa dunia nyata.
> AI Food Safety Classifier **tidak** termasuk.

## Struktur

```
ai-service/
  src/replate_ai/
    contract.py       input JSON (bentuk GET /api/ai/training-data) dan serialisasi output
    validation.py     karantina baris tidak valid (tidak diperbaiki diam-diam)
    preprocessing.py  LEFT JOIN menu + surplus listing, fitur turunan, flag sold-out / zero-sales
    profiling.py      profil data per menu (tanggal hilang, sold-out, kecukupan riwayat)
    baseline.py       median hari yang sama -> fallback median terbaru -> insufficient_data
    recommend.py      buffer produksi (terpisah dari prediksi) + output untuk backend
    sklearn_model.py  kandidat Ridge per menu (hanya untuk evaluasi/perbandingan)
    evaluation.py     backtest rolling-origin kronologis + aturan pemilihan model
    synthetic.py      generator data SINTETIS berlabel, deterministik (seed)
    config.py         RecommendationConfig (semua aturan buffer dapat dikonfigurasi)
    cli.py            python -m replate_ai {synthesize,profile,evaluate,recommend}
  tests/              pytest (38 tes)
  fixtures/synthetic/training-data.synthetic.json   fixture SINTETIS (seed 42)
```

## Setup

Python 3.11 (sama dengan runtime Python Azure Functions yang didukung).

```sh
cd ai-service
python -m venv .venv
# Windows: .venv\Scripts\activate   |   macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
```

Dependensi runtime: `pandas`, `numpy`, `scikit-learn` (`requirements.txt`). Dev: `pytest`.

## Menjalankan

Jalankan dari folder `ai-service/` dengan `PYTHONPATH=src` (PowerShell: `$env:PYTHONPATH="src"`).

```sh
# Tes
python -m pytest -q

# Data sintetis (deterministik)
python -m replate_ai synthesize --seed 42 --output fixtures/synthetic/training-data.synthetic.json

# Profil data
python -m replate_ai profile --input fixtures/synthetic/training-data.synthetic.json \
  --output output/profile.json --as-of 2026-11-22 --markdown output/profile.md

# Evaluasi kronologis (baseline vs sklearn_ridge)
python -m replate_ai evaluate --input fixtures/synthetic/training-data.synthetic.json \
  --output output/eval.json --markdown output/eval.md

# Rekomendasi (default target = besok WIB; generated-at default = sekarang UTC)
python -m replate_ai recommend --input fixtures/synthetic/training-data.synthetic.json \
  --output output/recommendations.json --target-date 2026-11-23 --generated-at 2026-11-22T19:00:00Z \
  [--config config.json]
```

Exit code `0` sukses, `2` untuk input/kontrak tidak valid. `output/` di-gitignore.

## Menjalankan terhadap backend lokal

```sh
export PYTHONPATH=src
export REPLATE_API_URL=http://localhost:3000
export REPLATE_AI_API_KEY='<api-key>'
python -m replate_ai run
```

Gunakan `--dry-run` untuk menghasilkan rekomendasi tanpa POST, dan `--output path.json` untuk menyimpan hasil. Exit code 3 menandakan masalah jaringan atau backend.

Timer Azure tersedia di `function_app.py`, dengan `host.json`, `requirements-azure.txt`, dan contoh `local.settings.example.json`. Belum di-deploy; saat deployment instal dependensi Azure dan atur app settings serta storage Functions. Jangan commit `local.settings.json`.

## Metode

1. **Validasi** (`as_of = target_date - 1`). Baris dikarantina dengan kode: `INCONSISTENT_TOTAL`
   (sold + surplus ≠ produced), `NEGATIVE_QUANTITY`, `NON_INTEGER_QUANTITY`, `INVALID_DATE`,
   `DUPLICATE_RECORD` (semua baris kunci duplikat), `UNKNOWN_MENU`, `FUTURE_DATE` (cegah leakage).
2. **Preprocessing.** LEFT JOIN `ProductionRecords → Menus` dan agregat `SurplusListings` per record.
   Target permintaan = `soldQuantity` (penjualan harga normal). Penjualan rescue (diskon) hanya informasi.
   - **Tanggal tanpa record = tidak diketahui**, bukan 0. Record dengan `soldQuantity = 0` = penjualan nol nyata.
   - **Sold-out** (`surplus = 0`, `produced > 0`) = permintaan tersensor: permintaan sebenarnya ≥ terjual.
3. **Prediksi permintaan** (per menu, hanya data sebelum `target_date`):
   1. `same_weekday_median` — median penjualan hari yang sama dalam 8 minggu terakhir, minimal 3 observasi;
   2. `recent_median` — median 14 hari terakhir, minimal 5 observasi;
   3. `insufficient_data` — tidak ada prediksi; menu masuk `skipped` (tidak ada angka karangan).
4. **Rekomendasi produksi** (terpisah dari prediksi):
   `predicted + max(predicted × (buffer_ratio [+ sold_out_buffer_ratio]), buffer_min_units)`, dibulatkan
   (`ceil`), dibatasi `max_recommended_multiplier × produksi tertinggi` dalam jendela riwayat, minimal 0.
   Prediksi 0 → rekomendasi 0.
5. **Insight** bahasa Indonesia dari fakta perhitungan (metode, jumlah observasi, buffer, cap, peringatan sold-out).

Tidak ada data lintas menu/restoran yang digabung. Hasil deterministik: input + `generatedAt` + config
yang sama → JSON identik byte per byte.

### Konfigurasi (`--config config.json`, kunci tidak dikenal ditolak)

| Kunci | Default | Arti |
|---|---:|---|
| `same_weekday_lookback_weeks` | 8 | Jendela hari yang sama |
| `same_weekday_min_obs` | 3 | Minimal observasi hari yang sama |
| `recent_window_days` | 14 | Jendela fallback |
| `recent_min_obs` | 5 | Minimal observasi fallback |
| `buffer_ratio` | 0.10 | Buffer produksi |
| `buffer_min_units` | 1 | Buffer minimal (porsi) bila prediksi > 0 |
| `sold_out_buffer_ratio` | 0.10 | Tambahan buffer bila ada hari sold-out di observasi |
| `max_recommended_multiplier` | 2.0 | Cap terhadap produksi tertinggi |
| `rounding` | `ceil` | `ceil` atau `round` |
| `model_version_prefix` | `baseline-median` | `modelVersion` = `baseline-median-v0.1.0` |

Nilai buffer adalah **asumsi awal** dan perlu dikonfirmasi sebagai kebijakan bisnis oleh tim/Restaurant Owner.

## Evaluasi (DATA SINTETIS)

Backtest rolling-origin: untuk setiap tanggal teramati `d`, model hanya memakai data `< d`. Tanggal tanpa record
tidak dievaluasi. Metrik dihitung untuk semua baris dan untuk baris **tanpa sensor** (bukan sold-out).
Laporan lengkap: [`docs/evidence/ai-production-recommendation/evaluation.synthetic.md`](../docs/evidence/ai-production-recommendation/evaluation.synthetic.md).

Fixture seed 42, periode 2026-09-01 s.d. 2026-11-22, 244 baris (80 tersensor):

| Model | Cakupan | MAE (porsi) | RMSE | WAPE | Bias |
|---|---:|---:|---:|---:|---:|
| baseline (median) | 97,1% | 3,98 | 5,09 | 16,1% | -1,03 |
| sklearn_ridge | 93,9% | 4,54 | 5,65 | 18,3% | -1,64 |

Pada baris tanpa sensor, rekomendasi baseline mensimulasikan total surplus 739 porsi dibanding 1.134 porsi
produksi historis, dengan stockout rate 21,2% (produksi historis 0% pada baris yang sama, karena baris tersensor
dikeluarkan). **Keputusan: tetap baseline** — Ridge tidak memenuhi aturan (MAE ≥10% lebih rendah, ≥30 baris
pembanding, cakupan ≥80%). Ini hanya perilaku pipeline pada data buatan; ulangi pada data nyata.

Bias negatif (lebih sering under-predict) sebagian disebabkan sensor sold-out pada data sintetis.

## Kontrak integrasi (usulan — perlu konfirmasi tim backend)

### Input: `GET /api/ai/training-data` (API key di header, mis. `x-api-key`)

```json
{
  "schemaVersion": "1",
  "exportedAt": "2026-11-22T19:00:00Z",
  "menus": [{ "menuId": 1, "restaurantId": 1, "name": "Nasi Ayam", "normalPrice": 25000, "isActive": true }],
  "productionRecords": [{ "productionRecordId": 10, "menuId": 1, "productionDate": "2026-11-01",
    "producedQuantity": 40, "soldQuantity": 35, "surplusQuantity": 5, "recordedAt": "2026-11-01T15:00:00Z" }],
  "surplusListings": [{ "surplusListingId": 3, "productionRecordId": 10, "rescuePrice": 12000,
    "initialQuantity": 5, "availableQuantity": 1, "pickupStart": "…", "pickupEnd": "…", "status": "SoldOut" }]
}
```

Wajib: `menus`, `productionRecords`. `surplusListings` opsional. Backend cukup mengembalikan histori ±16 minggu.

### Output: `POST /api/ai/recommendations`

```json
{
  "schemaVersion": "1", "synthetic": false, "modelVersion": "baseline-median-v0.1.0",
  "generatedAt": "2026-11-22T19:00:00+00:00", "targetDate": "2026-11-23",
  "recommendations": [{ "menuId": 1, "restaurantId": 1, "targetDate": "2026-11-23",
    "predictedDemand": 22.0, "recommendedQuantity": 27, "insight": "Perkiraan permintaan 22 porsi …",
    "modelVersion": "baseline-median-v0.1.0", "generatedAt": "2026-11-22T19:00:00+00:00" }],
  "skipped": [{ "menuId": 6, "restaurantId": 2, "code": "INSUFFICIENT_DATA", "reason": "…" }],
  "validationIssues": [{ "productionRecordId": 7, "menuId": 1, "productionDate": "…", "code": "INCONSISTENT_TOTAL", "message": "…" }],
  "config": { "buffer_ratio": 0.1, "…": "…" }
}
```

Pemetaan ke Prisma `ProductionRecommendation` (tanpa perubahan schema):

| Field output | Kolom | Catatan |
|---|---|---|
| `menuId` | `MenuId` Int | Backend memastikan menu milik `restaurantId` |
| `targetDate` | `TargetDate` Date | `YYYY-MM-DD` |
| `predictedDemand` | `PredictedDemand` Decimal(18,2) | dibulatkan 2 desimal |
| `recommendedQuantity` | `RecommendedQuantity` Int | ≥ 0 |
| `insight` | `Insight` NVarChar(1000) | ≤ 1000 karakter |
| `modelVersion` | `ModelVersion` NVarChar(50) | ≤ 50 karakter |
| `generatedAt` | `GeneratedAt` DateTimeOffset | ISO-8601 dengan offset |
| `restaurantId` | — | hanya untuk cek kepemilikan, tidak disimpan |

Backend melakukan **upsert** pada `@@unique([menuId, targetDate])` agar pemanggilan ulang aman.

### Kebutuhan backend (belum dibuat — milik tim backend)

1. `GET /api/ai/training-data` dan `POST /api/ai/recommendations` dengan API key dari App Settings (bukan di kode).
2. Endpoint baca untuk dashboard owner, mis. `GET /api/restaurants/:id/production-recommendations?date=YYYY-MM-DD`,
   dengan cek kepemilikan seperti endpoint production history yang sudah ada.

### Kebutuhan frontend (dashboard owner)

Tampilkan per menu: `predictedDemand`, `recommendedQuantity`, `insight`, `modelVersion`, `generatedAt`,
dengan label "rekomendasi, bukan keharusan". Menu tanpa baris untuk `targetDate` → tampilkan "Data belum cukup".

### Azure Functions (rencana, belum di-deploy)

Python timer trigger setiap hari 02.00 WIB = **19.00 UTC hari sebelumnya**, NCRONTAB `0 0 19 * * *`
(gunakan UTC; `WEBSITE_TIME_ZONE` tidak didukung di Linux). Alur: GET training-data → `generate_recommendations()`
(target = besok WIB) → POST recommendations. App Settings: `REPLATE_API_URL`, `REPLATE_AI_API_KEY`.
Model dilatih ulang setiap run; tidak ada file model disimpan.

```python
# function_app.py (sketsa, belum dibuat)
@app.timer_trigger(schedule="0 0 19 * * *", arg_name="timer")
def daily_recommendation(timer):
    data = load_training_data(fetch_json(f"{API}/api/ai/training-data"))
    run = generate_recommendations(data)  # target = besok WIB
    post_json(f"{API}/api/ai/recommendations", run.to_json())
```

## Asumsi dan batasan

- Tidak ada data historis nyata yang tersedia saat pengembangan (Docker/SQL lokal tidak ada, tanpa `.env`).
  Semua hasil berasal dari fixture sintetis.
- Permintaan = penjualan harga normal; hari sold-out merupakan batas bawah (belum dikoreksi secara statistik,
  hanya buffer tambahan dan peringatan di insight).
- Tidak memakai faktor eksternal (cuaca, libur, event) sesuai scope.
- Menu dengan riwayat kurang tidak mendapat rekomendasi (kolom Prisma tidak nullable).
- `sklearn_ridge` hanya untuk perbandingan; `sold_out_obs` versi Ridge menghitung seluruh riwayat, sehingga simulasi
  rekomendasinya sedikit lebih konservatif.
- Rekomendasi bersifat saran dan tidak mengunci jumlah produksi owner.
