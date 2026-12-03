# Evaluasi AI Production Recommendation Replate

[Issue #70](https://github.com/violinmulyaputra/Replate-Senpro/issues/70) · Tahap 7.1–7.6 · 2 Desember 2026

## Tujuan dan lingkup

Evaluasi ini membandingkan Moving Average, Median Replate, dan Ridge Regression untuk memprediksi penjualan harian. Benchmark Stuttgart juga menguji dampak tiga kebijakan produksi dalam simulasi dengan penjualan teramati sebagai proksi permintaan. Benchmark POS Indonesia memeriksa apakah pola performa bertahan pada data yang lebih renggang. Validasi pengurangan surplus aktual memerlukan histori produksi, penjualan, surplus, dan ketersediaan stok dari operasi restoran.

## Feasibility dan sumber data

| Kandidat | Keputusan |
|---|---|
| Canteen Waste Analytics dan Zenodo Finland | Dikeluarkan dari evaluasi utama karena batas kecukupan histori atau ketersediaan target penjualan yang sesuai. |
| Reduce Foodwaste Dataset | Kuantitas berskala dan granularitas per toko membatasi penggunaan untuk evaluasi harian per menu dalam satuan asli. |
| Hostel Mess / Food Demand Forecasting | Granularitas mingguan dan keterbatasan label test aktual membatasi perbandingan harian. Label mingguan tidak dipecah menjadi angka harian. |
| Restaurant Sales Data with Features V1 | Benchmark utama. Penjualan harian tujuh produk dalam porsi, dengan histori cukup untuk backtest dan proksi permintaan untuk simulasi. |
| Anonymous Transactional Dataset V2 | Benchmark eksternal. POS UMKM F&B Indonesia menyediakan identitas outlet dan produk serta kuantitas item yang dapat diagregasi harian. |

| Karakteristik | Stuttgart | UMKM Indonesia |
|---|---|---|
| Sumber | Fabian Taigel (2019), [Mendeley V1, DOI 10.17632/xv5kp6mxv7.1](https://doi.org/10.17632/xv5kp6mxv7.1) | Mychael Maoeretz Engel, Ford Lumban Gaol, Aditya Kurniawan, dan Widodo Budiharto (2026), [Mendeley V2, DOI 10.17632/kcgf45y24m.2](https://doi.org/10.17632/kcgf45y24m.2) |
| Lisensi | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Rentang dan granularitas | 4 Oktober 2013–7 November 2015. Satu restoran, 7 menu, 760 tanggal teramati, 5.320 observasi dan 95.429 porsi | 2 Januari–30 September 2025. Tiga outlet, 9 produk Snacks, 27 pasangan outlet–produk, 3.849 observasi agregat dalam unit item POS |
| Kecukupan histori | 760 observasi per menu dan 112 hari teramati dalam setiap jendela target holdout | 89–200 observasi per pasangan. Setiap target teramati memiliki 30–92 observasi dalam jendela 112 hari. Jumlah histori tersebut belum menjamin lag yang diperlukan tersedia pada setiap target |
| Missing dates | Lima tanggal hilang pada rentang keseluruhan dan 56 nilai nol tercatat dipertahankan | Hanya hari dengan transaksi produk yang membentuk observasi. Hari tanpa transaksi tidak diisi nol |

CSV asli diverifikasi dengan SHA-256 sesuai metadata versi sumber. Stuttgart memakai kolom tanggal dan tujuh kolom penjualan. POS Indonesia memakai outlet, tanggal, dan item struk yang dicocokkan melalui nama serta varian di katalog, lalu dihitung per outlet–produk–hari. Identitas produk asli dipertahankan. Proses persiapan tidak memakai agregat hari target, lag bawaan, flag outlier, atau kolom transaksi lain sebagai fitur. Kedua dataset tidak menyediakan histori produksi, surplus aktual, maupun status stockout.

## Metodologi

- **Walk-forward.** Holdout Stuttgart mencakup 13 September–7 November 2015 (56 hari × 7 menu = 392 label). Holdout Indonesia mencakup 6 Agustus–30 September 2025 (743 label teramati). Untuk target H, histori hanya mencakup H−113 hingga H−2 inklusif, maksimum 112 hari kalender. Observasi holdout terdahulu baru boleh masuk histori setelah memenuhi cutoff. Label H dipakai untuk scoring.
- **Moving Average.** Rerata observasi tersedia dalam 14 hari kalender sampai H−2 (H−15 hingga H−2), minimal lima observasi.
- **Median.** Median hari sejenis dalam delapan minggu terakhir dengan minimal tiga observasi. Jika syarat tidak tercapai, gunakan median histori dalam 14 hari sebelum target dengan minimal lima observasi yang tersedia hingga cutoff.
- **Ridge.** Ridge Replate dengan alpha 1,0 dan minimal 21 baris latih yang memiliki fitur. Fitur mencakup ringkasan hari sejenis dan histori terbaru, penjualan observasi terakhir beserta jaraknya, dan hari dalam minggu. Semua fitting berada di dalam jendela histori target. Pada baris latih, implementasi aslinya dapat memakai penjualan sehari sebelumnya. Pada target holdout, lag satu hari tidak tersedia karena cutoff H−2. Asimetri tersebut dapat memengaruhi performa dan hasil ini mencerminkan implementasi Ridge yang sekarang. Konfigurasi tidak dituning pada holdout.
- **Metrik.** MAE dan RMSE mengukur besar error. Mean Error memakai prediksi dikurangi aktual. Over dan Under adalah proporsi prediksi dengan error positif dan negatif. Prediksi tepat masuk penyebut kedua rate. Coverage adalah proporsi label yang mendapat prediksi. Error dihitung untuk prediksi yang tersedia dan dilaporkan juga pada irisan ketiga model.

## Benchmark Stuttgart

Seluruh model mencakup 392 label. Metrik keseluruhan sama dengan metrik irisan. Satuan error adalah porsi.

| Model | MAE | RMSE | Mean Error | Over | Under | Coverage |
|---|---:|---:|---:|---:|---:|---:|
| Moving Average | 5,543 | 8,357 | −0,374 | 52,30% | 46,43% | 100% |
| Median | **5,298** | 8,101 | −1,224 | 42,35% | 52,04% | 100% |
| Ridge | 5,329 | **8,071** | −0,710 | 51,79% | 48,21% | 100% |

MAE per menu, masing-masing 56 label dengan coverage 100%. Metrik lengkap per menu ada di JSON hasil forecast.

| Menu | Moving Average | Median | Ridge |
|---|---:|---:|---:|
| CALAMARI | 1,550 | **1,545** | 1,673 |
| FISCH | 1,843 | 1,902 | **1,728** |
| GARNELEN | 3,099 | **3,045** | 3,200 |
| HAEHNCHEN | 8,261 | 8,330 | **7,918** |
| KOEFTE | **7,774** | 7,786 | 7,796 |
| LAMM | 9,302 | **7,643** | 8,248 |
| STEAK | 6,969 | 6,839 | **6,738** |

## Simulasi kebijakan produksi Stuttgart

Ketiga kebijakan memakai hasil forecast yang sama dengan evaluasi sebelumnya. Untuk setiap prediksi positif, produksi disimulasikan sebagai `ceil(prediksi + max(0,10 × prediksi, 1))`. Prediksi nol memberi produksi nol. Buffer ditetapkan sebelum simulasi. Penjualan simulasi adalah minimum antara produksi dan proksi permintaan. Surplus adalah produksi dikurangi penjualan simulasi, sedangkan shortage adalah proksi permintaan dikurangi penjualan simulasi.

| Kebijakan | Produksi | Surplus | Surplus rate | Shortage | Shortage rate | Pemenuhan | Frekuensi surplus | Frekuensi shortage |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Moving Average + buffer | 8.133 | 1.611 | 19,81% | 773 | 10,60% | 89,40% | 64,54% | 28,06% |
| Median + buffer | 7.714 | 1.265 | 16,40% | 846 | 11,60% | 88,40% | 58,16% | 32,65% |
| Ridge + buffer | 7.982 | 1.489 | 18,65% | 802 | 10,99% | 89,01% | 64,80% | 29,59% |

Surplus rate memakai jumlah produksi sebagai pembagi. Shortage rate dan pemenuhan memakai total proksi permintaan (7.295 porsi per kebijakan). Frekuensi memakai 392 observasi per kebijakan sebagai pembagi.

- **Median vs Moving Average.** Surplus simulasi turun 346 porsi (**21,48%** relatif terhadap 1.611 porsi). Shortage naik 73 porsi (**9,44%**) dan pemenuhan turun **1,00 poin persentase**. Hasil juga bervariasi per menu. Pada LAMM, surplus turun dari 435 ke 348 dan shortage turun dari 152 ke 103. Pada HAEHNCHEN, surplus turun dari 287 ke 168 sementara shortage naik dari 189 ke 260.
- **Ridge vs Moving Average.** Surplus simulasi turun 122 porsi (**7,57%**), shortage naik 29 porsi (**3,75%**), dan pemenuhan turun **0,40 poin persentase** berdasarkan nilai sebelum pembulatan.

Moving Average + buffer adalah pembanding konvensional yang ditetapkan untuk simulasi. Kebijakan produksi restoran yang sebenarnya tidak tersedia. Pengurangan surplus bersamaan dengan kenaikan shortage menunjukkan bahwa penilaian kebijakan perlu mempertimbangkan biaya kedua jenis kesalahan. Simulasi menggunakan buffer seragam dan tidak mencakup cap produksi atau buffer stockout yang dipakai Replate.

## Benchmark Indonesia

Error dinyatakan dalam **unit item POS**, tanpa verifikasi konversi ke porsi.

| Cakupan | Model | Prediksi | Coverage | MAE | RMSE | Mean Error | Over | Under |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Seluruh 743 label | Moving Average | 653 | 87,89% | 0,638 | **0,854** | +0,016 | 63,09% | 33,08% |
| Seluruh 743 label | Median | 707 | 95,15% | **0,602** | 0,944 | −0,129 | 26,03% | 28,15% |
| Seluruh 743 label | Ridge | 735 | 98,92% | 0,642 | 0,864 | +0,064 | 64,35% | 35,65% |
| Irisan 647 label | Moving Average | 647 | 100% | 0,640 | **0,856** | +0,016 | 63,21% | 33,23% |
| Irisan 647 label | Median | 647 | 100% | **0,631** | 0,972 | −0,136 | 27,20% | 29,21% |
| Irisan 647 label | Ridge | 647 | 100% | 0,670 | 0,898 | +0,049 | 62,91% | 37,09% |

MAE per kelompok pada irisan ketiga model. Kelompok outlet dan kelompok produk masing-masing mencakup 647 label.

| Outlet atau produk (ID) | Label | Moving Average | Median | Ridge |
|---|---:|---:|---:|---:|
| SHOP001 | 322 | **0,776** | 0,801 | 0,816 |
| SHOP002 | 100 | 0,349 | **0,280** | 0,402 |
| SHOP003 | 225 | 0,575 | **0,542** | 0,579 |
| Banana Bread Chocolate (13) | 69 | **0,665** | 0,710 | 0,718 |
| Banana Bread Original (14) | 79 | 0,670 | **0,639** | 0,832 |
| Burnt Sugar (24) | 57 | 0,626 | **0,614** | 0,650 |
| Donat Polos (39) | 70 | 0,672 | **0,579** | 0,726 |
| Gula Gula (55) | 83 | 0,617 | **0,536** | 0,549 |
| Nutella Meses (76) | 60 | 0,608 | **0,592** | 0,615 |
| Croffle (93) | 61 | 0,818 | 0,779 | **0,753** |
| Waffle (95) | 72 | 0,666 | **0,653** | 0,760 |
| Pisang Coklat (96) | 96 | 0,491 | 0,609 | **0,490** |

## Keputusan model dan perilaku Replate

Median memberikan MAE terendah pada irisan kedua benchmark. Pemenang RMSE berubah dari Ridge di Stuttgart ke Moving Average di Indonesia. Coverage Ridge paling tinggi pada seri Indonesia yang lebih renggang. Perbandingan lintas dataset memakai peringkat dan coverage karena ukuran error absolut berasal dari satuan berbeda.

Aturan evaluasi Replate menilai MAE agregat pada sedikitnya 30 prediksi berpasangan yang bebas sensor, coverage Ridge minimal 80%, dan penurunan MAE Ridge minimal 10% terhadap Median. Dengan status stockout yang tidak diketahui, benchmark hanya dapat menerapkan ambang tersebut secara retrospektif pada penjualan teramati. Stuttgart memiliki 392 pasangan dengan MAE Median/Ridge 5,298/5,329 porsi. Indonesia memiliki 706 pasangan dengan MAE 0,601/0,654 unit POS dan coverage Ridge 98,92%. Keduanya mendukung mempertahankan **Median sebagai baseline MVP** dan **Ridge sebagai kandidat ML**. Keputusan baru dihitung setelah holdout selesai. Prediksi per tanggal tidak menggunakan keputusan tersebut, dan pemilihan model adaptif harian belum dievaluasi.

Pada jalur rekomendasi produksi, [generator Replate](../ai-service/src/replate_ai/recommend.py) memvalidasi histori dan memproses menu aktif dengan Median. [Median hari sejenis](../ai-service/src/replate_ai/baseline.py) beralih ke median periode terbaru jika histori hari sejenis kurang. Jika kedua syarat gagal, menu dikembalikan sebagai `INSUFFICIENT_DATA` tanpa rekomendasi. Prediksi nol menghasilkan rekomendasi nol. Untuk prediksi positif, konfigurasi default menambahkan 10% dengan minimum satu porsi, menambah 10 poin persentase jika sampel Median memuat kasus sold-out yang diturunkan dari data produksi, membulatkan ke atas, lalu menerapkan cap 2× produksi tertinggi pada jendela histori saat tersedia. Ridge dievaluasi secara offline dan bukan fallback produksi.

## Kelayakan MVP dan validasi lanjutan

Median layak digunakan pada MVP sebagai saran bagi owner saat histori memenuhi syarat. Benchmark mengukur kemampuan memprediksi penjualan teramati. Simulasi memperlihatkan trade-off yang dapat diuji ketika restoran memiliki catatan produksi dan stok yang cukup. Untuk memvalidasi dampak operasional, diperlukan histori jumlah produksi, penjualan, surplus, serta ketersediaan dan kejadian stockout per menu–tanggal. Data tersebut diperlukan untuk mengukur surplus aktual dan shortage, menguji batas rekomendasi operasional, dan membandingkan hasil dengan praktik restoran. Cakupan Stuttgart satu outlet dan cakupan POS satu UMKM dengan tiga outlet membatasi generalisasi. Di Indonesia, hasil hanya berlaku pada hari dengan transaksi produk yang tercatat.

## Reproducibility dan verifikasi

Ikuti [instruksi benchmark dan tautan unduhan](../ai-service/README.md#persiapan-benchmark-penjualan-eksternal-70) dari folder `ai-service/`. Jalankan persiapan Stuttgart, evaluasi forecast, simulasi Stuttgart, lalu validasi Indonesia. Dataset mentah dan artefak tetap di `ai-service/output/` yang diabaikan Git.

| Bukti | Folder relatif terhadap `ai-service/output/` |
|---|---|
| Forecast Stuttgart dan histori yang dipakai | `restaurant-sales/`, berisi `sales-long.csv`, `walk-forward.csv`, `forecast-predictions.csv`, `forecast-metrics.json` |
| Simulasi produksi Stuttgart | `restaurant-sales/`, berisi `policy-simulation.csv` dan `policy-metrics.json` |
| Forecast Indonesia dan histori yang dipakai | `indonesia-sales/`, berisi `sales-long.csv`, `forecast-predictions.csv`, `forecast-metrics.json` |

Verifikasi akhir menghitung ulang metrik forecast keseluruhan, irisan, dan per kelompok dari CSV prediksi serta mencocokkannya ke JSON. Label prediksi cocok dengan data penjualan agregat. Verifikasi juga menghitung ulang buffer setiap baris simulasi, memeriksa dua persamaan keseimbangan kuantitas, dan mencocokkan metrik JSON keseluruhan serta per menu. Suite Python mencatat **90 tes lulus**, dengan peringatan deprecation pandas. Tes mencakup transformasi, checksum, tanggal hilang, cutoff, pemisahan outlet–produk, metrik, coverage, buffer, dan pembagi nol.

## Audit deliverable issue #70

| Deliverable dari issue | Bukti | Status |
|---|---|---|
| Karakteristik dataset, kecukupan histori per menu, dan kualitas data | Feasibility 7.1, persiapan 7.2 dan 7.5, metadata sumber, hash, hitungan observasi, serta rentang histori di laporan | Terpenuhi |
| Evaluasi kronologis Median dan Ridge dengan MAE dalam porsi, coverage, dan frekuensi over/under | Holdout Stuttgart 7.3 memenuhi satuan porsi. Indonesia 7.5 menambah pembanding dalam unit item POS | Terpenuhi |
| Simulasi rekomendasi dan perbandingan kebijakan produksi konvensional | Stuttgart 7.4 memakai Moving Average + buffer sebagai pembanding eksplisit dan melaporkan trade-off | Terpenuhi dalam scope simulasi |
| Aturan rekomendasi, baseline, dan data belum cukup | Implementasi rekomendasi dan fallback Median, `INSUFFICIENT_DATA`, serta ambang evaluasi Ridge dijelaskan di atas | Terpenuhi |
| Laporan hasil, sumber dataset, dan keterbatasan model | Laporan ini dan referensi reproducibility | Terpenuhi |
| Validasi dampak surplus aktual | Histori produksi, surplus dan ketersediaan stok masih diperlukan | Di luar deliverable saat ini sesuai bagian Limitation pada issue. Memasukkannya sebagai syarat penutupan memerlukan perubahan scope |

Kelima deliverable sesuai deskripsi issue yang diperiksa. Bukti operasional tetap menunggu data restoran. Status issue tidak diubah.
