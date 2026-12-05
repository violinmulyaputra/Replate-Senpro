> Arsip pengujian lokal sebelum Ridge menjadi prediktor utama. Perintah dan nama file di bawah merekam kondisi saat itu.

# Eksperimen integrasi Ridge Regression di ReplateLocal

Branch lokal `experiment/ml-integration` berawal dari `origin/main` yang tersedia di repo pada commit `1328fd094309a89f1afce6b7a6208be8b69603da`. Worktree bersih sebelum branch dibuat. Pengujian memakai SQL Server lokal `ReplateLocal` pada `127.0.0.1:14339`. Fixture dibuat pada akun, restoran, dan menu khusus pengujian.

## Arsitektur dan perubahan

Sebelumnya, Python mengambil histori produksi per restoran lewat API, memvalidasi data, dan memprediksi penjualan dengan median hari yang sama atau median periode terbaru. Ridge hanya dipakai oleh evaluator. API menyimpan satu versi model dari metadata run untuk setiap hasil. Dashboard owner mengambil rekomendasi untuk restoran dan tanggal terpilih dari backend.

Dengan `predictor: ridge`, Python menjalankan fitting Ridge per menu aktif. Jika histori atau fitur target kurang, fitting gagal, atau prediksi tidak finite, pipeline memakai median. Jika median juga kekurangan data, menu dilewati dengan `INSUFFICIENT_DATA`. Model yang menghasilkan prediksi menentukan versi dan insight tiap menu. Run campuran mendapat versi agregat `mixed-experiment`. API menyimpan versi tiap menu dengan transaksi dan aturan upsert yang sama. Dashboard menggunakan kontrak owner yang sudah ada, termasuk angka prediksi, jumlah produksi, dan insight. Skema Prisma dan dependency proyek tetap sama. Workflow batch Azure tetap memakai konfigurasi default.

| File | Perubahan |
| --- | --- |
| `ai-service/src/replate_ai/config.py` | Pilihan median atau Ridge dan validasi konfigurasi |
| `ai-service/src/replate_ai/recommend.py` | Pemilihan prediktor, fallback, versi, dan insight |
| `ai-service/src/replate_ai/sklearn_model.py` | Menolak keluaran non-finite sebelum membatasi hasil negatif |
| `ai-service/src/replate_ai/api_client.py`, `batch.py`, `cli.py` | Opsi konfigurasi satu restoran dan batch, dibatasi ke API loopback dengan penanda sintetis |
| `ai-service/fixtures/synthetic/ridge-experiment.config.json` | Konfigurasi eksperimen |
| `ai-service/tests/test_pipeline.py` | Fitting melalui pipeline, hasil campuran, dan fallback saat model gagal |
| `backend/src/ai-recommendations.ts`, `ai-recommendation-store.ts` | Validasi run campuran dan persistensi versi tiap menu |
| `backend/src/ai-recommendations.test.ts` | Regresi validasi versi campuran dan pembatasan lokal |
| `backend/scripts/test-ai-training-data-local.ts` | Opsi Ridge, perbandingan langsung dengan median, dan pemeriksaan owner API serta batch |
| `docs/eksperimen-integrasi-ridge-lokal.md` | Laporan dan reproduksi |

## Histori dan fitting

Ridge memakai `alpha=1`. Setiap baris fitur hanya memakai tanggal sebelum tanggal label. Fitur meliputi median hari sejenis, median dan rata-rata jendela terakhir, penjualan terakhir, hari dalam minggu, serta jeda dari produksi terakhir. Model membutuhkan 21 baris training dengan fitur lengkap dan lag target yang tersedia. Untuk histori harian lengkap dengan konfigurasi default, 28 observasi cukup karena tujuh hari pembuka belum memiliki lag hari sejenis. Cutoff validasi berada satu hari sebelum target. Model juga menyaring tanggal target dan sesudahnya secara langsung. API batch memakai batas histori hingga kemarin WIB dan maksimum 112 hari.

Keluaran negatif dibatasi ke nol. Prediksi nol menghasilkan rekomendasi nol. Pipeline memakai aturan buffer, tambahan saat ada stok habis, pembulatan, dan batas produksi yang sudah ada. Pada Ridge, hitungan stok habis berasal dari histori teramati sebelum target. Penjualan pada hari stok habis merupakan batas bawah permintaan. Jumlah rekomendasi default dibulatkan ke atas dan dibatasi dua kali produksi tertinggi dalam jendela pembatas.

## Evaluasi kronologis

Evaluator lama dijalankan ulang pada fixture sintetis seed 42 untuk 1 September sampai 22 November 2026. Terdapat 244 baris observasi, termasuk 80 tersensor.

| Model | Prediksi | Cakupan | MAE | RMSE | WAPE |
| --- | ---: | ---: | ---: | ---: | ---: |
| Median | 237 | 97,1% | 3,98 | 5,09 | 16,1% |
| Ridge | 229 | 93,9% | 4,54 | 5,65 | 18,3% |

Pada 153 baris tak tersensor yang diprediksi kedua model, MAE median 3,85 dan Ridge 4,43 porsi. Keputusan evaluator adalah `keep baseline`. Hasil baru tersimpan di `ai-service/output/ridge-experiment-evaluation.md` dan file JSON pasangannya. Artefak benchmark sebelumnya tetap tersedia.

## Bukti ReplateLocal

Runner membuat 56 hari histori sintetis. Untuk target 27 Oktober 2026, median yang disimpan lebih dulu memberi 21,50 porsi. Ridge kemudian memberi 23,80 porsi dengan saran produksi 27 porsi dan versi `ridge-experiment-v0.1.0`. REST API menyimpan hasil pada baris Prisma yang sama. Replay dengan timestamp sama dan lebih lama mempertahankan hasil terbaru. Restoran dengan satu catatan diberi status histori tidak cukup dan tidak mendapat baris rekomendasi.

Owner API mengembalikan angka, insight, versi, dan timestamp yang sama dengan SQL Server. Akses tanpa autentikasi ditolak dengan 401 dan owner lain ditolak dengan 404. Runner juga memeriksa respons menu tanpa rekomendasi. Bukti tersimpan di `ai-service/output/pipeline-api.local.synthetic.json` dan `ai-service/output/owner-dashboard.local.synthetic.json`.

Edge headless membuka halaman Insight AI dengan sesi owner fixture dan memilih tanggal 27 Oktober 2026. Baris menu menampilkan perkiraan **24 porsi** setelah pembulatan tampilan dan saran **27 porsi**. Tooltip menyatakan regresi Ridge dengan 56 hari penjualan. Tangkapan layar disimpan di `ai-service/output/ridge-browser.local.png`.

Batch Ridge diuji dengan satu restoran yang memenuhi syarat, satu restoran dengan histori kurang, dan satu restoran tanpa menu aktif. Batch parsial melaporkan 2 sukses dan 1 gagal sesuai fixture. Dua batch yang tumpang tindih menyisakan satu baris dengan timestamp terbaru, versi Ridge, dan rekomendasi 29 porsi pada target 5 Desember 2026. Bukti tersimpan di `ai-service/output/batch-api.local.synthetic.json`.

## Reproduksi

1. Pastikan `backend/.env` lokal menunjuk ke `ReplateLocal` di port 14339, migrasi sudah diterapkan, dan API key lokal tersedia melalui environment. Gunakan backend pada port 5053.
2. Jalankan backend dari direktori `backend` dengan build TypeScript yang sudah ada, lalu `$env:PORT='5053'; node --env-file=.env dist/server.js`. Set `AI_TEST_PYTHON` ke executable Python dari virtualenv lokal.
3. Dari direktori `backend`, jalankan `node --env-file=.env --import tsx scripts/test-ai-training-data-local.ts --verify-dashboard --verify-ridge`. Gunakan `--verify-batch --verify-ridge` untuk skenario batch.
4. Arahkan `NEXT_PUBLIC_API_URL` ke `http://127.0.0.1:5053`, buka frontend lokal pada origin yang diizinkan backend, dan masuk dengan akun fixture dari file sesi lokal. Pada halaman Insight AI, pilih 27 Oktober 2026. Simpan file sesi di direktori output lokal.
5. Untuk CLI biasa, pakai `--config fixtures/synthetic/ridge-experiment.config.json` dari direktori `ai-service`. Tambahkan `--synthetic` untuk `run-api` dan `run-batch`. Batasi batch ke ID restoran fixture dengan `--restaurant-id`. Hilangkan `--config` atau gunakan `"predictor": "median"` untuk kembali ke median. Rekomendasi yang sudah tersimpan mengikuti upsert berdasarkan timestamp.

## Hasil pengujian

| Pemeriksaan | Hasil |
| --- | --- |
| Suite Python sebelum perubahan | 90 lulus saat dijalankan dari `ai-service`. Eksekusi dari root awalnya gagal mengimpor `function_app`. |
| Suite backend sebelum perubahan | 76 lulus dan satu tes auth melewati timeout 5 detik. |
| Suite frontend sebelum dan sesudah perubahan | 20 lulus. |
| Suite Python setelah perubahan | 92 lulus, termasuk fallback saat histori kurang atau fitting gagal, cutoff, dan prediksi nol. Suite mengeluarkan peringatan deprecation Pandas. |
| Suite backend setelah perubahan | 78 lulus dengan timeout 20 detik, termasuk validasi run campuran dan pembatasan lingkungan. |
| Typecheck dan build backend | Lulus. |
| Lint, typecheck, dan build frontend | Lulus. Typecheck dan build dijalankan kembali setelah dua paket GSAP dari lockfile ditambahkan ke dependency lokal. Build mengambil font Google dan mengekspor 25 halaman statis. |
| API, Prisma, isolasi owner, upsert, dan batch | Lulus pada ReplateLocal. |
| Dashboard owner di browser | Lulus di Edge headless. Baris menu dan tooltip diperiksa pada tanggal fixture. |

Pada sesi sandbox ini, loader `tsx` gagal saat memanggil `os.userInfo()` dengan `uv_os_get_passwd ENOMEM`. Backend kemudian dijalankan dari hasil kompilasi. Runner TypeScript yang sama ditranspilasi ke `backend/dist` untuk pelaksanaan uji, dengan path impor diarahkan ke hasil kompilasi backend.

## Kelayakan

Jangan mengganti prediktor default berdasarkan evaluasi ini. Ridge layak sebagai eksperimen lokal dan berhasil menghasilkan output yang berbeda dari median. Pengukuran ini terbatas pada fixture sintetis. Untuk mempertimbangkan perubahan production, diperlukan evaluasi kronologis yang mewakili variasi menu dan restoran, termasuk efek data tersensor, serta pemeriksaan waktu fitting dalam batch yang representatif.
