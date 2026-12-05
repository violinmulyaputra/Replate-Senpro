# Evaluasi kronologis model permintaan

> **Results computed on SYNTHETIC data — not real-world model performance.**

## Periode evaluasi

2026-09-01 s.d. 2026-11-22, 244 baris teramati, 80 tersensor.

## Metrik prediksi

| Model | Baris | Diprediksi | Dilewati | Cakupan | MAE | RMSE | WAPE | bias |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| baseline | Semua | 237 | 7 | 97.1% | 3.98 | 5.09 | 16.1% | -1.03 |
| baseline | Tanpa sensor | 160 | 4 | 97.6% | 3.84 | 4.99 | 15.8% | -0.77 |
| sklearn_ridge | Semua | 229 | 15 | 93.9% | 4.54 | 5.65 | 18.3% | -1.64 |
| sklearn_ridge | Tanpa sensor | 153 | 11 | 93.3% | 4.43 | 5.58 | 18.2% | -1.17 |

## Prediksi berlebih dan kurang

| Model | Baris | Berlebih | Kurang | Tepat | Rata-rata lebih | Rata-rata kurang |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| baseline | Semua | 87 | 128 | 22 | 4.02 | 4.63 |
| baseline | Tanpa sensor | 57 | 86 | 17 | 4.32 | 4.29 |
| sklearn_ridge | Semua | 87 | 142 | 0 | 3.83 | 4.98 |
| sklearn_ridge | Tanpa sensor | 59 | 94 | 0 | 4.22 | 4.56 |

## Simulasi rekomendasi produksi

| Model | Skenario | Baris | Total surplus | Rata-rata surplus | Total kekurangan | Rata-rata kekurangan | Stockout rate |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| baseline | Rekomendasi | 160 | 739 | 4.62 | 86 | 0.54 | 21.2% |
| baseline | Historis | 160 | 1134 | 7.09 | 0 | 0.00 | 0.0% |
| sklearn_ridge | Rekomendasi | 153 | 720 | 4.71 | 115 | 0.75 | 22.9% |
| sklearn_ridge | Historis | 153 | 1078 | 7.05 | 0 | 0.00 | 0.0% |

## Pemilihan model

**keep baseline**. MAE sklearn_ridge belum turun minimal 10%.

Pada 153 baris pembanding, MAE baseline 3.85 porsi dan MAE sklearn_ridge 4.43 porsi. Cakupan sklearn_ridge 93.9%.

## Catatan

- Saat stok habis, penjualan tercatat adalah batas bawah permintaan. Jika prediksi lebih rendah dari penjualan tercatat, galatnya juga merupakan batas bawah.
- Tanggal tanpa catatan valid dikeluarkan dari evaluasi.
- Setiap model hanya memakai riwayat menu terkait sebelum tanggal prediksi.
- Model hanya memakai data produksi dan penjualan historis, tanpa faktor eksternal.
- Simulasi membandingkan rekomendasi dan produksi historis pada baris tanpa sensor yang sama. Kekurangan historis pada baris tersebut dianggap nol.
- Keputusan pemilihan model bersifat saran. Model produksi tetap baseline.
