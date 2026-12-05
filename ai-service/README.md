# Replate AI — Production Recommendation

Pipeline Python untuk **AI Production Recommendation**: memprediksi permintaan per menu untuk `target_date`
dan menghasilkan rekomendasi jumlah produksi yang kompatibel dengan model Prisma `ProductionRecommendation`.
Mengikuti dokumen AI tim (scope, dataset schema, integration architecture — `AI/*.md` di commit `0c5e532`).

> **Status:** CLI Python bisa mengambil histori dan menyimpan rekomendasi
> langsung melalui backend Express. Pipeline memakai Ridge Regression per menu
> aktif dan median historis sebagai fallback. Owner dapat melihat hasil di
> dashboard. Build image AI dan smoke test lokal terbaru berhasil dengan pandas
> 3.1.2 dan scikit-learn 1.9.1. Deployment Ridge ke Azure belum dilakukan.
> Angka evaluasi berasal dari data uji dan belum mengukur performa pada
> penjualan restoran pengguna Replate.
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
    recommend.py      pemilihan prediktor, buffer produksi, dan output untuk backend
    sklearn_model.py  Ridge Regression per menu dengan fitur dari histori penjualan
    evaluation.py     backtest rolling-origin kronologis + aturan pemilihan model
    synthetic.py      generator data SINTETIS berlabel, deterministik (seed)
    config.py         RecommendationConfig (semua aturan buffer dapat dikonfigurasi)
    cli.py            python -m replate_ai {synthesize,profile,evaluate,recommend,run-api,run-batch}
  tests/              suite pytest
  fixtures/synthetic/training-data.synthetic.json   fixture SINTETIS (seed 42)
```

## Setup

Python 3.11, sama dengan runtime image AI pada deployment VM.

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

## Metode

1. **Validasi** (`as_of = target_date - 1`). Baris dikarantina dengan kode: `INCONSISTENT_TOTAL`
   (sold + surplus ≠ produced), `NEGATIVE_QUANTITY`, `NON_INTEGER_QUANTITY`, `INVALID_DATE`,
   `DUPLICATE_RECORD` (semua baris kunci duplikat), `UNKNOWN_MENU`, `FUTURE_DATE` (cegah leakage).
2. **Preprocessing.** LEFT JOIN `ProductionRecords → Menus` dan agregat `SurplusListings` per record.
   Target permintaan = `soldQuantity` (penjualan harga normal). Penjualan rescue (diskon) hanya informasi.
   - **Tanggal tanpa record = tidak diketahui**, bukan 0. Record dengan `soldQuantity = 0` = penjualan nol nyata.
   - **Sold-out** (`surplus = 0`, `produced > 0`) = permintaan tersensor: permintaan sebenarnya ≥ terjual.
3. **Prediksi permintaan** (per menu aktif, hanya data sebelum `target_date`).
   1. `sklearn_ridge` melatih Ridge Regression dengan `alpha=1` pada tiap run.
      Model membutuhkan minimal 21 baris latih dengan fitur lengkap dan fitur
      yang tersedia untuk target. Dengan histori harian lengkap dan konfigurasi
      default, 28 observasi cukup karena tujuh observasi awal belum memiliki
      lag hari sejenis. Histori yang berlubang bisa membutuhkan rentang lebih
      panjang.
   2. Fitur Ridge terdiri dari median penjualan pada hari sejenis, median dan
      rata-rata jendela terbaru, penjualan terakhir, indikator untuk tujuh hari
      dalam minggu, dan jumlah hari sejak penjualan terakhir tercatat. Fitur
      tiap baris latih hanya memakai observasi sebelum tanggal baris itu.
      Prediksi negatif yang finite dibatasi ke nol.
   3. Jika histori atau fitur kurang, pelatihan gagal, atau prediksi Ridge tidak
      valid, pipeline mencoba `same_weekday_median` dengan minimal tiga
      observasi hari sejenis dalam delapan minggu terakhir. Jika belum cukup,
      `recent_median` memakai minimal lima observasi dalam 14 hari terakhir.
      Jika kedua median belum bisa dihitung, menu masuk `skipped` dengan kode
      `INSUFFICIENT_DATA`.
4. **Rekomendasi produksi** (terpisah dari prediksi).
   Untuk prediksi positif, tambahkan cadangan sebesar nilai terbesar antara
   10% prediksi dan satu porsi. Tambahkan 10 poin persentase pada rasio cadangan
   jika ada observasi stok habis. Ridge memeriksa seluruh observasi penjualan
   yang tersedia sebelum target. Median memeriksa sampel yang dipakai untuk
   prediksi. Hasil dibulatkan ke atas secara default, lalu dibatasi dua kali
   produksi tertinggi dalam jendela pembatas. Jendela tersebut memakai nilai
   terbesar antara `same_weekday_lookback_weeks × 7` dan `recent_window_days`
   (56 hari kalender dengan konfigurasi default). Batas produksi juga
   dibulatkan ke atas jika pengalinya menghasilkan pecahan.
   Prediksi nol menghasilkan rekomendasi nol.
5. **Insight** bahasa Indonesia merangkum metode aktual, jumlah observasi,
   cadangan, batas produksi, dan peringatan stok habis.

Tidak ada data lintas menu/restoran yang digabung. Hasil deterministik: input + `generatedAt` + config
yang sama → JSON identik byte per byte.

### Konfigurasi (`--config config.json`, kunci tidak dikenal ditolak)

| Kunci | Default | Arti |
|---|---:|---|
| `same_weekday_lookback_weeks` | 8 | Jendela hari yang sama |
| `same_weekday_min_obs` | 3 | Minimal observasi hari yang sama |
| `recent_window_days` | 14 | Jendela fitur histori terbaru Ridge dan fallback median terbaru |
| `recent_min_obs` | 5 | Minimal observasi fallback |
| `buffer_ratio` | 0.10 | Buffer produksi |
| `buffer_min_units` | 1 | Buffer minimal (porsi) bila prediksi > 0 |
| `sold_out_buffer_ratio` | 0.10 | Tambahan buffer bila ada hari sold-out di observasi |
| `max_recommended_multiplier` | 2.0 | Cap terhadap produksi tertinggi |
| `rounding` | `ceil` | `ceil` atau `round` |
| `predictor` | `ridge` | `ridge` dengan fallback median atau `median` untuk langsung memakai median |
| `model_version_prefix` | `baseline-median` | Awalan `modelVersion` untuk hasil median. Awalan `ridge` dan `mixed` dicadangkan |

Nilai buffer adalah **asumsi awal** dan perlu dikonfirmasi sebagai kebijakan bisnis oleh tim/Restaurant Owner.

Untuk `run-api` dan `run-batch`, atur `AI_PREDICTOR=median` untuk memakai
median saja. Jika `--config` diberikan, konfigurasi JSON mengambil prioritas
atas `AI_PREDICTOR`. Gunakan `{"predictor":"median"}` dengan `--config` untuk
mengaktifkan median secara eksplisit, termasuk pada perintah `recommend` yang
membaca file lokal. Hapus pengaturan atau gunakan `ridge` untuk kembali ke
default.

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

## Persiapan benchmark penjualan eksternal (#70)

Ringkasan hasil Stuttgart, simulasi produksi, validasi Indonesia, dan status
deliverable tersedia di [laporan evaluasi issue #70](../docs/ai-production-recommendation-evaluation.md).

Sumber data adalah Fabian Taigel (2019), *Restaurant Sales Data with Features*,
Mendeley Data V1, [DOI 10.17632/xv5kp6mxv7.1](https://doi.org/10.17632/xv5kp6mxv7.1),
berlisensi [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
Unduh [data_preprocessed.csv](https://data.mendeley.com/public-files/datasets/xv5kp6mxv7/files/e5a09515-e549-472b-bf6c-93bd05c59f67/file_downloaded)
ke `output/restaurant-sales/` dari folder `ai-service/`. Simpan file seperti
diunduh. Pipeline memverifikasi `sha256_hash` dari
[metadata file Mendeley V1](https://data.mendeley.com/public-api/datasets/xv5kp6mxv7/files?folder_id=root&version=1)
sebelum membaca CSV.

```text
eb7d66f029043e000016015666410ab0b6921d268b20c290a01b1c8949673e8b
```

Dari folder `ai-service/` dengan Python 3.11 atau lebih baru:

```powershell
$env:PYTHONPATH = 'src'
python -m replate_benchmark.prepare --input output/restaurant-sales/data_preprocessed.csv --output-dir output/restaurant-sales
```

- `sales-long.csv` berisi satu baris per restoran–menu–tanggal teramati.
  ID restoran adalah label dataset untuk satu outlet anonim di Stuttgart.
  ID menu memakai tujuh nama kolom sumber, tanggal `DEMAND_DATE` diubah
  dari urutan bulan–hari–tahun ke ISO, dan nilai porsi terjual dipertahankan.
  Hanya kolom tanggal dan penjualan tujuh menu yang dibaca untuk output.
- `walk-forward.csv` membekukan 56 tanggal target dari 13 September sampai
  7 November 2015, inklusif. Untuk target H, gunakan observasi dengan tanggal
  antara H−113 dan H−2, inklusif (112 hari kalender). Ambil label uji dari
  tanggal H. Observasi holdout yang lebih awal boleh masuk histori setelah
  melewati cutoff. Artefak ini hanya mendefinisikan jendela evaluasi.
- Validasi sumber menghasilkan 760 tanggal teramati dari 4 Oktober 2013
  sampai 7 November 2015, tujuh menu, 5.320 observasi, 95.429 porsi,
  dan 392 observasi holdout. Ada 56 nilai nol tercatat yang dipertahankan
  dan lima tanggal tanpa observasi yang dibiarkan kosong.

Benchmark ini mengukur prediksi **penjualan teramati** dalam porsi. Dataset
mencakup satu restoran dan tidak menyediakan produksi, surplus, atau status
stockout. Penjualan bisa lebih rendah daripada permintaan ketika stok habis.

### Evaluasi forecast penjualan Stuttgart

Setelah tahap persiapan, jalankan dari folder `ai-service/` dengan dependency
yang sama seperti pipeline AI:

```powershell
$env:PYTHONPATH = 'src'
python -m replate_benchmark.evaluate --input-dir output/restaurant-sales --output-dir output/restaurant-sales
```

Evaluator memeriksa label dan jendela holdout dari kedua CSV tahap persiapan.
`forecast-predictions.csv` menyimpan penjualan aktual dan prediksi per menu,
tanggal, dan model. Prediksi kosong berarti histori tidak cukup.
`forecast-metrics.json` melaporkan metrik keseluruhan dan per menu, baik memakai
semua observasi maupun irisan observasi yang diprediksi ketiga model.
Coverage dihitung terhadap jumlah observasi dalam kelompok tersebut. Mean
Error adalah prediksi dikurangi aktual. Rate dihitung dari prediksi yang
tersedia, dengan hasil tepat tidak dihitung sebagai overprediction atau
underprediction.

Moving Average memakai observasi dalam 14 hari kalender sampai H−2
(H−15 sampai H−2), minimal lima observasi. Adapter Median dan Ridge
meneruskan tanggal aktual dan porsi terjual dalam jendela 112 hari ke fungsi
Replate dengan konfigurasi default. Kedua fungsi dapat memprediksi tanpa data
produksi. Tidak ada kolom produksi, surplus, atau stockout yang diisi.
Ridge mempertahankan konstruksi fitur historis yang sudah ada. Saat fitting,
fitur suatu baris latih boleh memakai observasi sebelum tanggal baris itu
(termasuk sehari sebelumnya jika tersedia). Saat memprediksi target holdout,
seluruh input dan fitting tetap dibatasi sampai H−2. Perbedaan ketersediaan
lag antara baris latih dan target ini merupakan batasan model yang diuji.

Pada 392 observasi Stuttgart, semua model mencapai coverage 100%, sehingga
hasil pada irisan sama dengan hasil keseluruhan. Median memiliki MAE terendah
(5,298 porsi) dan Ridge memiliki RMSE terendah (8,071 porsi).
Jika ambang Replate diterapkan pada penjualan teramati, Ridge memenuhi
minimal 30 pasangan dan coverage 80%, tetapi tidak menurunkan MAE minimal
10% terhadap Median. Keputusan benchmark adalah mempertahankan Median.
Syarat bahwa pasangan bebas sensor stockout belum bisa diverifikasi.
Hasil ini belum memvalidasi prediksi permintaan saat stok habis atau
pengurangan surplus.

### Simulasi kebijakan produksi Stuttgart

Setelah evaluasi forecast, jalankan dari folder `ai-service/`:

```powershell
$env:PYTHONPATH = 'src'
python -m replate_benchmark.simulate --input output/restaurant-sales/forecast-predictions.csv --output-dir output/restaurant-sales
```

Simulator memakai ulang prediksi Moving Average, Median, dan Ridge untuk
392 observasi yang sama. Aturan produksi ditetapkan sebelum simulasi.
Prediksi positif menghasilkan `ceil(prediksi + max(0.10 × prediksi, 1))`.
Prediksi nol menghasilkan produksi nol. Penjualan teramati dipakai sebagai
proksi permintaan. Jumlah terjual simulasi adalah nilai terkecil antara
produksi dan proksi. Selisih di masing-masing sisi adalah surplus dan kekurangan.

`policy-simulation.csv` berisi hasil per tanggal, menu, dan kebijakan.
`policy-metrics.json` berisi total dan rate keseluruhan serta per menu.
Surplus rate memakai total produksi sebagai pembagi. Shortage rate dan
demand fulfillment rate memakai total proksi permintaan sebagai pembagi.
Frekuensi menghitung proporsi observasi yang memiliki surplus atau kekurangan.
Rate atau frekuensi dengan pembagi nol ditulis sebagai `null`.

Pada holdout ini, Median mengurangi surplus simulasi sebanyak 346 porsi
terhadap Moving Average dan menambah kekurangan sebanyak 73 porsi. Ridge
mengurangi surplus sebanyak 122 porsi dan menambah kekurangan sebanyak 29
porsi. Dataset tidak menyediakan histori produksi atau status stockout.
Simulasi tidak mereplikasi batas operasional Replate, seperti cap berbasis
histori produksi dan tambahan buffer untuk stockout. Hasil hanya berlaku
untuk proksi penjualan pada outlet ini.

### Validasi eksternal pada penjualan POS Indonesia

Sumber berlisensi [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
adalah Mychael Maoeretz Engel, Ford Lumban Gaol, Aditya Kurniawan, dan Widodo
Budiharto (2026), *Anonymous Transactional Dataset*, Mendeley Data V2,
[DOI 10.17632/kcgf45y24m.2](https://doi.org/10.17632/kcgf45y24m.2).
Unduh kedua CSV asli ke `output/indonesia-sales/`. CLI memverifikasi SHA-256
dari [metadata file V2](https://data.mendeley.com/public-api/datasets/kcgf45y24m/files?folder_id=root&version=2).

| File sumber | SHA-256 |
|---|---|
| [Products.csv](https://data.mendeley.com/public-files/datasets/kcgf45y24m/files/f7bc2906-5c36-4791-b84e-04ad26f7f80d/file_downloaded) | `09e3d91530797fb0c2c5a214f5660a6e2235521b1cf332382343c75e7708d047` |
| [Transactions.csv](https://data.mendeley.com/public-files/datasets/kcgf45y24m/files/37d9b41e-ef66-4e3d-af99-30e14722cc5e/file_downloaded) | `36f2412969f8241e72b5f3eb395e5af13a7ba042de1e6ecdbe32bee23723ef90` |

Dari folder `ai-service/` dengan environment Python proyek:

```powershell
$env:PYTHONPATH = 'src'
python -m replate_benchmark.indonesia --input-dir output/indonesia-sales --output-dir output/indonesia-sales
```

Pipeline mencocokkan nama dan varian yang tercatat pada item struk dengan
metadata Snacks, memeriksa jumlah item terhadap `TotalItem`, dan menghitung
setiap kemunculan item sebagai satu unit. `sales-long.csv` berisi 3.849
observasi harian, sembilan ID produk asli, dan 27 pasangan outlet–produk.
Hari tanpa transaksi untuk pasangan tersebut tidak diisi nol.

Holdout 6 Agustus–30 September 2025 mencakup 743 observasi. Setiap pasangan
outlet–produk memakai model, konfigurasi, dan cutoff H−113 sampai H−2 yang
sama dengan Stuttgart. `forecast-predictions.csv` menyimpan prediksi per
pasangan dan tanggal. `forecast-metrics.json` memuat metrik keseluruhan,
per outlet, per produk, dan irisan observasi yang diprediksi ketiga model.
Dataset sumber dan keluaran lokal ada di folder yang diabaikan Git.

| Model | Prediksi / 743 | MAE pada 647 observasi bersama | RMSE pada 647 observasi bersama |
|---|---:|---:|---:|
| Moving Average | 653 | 0,640 | 0,856 |
| Median | 707 | 0,631 | 0,972 |
| Ridge | 735 | 0,670 | 0,898 |

Median kembali unggul pada MAE. Moving Average unggul pada RMSE di Indonesia,
sementara Ridge unggul pada RMSE di Stuttgart. Audit aturan pemilihan pada
706 pasangan Median/Ridge mempertahankan Median. Ridge mencakup 98,92% label,
tetapi MAE pada pasangan pembanding tidak turun 10%.

Evaluasi hanya mencakup hari ketika transaksi produk tercatat. Satuannya
adalah unit item POS tanpa verifikasi konversi ke porsi makanan. Status
stockout tidak tersedia, sehingga pasangan bebas sensor dan permintaan
yang tidak terpenuhi belum dapat dinilai. Perbandingan dengan Stuttgart
menggunakan pola peringkat model karena satuan dan karakteristiknya berbeda.

Angka dan keputusan di atas adalah hasil benchmark historis. Default Ridge
pada implementasi saat ini adalah keputusan penggunaan model. Benchmark
tersebut belum menunjukkan kenaikan akurasi dibanding median atau dampak
terhadap penjualan dan surplus di restoran pengguna.

## Menjalankan pipeline melalui API

Dari folder `ai-service/`, gunakan environment Python yang sudah disiapkan.
Set `AI_API_BASE_URL` ke origin backend dan `AI_TRAINING_API_KEY` ke nilai
yang sama dengan konfigurasi backend melalui environment lokal. Origin
non-loopback harus memakai HTTPS.

```powershell
$env:PYTHONPATH = 'src'
$env:AI_API_BASE_URL = 'http://localhost:5000'
python -m replate_ai run-api --restaurant-id 1 --from 2026-09-01 --to 2026-10-26 --target-date 2026-10-27
```

Ganti ID dan tanggal sesuai data restoran. Rentang histori inklusif, maksimal
112 hari, dan berakhir sebelum tanggal target. CLI mengambil histori,
menjalankan model yang sama dengan command `recommend`, lalu mengirim hasil
tanpa file perantara. Opsi `--config` menerima file konfigurasi yang sama
dengan `recommend`. `--generated-at` menetapkan waktu run untuk pengujian.
Jalankan dengan `--synthetic` jika histori berasal dari fixture
`ReplateLocal`. Penanda sintetis dari API juga dipertahankan.

Timeout jaringan adalah 15 detik per operasi I/O. POST dicoba ulang sekali
setelah gangguan koneksi, timeout, atau HTTP 502/503/504 dengan body dan
`generatedAt` yang sama. CLI mengembalikan exit code `2` untuk kegagalan
API atau input, dengan pesan tahap yang gagal tanpa memuat kredensial atau
body error. Jika histori tidak cukup, CLI tetap mengirim daftar `skipped`
dan melaporkan jumlahnya. Ringkasan sukses menghitung hasil yang diakui API,
termasuk hasil lama yang diterima tanpa menimpa baris terbaru.
Jika respons POST hilang, CLI bisa melaporkan kegagalan konfirmasi meski
backend sempat menyimpan hasil. Mengirim ulang hasil lama memerlukan payload
asli yang identik, termasuk `generatedAt`. Retry otomatis mengirim ulang body
yang sama selama eksekusi tersebut.

Menjalankan `run-api` lagi mengambil ulang histori dan menghitung rekomendasi
baru. Gunakan `generatedAt` baru dengan membiarkan CLI menetapkannya otomatis.

Untuk mengulang verifikasi end-to-end, jalankan backend lokal pada port 5053
seperti di bawah, lalu dari folder `backend/`:

```powershell
$env:AI_TEST_PYTHON = (Resolve-Path ../ai-service/.venv/Scripts/python.exe).Path
node --env-file=.env --import tsx scripts/test-ai-training-data-local.ts --run-pipeline
```

Runner membuat histori uji sintetis terisolasi dan membandingkan hasil CLI
dengan baris SQL Server. Bukti tersimpan di
`ai-service/output/pipeline-api.local.synthetic.json`.
Verifikasi end-to-end Ridge pada fixture untuk 27 Oktober 2026 menghasilkan
prediksi 23,8 porsi dan saran produksi 27 porsi. Pengiriman identik dan
pengiriman ulang dari run lama tetap menyisakan satu baris dengan timestamp
terbaru. Restoran dengan histori tidak cukup menghasilkan satu item
`skipped` dan nol baris rekomendasi.

## Kontrak integrasi

### Input: `GET /api/ai/training-data`

Endpoint Express membaca histori dari SQL Server melalui Prisma. Isi
`AI_TRAINING_API_KEY` pada environment backend dengan secret khusus service
(32–256 karakter ASCII tanpa spasi), lalu kirim nilainya lewat header
`x-api-key`. Route hanya terdaftar jika key dikonfigurasi.

Query wajib: `restaurantId` (integer positif), `from` dan `to` (tanggal
`YYYY-MM-DD`). Kedua tanggal inklusif dan maksimal mencakup 112 hari.
Satu respons berisi menu aktif dari satu restoran, catatan dalam rentang tanggal,
dan listing surplus yang terhubung ke catatan tersebut. Menu aktif tanpa histori
tetap dikirim agar bisa diprofilkan. Respons tidak bisa disimpan di HTTP cache.
Key hilang/salah menghasilkan `401`, query tidak valid `400`, dan restoran
tidak ditemukan `404`.

Contoh request

```http
GET /api/ai/training-data?restaurantId=1&from=2026-11-01&to=2026-11-30
x-api-key: <service-key>
```

Contoh respons normal (`200 OK`)

```json
{
  "schemaVersion": "1",
  "synthetic": false,
  "exportedAt": "2026-11-22T19:00:00Z",
  "menus": [{ "menuId": 1, "restaurantId": 1, "name": "Nasi Ayam", "normalPrice": 25000, "isActive": true }],
  "productionRecords": [{ "productionRecordId": 10, "menuId": 1, "productionDate": "2026-11-01",
    "producedQuantity": 40, "soldQuantity": 35, "surplusQuantity": 5, "recordedAt": "2026-11-01T15:00:00Z" }],
  "surplusListings": [{ "surplusListingId": 3, "productionRecordId": 10, "rescuePrice": 12000,
    "initialQuantity": 5, "availableQuantity": 1, "pickupStart": "2026-11-01T09:00:00Z",
    "pickupEnd": "2026-11-01T11:00:00Z", "status": "Closed" }]
}
```

Contoh respons ketika restoran ada dan histori kosong untuk rentang yang
diminta (`200 OK`). Menu aktif tetap dikirim. Jika restoran juga tidak punya
menu aktif, `menus` berisi `[]`.

```json
{
  "schemaVersion": "1",
  "synthetic": false,
  "exportedAt": "2026-11-22T19:00:00.000Z",
  "menus": [{ "menuId": 1, "restaurantId": 1, "name": "Nasi Ayam", "normalPrice": 25000, "isActive": true }],
  "productionRecords": [],
  "surplusListings": []
}
```

Parser Python mewajibkan `menus` dan `productionRecords`. Endpoint juga
mengembalikan `surplusListings` sebagai array, termasuk ketika kosong.
`synthetic: false` menandai ekspor backend. Kualitas data tetap bergantung
pada isi database, dan fixture lokal tidak mewakili penjualan nyata.

### Verifikasi lokal dengan SQL Server

Gunakan `ReplateLocal` pada port `14339`, dengan migration sudah diterapkan.
Siapkan `AI_TRAINING_API_KEY` di `backend/.env`. Jalankan backend verifikasi
dari folder `backend/` pada port terpisah:

```powershell
$env:PORT = '5053'
node --env-file=.env --import tsx src/server.ts
```

Di terminal lain, dari folder `backend/`, jalankan:

```powershell
node --env-file=.env --import tsx scripts/test-ai-training-data-local.ts
```

Runner membuat fixture dengan nama unik dalam satu transaksi dan membiarkannya
di database lokal agar bisa diperiksa. Runner memeriksa autentikasi, filter,
isolasi antarrestoran, dan kecocokan respons HTTP dengan nilai di database,
lalu menyimpan respons API mentah ke `ai-service/output/training-data.local.json`.
Runner juga membuat `training-data.local.synthetic.json` dengan
`synthetic: true` agar laporan evaluasi menandai histori buatan tersebut.

Dari folder `ai-service/`, gunakan environment Python yang sudah disiapkan:

```powershell
$env:PYTHONPATH = 'src'
python -m replate_ai profile --input output/training-data.local.json --output output/profile.local.json --as-of 2026-10-26
python -m replate_ai evaluate --input output/training-data.local.synthetic.json --output output/evaluation.local.json --markdown output/evaluation.local.md
```

Verifikasi lokal menghasilkan 1 menu aktif, 56 catatan produksi, dan 1 listing
surplus dari endpoint. `profile` menerima 56 dari 56 catatan. `evaluate`
membandingkan baseline dan Ridge pada 28 catatan uji kronologis. Fixture sengaja
dibuat untuk membuktikan alur SQL Server → Express → Python, sehingga metriknya
tidak digunakan untuk memilih model produksi.

### Simpan output: `POST /api/ai/recommendations`

Kirim JSON utuh dari CLI `recommend` dengan `Content-Type: application/json`
dan header `x-api-key` yang sama dengan endpoint ekspor. Batas request 256 KB,
dengan maksimum 1.000 item per array `recommendations` dan `skipped`.
Backend memvalidasi metadata per item, menolak menu duplikat dalam satu run,
dan mencocokkan setiap pasangan menu/restoran melalui database.

Kontrak `generatedAt` memakai ISO 8601 dengan zona waktu dan maksimal tiga
digit pecahan detik. CLI mengeluarkan UTC dengan tiga digit dan memotong
mikrodetik ke milidetik tanpa pembulatan. Backend menolak payload dengan
presisi lebih tinggi (`400`). Dua run pada milidetik yang sama dianggap
setara, sehingga baris yang lebih dulu tersimpan dipertahankan.

```json
{
  "schemaVersion": "1", "synthetic": false, "modelVersion": "ridge-v0.1.0",
  "generatedAt": "2026-11-22T19:00:00+00:00", "targetDate": "2026-11-23",
  "recommendations": [{ "menuId": 1, "restaurantId": 1, "targetDate": "2026-11-23",
    "predictedDemand": 22.0, "recommendedQuantity": 27, "insight": "Perkiraan permintaan 22 porsi …",
    "modelVersion": "ridge-v0.1.0", "generatedAt": "2026-11-22T19:00:00+00:00" }],
  "skipped": [{ "menuId": 6, "restaurantId": 2, "code": "INSUFFICIENT_DATA", "reason": "…" }],
  "validationIssues": [{ "productionRecordId": 7, "menuId": 1, "productionDate": "…", "code": "INCONSISTENT_TOTAL", "message": "…" }],
  "config": { "predictor": "ridge", "buffer_ratio": 0.1 }
}
```

Setiap rekomendasi membawa versi model yang benar-benar menghasilkan prediksi.
Ridge memakai `ridge-v0.1.0`. Median memakai `baseline-median-v0.1.0` dengan
awalan default. Run dengan satu versi menyalin versi itu ke metadata tingkat
atas. Run Ridge yang menghasilkan rekomendasi Ridge dan median memakai
`mixed-v0.1.0` di tingkat atas, sementara database menyimpan versi masing-masing
menu. Jika seluruh menu dilewati, versi tingkat atas mengikuti konfigurasi
prediktor.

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

Backend melakukan upsert pada `@@unique([menuId, targetDate])` dalam satu
transaksi. UPDATE hanya berlaku jika `generatedAt` yang masuk lebih baru
daripada nilai tersimpan. Jika belum ada baris, backend membuatnya. Request
dengan timestamp lebih lama atau sama tetap menerima respons sukses dan
membiarkan baris yang sudah tersimpan. Jika ada pasangan menu/restoran yang
salah, seluruh run ditolak.
Baris `skipped` dengan kode `INSUFFICIENT_DATA` dihitung dalam respons tanpa
membuat atau menghapus rekomendasi. `config` dan `validationIssues` diterima
sebagai metadata run. Respons sukses berupa `200` dengan
`{"saved":1,"skipped":1}`. `saved` menghitung item rekomendasi yang diterima,
termasuk item dengan timestamp lebih lama atau sama yang tidak mengubah baris.
Key salah atau hilang menghasilkan `401`,
payload atau pasangan menu/restoran tidak valid `400`, dan body di atas batas
`413`. Payload `synthetic: true` hanya diterima oleh backend dengan
`ReplateLocal` pada alamat loopback port 14339.

Untuk uji lokal, jalankan backend pada port 5053 seperti bagian verifikasi
ekspor histori. Dari folder `backend/` gunakan Python dari virtual environment
AI dan jalankan runner:

```powershell
$env:AI_TEST_PYTHON = (Resolve-Path ../ai-service/.venv/Scripts/python.exe).Path
node --env-file=.env --import tsx scripts/test-ai-recommendations-local.ts
```

Runner menyiapkan menu uji terisolasi, memakai CLI Python untuk membuat payload
sintetis, mengirimnya melalui HTTP, dan memeriksa baris SQL Server lewat
Prisma. Bukti JSON tersimpan di `ai-service/output/` dengan nama berakhiran
`.local.synthetic.json`.

Pada verifikasi lokal sebelumnya, dua pengiriman serentak masing-masing menerima HTTP
`200` dan menghasilkan satu baris untuk menu dan tanggal yang sama. Pengiriman
berikutnya mengubah jumlah dari 27 menjadi 28 dengan ID baris yang sama. Menu
tanpa histori tidak memiliki baris rekomendasi, dan request dengan pasangan
menu/restoran yang salah ditolak tanpa mengubah baris yang tersimpan.
Runner juga memeriksa urutan A → B → retry A, pengiriman dengan timestamp sama
dan isi berbeda, penolakan presisi submilidetik, serta dua request serentak
dengan selisih satu milidetik untuk tanggal yang belum memiliki rekomendasi.

### Dashboard owner

`GET /api/owner/restaurants/:restaurantId/production-recommendations?date=YYYY-MM-DD`
memakai JWT owner dan mengembalikan `404` untuk restoran yang bukan miliknya.
Respons berisi `targetDate` dan array `menus`. Setiap menu aktif memiliki
`menuId`, `menuName`, dan `recommendation` yang berisi perkiraan permintaan,
jumlah produksi, penjelasan, versi model, dan waktu pembuatan. Nilainya
`null` jika tidak ada baris untuk tanggal itu. Key internal AI hanya dipakai
oleh pipeline.

Halaman Insight AI (`/owner/insight/`) menampilkan hasil untuk restoran dan tanggal yang dipilih,
dengan default besok WIB. Tanggal yang sudah berlalu ditandai sebagai arsip.
Jika menu tidak punya hasil, UI menyatakan rekomendasi belum tersedia dan
menyebut histori kurang sebagai kemungkinan. Database hanya menyimpan
rekomendasi yang dihasilkan, sehingga ketiadaan baris tidak membuktikan
pipeline sudah berjalan dan melewati menu tersebut.

Untuk membuat data demo sintetis, jalankan backend lokal dan runner berikut
dari folder `backend/` seperti pada verifikasi sebelumnya:

```powershell
$env:AI_TEST_PYTHON = (Resolve-Path ../ai-service/.venv/Scripts/python.exe).Path
node --env-file=.env --import tsx scripts/test-ai-training-data-local.ts --verify-dashboard
```

Runner memanggil `run-api` dan memeriksa rekomendasi melalui Prisma dan API
owner. Bukti tanpa kredensial ada di `ai-service/output/owner-dashboard.local.synthetic.json`.
Untuk cek browser, masuk dengan akun fixture di
`ai-service/output/owner-dashboard.session.local.json` atau akun owner dengan
rekomendasi sendiri. Email fixture baru memakai nomor yang masih tersedia,
mulai dari `demo1@replate.test`. Di Insight AI, pilih **Dapur Demo 1** dan tanggal target
`2026-10-27` untuk fixture baru. Periksa jumlah porsi dan label arsip, lalu ganti
ke tanggal yang belum memiliki rekomendasi. Pilih **Dapur Demo 2** untuk melihat
status histori belum cukup. File sesi
lokal berisi kredensial dan diabaikan Git.

Verifikasi Edge untuk fixture Ridge menampilkan estimasi 24 porsi setelah
pembulatan tampilan, saran produksi 27 porsi, dan tooltip Ridge dengan prediksi
23,8 porsi. Pengujian dashboard sebelumnya juga mencakup loading, tanggal
kosong, perpindahan restoran, serta error dan coba lagi. API mengembalikan
`401` tanpa JWT dan `404` untuk owner lain.

### Batch harian

`GET /api/ai/restaurants` memakai `x-api-key` dan mengembalikan
`{"restaurants":[{"restaurantId":1}]}` untuk restoran yang memiliki minimal
satu menu aktif. Status buka/tutup marketplace tidak menentukan kelayakan.
Histori diproses satu restoran per giliran, memakai pipeline yang sama dengan
`run-api`. Batch menggunakan **besok WIB** sebagai target dan paling banyak
112 hari histori **sampai kemarin WIB** agar data hari berjalan tidak dihitung.
Seluruh restoran dalam satu batch memakai rentang dan `generatedAt` yang
sama, dihitung sekali saat batch mulai di zona Asia/Jakarta.

Backend membaca histori produksi dan data surplus dari SQL Server melalui
`GET /api/ai/training-data`. AI menghitung rekomendasi porsi per menu dan
mengirim hasil ke `POST /api/ai/recommendations`. Backend menyimpannya ke
`ProductionRecommendation` dengan pasangan menu dan tanggal target yang unik.
Dashboard owner membaca hasil melalui endpoint owner yang dijelaskan di atas.

Set `AI_API_BASE_URL` dan `AI_TRAINING_API_KEY` seperti pada `run-api`,
lalu jalankan dari `ai-service/`:

```powershell
$env:PYTHONPATH = 'src'
python -m replate_ai run-batch
```

Untuk data uji lokal, pakai `--synthetic` dan batasi batch dengan
`--restaurant-id <ID>` untuk setiap restoran fixture. CLI menulis progres
tanpa kredensial ke stderr dan ringkasan JSON ke stdout. Exit code `0` berarti
batch selesai tanpa kegagalan, `1` berarti ada restoran gagal, dan `2`
berarti batch tidak bisa dimulai. Histori kurang dihitung sebagai `skipped`.
Kegagalan per restoran dicatat, lalu batch melanjutkan restoran berikutnya.
Retry POST memakai payload identik. Jika batch manual bertumpuk dengan
batch lain, query SQL mempertahankan satu baris per menu/tanggal dan hanya
menerima perubahan dengan timestamp lebih baru. Rekomendasi yang sudah ada
tetap tersedia jika run berikutnya melewati menu karena histori kurang.

Untuk verifikasi end-to-end sintetis, jalankan backend
lokal di port 5053 seperti di atas, lalu dari `backend/`:

```powershell
$env:AI_TEST_PYTHON = (Resolve-Path ../ai-service/.venv/Scripts/python.exe).Path
node --env-file=.env --import tsx scripts/test-ai-training-data-local.ts --verify-batch
```

Runner membuat data sintetis tersendiri, menjalankan beberapa batch termasuk
dua proses serentak, dan membandingkan endpoint owner dengan baris SQL Server.
Bukti: `ai-service/output/batch-api.local.synthetic.json`.
Pada verifikasi sebelum Ridge menjadi default, batch untuk target 2 Desember
2026 menyimpan 25 porsi untuk **Dapur Demo 1** dan melewati satu menu di
**Dapur Demo 2**. Edge menampilkan keduanya pada tanggal target otomatis.
Verifikasi Ridge berikutnya memeriksa batch campuran. Versi Ridge dan median
tersimpan per menu, dan dua proses serentak mempertahankan satu baris per
menu dan tanggal target dengan timestamp terbaru.

### Deployment AI di Azure VM

Service `ai` di [Docker Compose](../deploy/compose.yml) berjalan sekali per
batch. Container berbagi jaringan dengan backend sehingga dapat memakai
`AI_API_BASE_URL=http://localhost:5000`. Compose memasok `AI_TRAINING_API_KEY`
yang sama ke kedua service dari `deploy/.env`, serta meneruskan
`AI_PREDICTOR` ke container AI dengan default `ridge`. Batch deployment memakai
112 hari histori secara default. Jika diperlukan, teruskan
`AI_BATCH_HISTORY_DAYS` secara eksplisit ke container dengan nilai 1–112.

[Workflow deployment](../.github/workflows/main.yml) menjalankan tes Python,
backend, dan frontend. Job deployment untuk `main` membangun image backend,
web, dan AI, memperbarui layanan yang berjalan, dan menunggu health check
backend sambil memegang lock yang sama dengan cron. Service AI dijalankan
sekali per batch melalui profil `ai`.

Setelah backend siap, jalankan dari direktori `deploy/` pada VM. Ganti
`ID_RESTORAN` dengan ID numerik restoran uji, tanpa opsi `--synthetic`.

```sh
flock -w 300 "$HOME/replate-ai/batch.lock" sudo -n docker compose --profile ai run --rm -T ai python -m replate_ai run-batch --restaurant-id ID_RESTORAN
```

Untuk menjalankan semua restoran yang memenuhi syarat, gunakan
runner cron setelah image AI dibangun. Image perlu dibangun ulang saat kode
atau dependency AI berubah.

Tim menyepakati cron VM untuk [issue #71](https://github.com/violinmulyaputra/Replate-Senpro/issues/71).
Deployment VM menjalankan CLI langsung. Timer Azure Functions tersedia
sebagai alternatif di [function_app.py](function_app.py) dengan
`AI_BATCH_SCHEDULE_UTC=0 0 19 * * *` untuk jadwal yang sama. Gunakan satu
scheduler aktif per lingkungan.

Cron aktif pada VM dengan zona waktu `Etc/UTC`. Entri harian berikut
terpasang pada crontab `azureuser`.

```cron
0 19 * * * /home/azureuser/replate-ai/run-batch.sh >> /home/azureuser/replate-ai/cron.log 2>&1
```

Runner aktual berpindah ke `$HOME/Replate-Senpro/deploy`, mengambil lock
`$HOME/replate-ai/batch.lock`, lalu menjalankan
`sudo -n docker compose --profile ai run --rm -T ai </dev/null`. Runner
mencatat `START` dan `END exit=<kode>` dengan timestamp UTC serta meneruskan
exit code batch. Saat lock sedang dipakai, runner mencatat `SKIP` dan
mengembalikan kode 75 tanpa baris `END`.

- `19.00 UTC` sama dengan `02.00 WIB` hari berikutnya.
  Run 3 Desember pukul 02.00 WIB menargetkan
  4 Desember dengan histori sampai 2 Desember. Batch memakai tanggal WIB saat
  mulai dan tidak mengejar jadwal yang terlewat ketika VM mati.
- Hindari menjalankan batch manual bersamaan dengan cron atau deploy ulang
  backend. Pastikan akun cron bisa membaca environment dan
  menulis log. Periksa exit code serta ringkasan `target_date`, `history_to`,
  `recommendations`, `skipped`, dan `failed`. Exit 0 bisa menghasilkan nol
  rekomendasi. Rotasi log agar ukurannya terkendali.
- Dashboard menampilkan status belum tersedia ketika tidak ada hasil untuk
  menu dan tanggal yang dipilih. Histori yang kurang muncul sebagai `skipped`
  di batch. Penyimpanan hanya mencatat rekomendasi yang berhasil dibuat, sehingga
  dashboard belum bisa membedakan histori kurang dari batch yang belum berjalan.

#### Rollback prediktor

1. Atur `AI_PREDICTOR=median` di `deploy/.env`. Container batch berikutnya akan
   menerima pengaturan itu. Untuk Azure Functions, gunakan pengaturan yang
   sama pada Function App.
2. Jika hasil tanggal target batch saat ini perlu diganti, jalankan batch
   manual dengan lock. Pastikan hasil yang baru memakai versi
   `baseline-median-v0.1.0` saat awalan default digunakan. Baris lama hanya
   ditimpa oleh run dengan `generatedAt` lebih baru.
3. Hapus pengaturan atau ubah kembali ke `AI_PREDICTOR=ridge` untuk memakai
   Ridge pada batch berikutnya.

#### Status pengujian

Build image AI dan smoke test lokal terbaru berhasil dengan pandas 3.1.2 dan
scikit-learn 1.9.1. Deployment Ridge ke Azure belum dilakukan.

Tabel berikut merekam pengujian issue #71 sebelum Ridge menjadi prediktor
default.

| Pemeriksaan | Status |
|---|---|
| Audit kompatibilitas AI dengan Compose dan suite unit AI | Terverifikasi. Konfigurasi image, koneksi, dan autentikasi sesuai. **90 tes lulus** dengan `python -B -m pytest -p no:cacheprovider` pada virtual environment lokal. |
| Batch manual dan database Azure | Dua run manual selesai dengan exit code `0`. Dua restoran diproses, menghasilkan dua rekomendasi dan tiga menu dilewati. Pemeriksaan database tidak menemukan duplikasi pasangan `menuId` dan `targetDate`. Nilai `generatedAt` diperbarui setelah batch ulang. |
| Dashboard Azure | Tanggal default besok WIB, pemilihan tanggal manual, dan kondisi kosong berhasil diuji. Tanggal target, alasan rekomendasi, versi model, dan waktu pembuatan tampil. |
| Cron Azure | Jadwal sementara berhasil pada 3 Desember 2026 pukul 09.43 UTC (16.43 WIB) dengan `END exit=0`. Entri sementara sudah dihapus. Jadwal harian 02.00 WIB tetap terpasang dan eksekusi pertamanya masih menunggu. |
| Workflow deployment | Commit [`1a1a6851`](https://github.com/violinmulyaputra/Replate-Senpro/commit/1a1a685101e7e8286cd69eae4097d3d7084a48e2) menambahkan build image AI saat deploy. Job deploy dan health check lulus pada [run #125](https://github.com/violinmulyaputra/Replate-Senpro/actions/runs/47080371588). |

Histori pengujian merupakan data uji yang dimasukkan melalui aplikasi Azure,
termasuk histori **Dapur Demo AI** pada periode **28 November–2 Desember 2026**.
Hasil ini menguji alur aplikasi. Akurasi pada data penjualan nyata belum diukur.

- **Burger Bangor · Bangor Sultan** menampilkan rekomendasi 28 porsi dengan
  prediksi permintaan 25 porsi.
- **Dapur Demo AI · Nasi Goreng** menampilkan rekomendasi 29 porsi dengan
  prediksi permintaan 26 porsi.
- **Ayam Geprek** belum menampilkan rekomendasi. Satu tanggal belum tercatat,
  sehingga tersedia empat hari histori. Ini konsisten dengan batas minimum
  model untuk jalur histori terbaru, yaitu lima observasi valid. Penyebab
  internal pipeline belum diperiksa langsung.
- **Mie Ayam** belum memiliki histori produksi dan belum menampilkan rekomendasi.

## Asumsi dan batasan

- Verifikasi lokal memakai fixture sintetis melalui SQL Server. Akurasi pada
  histori penjualan nyata belum dievaluasi.
- Permintaan = penjualan harga normal; hari sold-out merupakan batas bawah (belum dikoreksi secara statistik,
  hanya buffer tambahan dan peringatan di insight).
- Tidak memakai faktor eksternal (cuaca, libur, event) sesuai scope.
- Menu dengan riwayat kurang tidak mendapat rekomendasi (kolom Prisma tidak nullable).
- Ridge dilatih per menu pada setiap run. Waktu fitting pada skala production
  belum diukur.
- Rekomendasi bersifat saran dan tidak mengunci jumlah produksi owner.
