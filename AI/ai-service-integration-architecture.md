# AI Service Integration Architecture

> Dokumen ini membahas **AI Production Recommendation**. AI Food Safety Classifier dibahas terpisah.

## 1. AI Framework

AI Production Recommendation memakai **Python** dengan **Scikit-Learn** untuk model dan **pandas** untuk mengolah data.

## 2. Inference Mechanism

Timer Azure memakai pengaturan `AI_BATCH_SCHEDULE_UTC`. Jadwal yang disarankan
adalah `0 0 19 * * *`, setara **02.00 WIB**. Batch menargetkan besok WIB
dan memakai histori sampai kemarin WIB. Target, rentang, dan timestamp
diambil dari waktu awal batch, termasuk saat timer terlambat.


## 3. Hosting (Deployment)

AI Service berjalan di **Azure Functions** (Python) dengan **timer trigger**. Timer trigger inilah yang menjadi penjadwalnya, jadi tidak perlu layanan penjadwal terpisah. Azure Functions dipilih karena pekerjaannya berkala dan singkat, sehingga tidak perlu server yang menyala terus.

Komponen yang perlu digambar di diagram cloud:

| Komponen | Layanan Azure | Peran |
|---|---|---|
| AI Service | Azure Functions (timer trigger) | Mengambil data dan menjalankan pipeline rekomendasi per restoran |
| Backend API | Azure App Service | Menyediakan data ke AI Service dan menyimpan hasilnya |
| Database | Azure SQL Database | Menyimpan data; hanya diakses oleh Backend API |

## 4. Pelatihan Model

Batch memakai baseline median dari pipeline yang ada. Model scikit-learn
tersedia sebagai pembanding evaluasi. Batch memakai histori terbaru tanpa
menyimpan file model.

Setiap hasil diberi `model_version` sebagai penanda versi pendekatan yang dipakai.

## 5. Input Data

AI Service memperoleh data input melalui Backend API, bukan mengakses database secara langsung.

Data yang digunakan:
- `PRODUCTION_RECORD`
- `MENU` (hanya menu aktif)
- `SURPLUS_LISTING`

Penggabungan dan pembersihan data dilakukan oleh AI Service, mengikuti Dataset Schema.

## 6. Output and Data Persistence

AI Service mengirim hasil rekomendasi ke Backend API. Backend API yang menyimpannya ke tabel `PRODUCTION_RECOMMENDATION`.

Data yang dikirim per menu: `menu_id`, `target_date`, `predicted_demand`, `recommended_quantity`, `insight`, `model_version`, `generated_at`. Kolom `recommendation_id` dibuat otomatis oleh database.

Kalau rekomendasi untuk `menu_id` dan `target_date` yang sama sudah ada, Backend API **memperbarui** barisnya, bukan menambah baris baru. Ini supaya aman kalau AI Service terpanggil dua kali.

## 7. Backend API untuk AI Service

Endpoint ekspor histori dan penyimpanan hasil sudah tersedia di Express.
CLI `python -m replate_ai run-api` menghubungkan keduanya dalam satu proses.
CLI mengambil origin backend dari `AI_API_BASE_URL` dan key dari environment.

| Endpoint | Fungsi |
|---|---|
| `GET /api/ai/restaurants` | Menemukan ID restoran dengan minimal satu menu aktif |
| `GET /api/ai/training-data` | Mengekspor menu aktif dan histori produksi serta listing terkait melalui Prisma, dengan filter wajib `restaurantId`, `from`, dan `to` (maksimal 112 hari inklusif) |
| `POST /api/ai/recommendations` | Memvalidasi output pipeline dan kepemilikan menu, lalu melakukan upsert per menu dan tanggal target melalui Prisma dalam satu transaksi. Hanya timestamp `generatedAt` yang lebih baru dapat memperbarui baris yang sudah ada |

**Autentikasi:** endpoint internal diaktifkan melalui environment variable `AI_TRAINING_API_KEY` dan memeriksa header `x-api-key`. Untuk verifikasi lokal gunakan konfigurasi environment backend. Saat di-deploy, key dapat dikelola melalui App Settings.

Item `INSUFFICIENT_DATA` dalam `skipped` divalidasi terhadap restoran dan dihitung pada respons tanpa mengubah tabel rekomendasi.
Pipeline mengirim `generatedAt` dalam UTC dengan presisi milidetik. Backend
membandingkannya dalam transaksi. Timestamp yang sama mempertahankan hasil
yang sudah tersimpan.

## 8. Integration Flow

1. Timer trigger menjalankan AI Service sesuai jadwal.
2. AI Service meminta daftar restoran lalu mengambil histori tiap restoran melalui API internal.
3. Backend API mengambil data dari Azure SQL Database.
4. AI Service membersihkan data, membentuk fitur, dan menghitung rekomendasi dengan baseline yang sudah tersedia.
5. AI Service mengirim hasil ke Backend API (`POST /api/ai/recommendations`).
6. Backend API menyimpan hasil ke `PRODUCTION_RECOMMENDATION`.
7. Dashboard owner mengambil rekomendasi per tanggal melalui
   `GET /api/owner/restaurants/:restaurantId/production-recommendations?date=YYYY-MM-DD`.
   Express memeriksa JWT dan kepemilikan restoran sebelum membaca data melalui Prisma.

## 9. AI Development Flow

Proses pengembangan AI Production Recommendation terdiri dari beberapa tahap:

1. Mengambil data historis produksi, penjualan, dan surplus dari Backend API.
2. Melakukan preprocessing dan menyiapkan data untuk model.
3. Melatih model menggunakan Scikit-Learn berdasarkan data historis.
4. Melakukan inference untuk menghasilkan prediksi permintaan.
5. Menghasilkan rekomendasi jumlah produksi untuk periode berikutnya.
6. Mengirim hasil rekomendasi ke Backend API untuk disimpan.
