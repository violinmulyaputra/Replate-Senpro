![Cloud Deployment Architecture Diagram](Cloud%20Deployment%20Architecture%20Diagram.png)
# Catatan Pendamping Replate Cloud Deployment Architecture Diagram

## Keterangan Alur

| No | Alur |
|---|---|
| 1 | Pengguna (pembeli dan pemilik restoran) mengakses aplikasi lewat browser melalui HTTPS (port 443) ke Public IP VM. |
| 2 | Network Security Group, Virtual Network, dan Network Interface meneruskan lalu lintas port 80 dan 443 ke container `web` (Caddy) di dalam VM. |
| 3 | Caddy menyajikan frontend statis Next.js dan meneruskan permintaan `/api/*`, `/uploads/*`, dan `/menu-uploads/*` ke container `backend` (Express) pada port 5000 internal. |
| 4 | Backend membaca dan menulis SQL Server 2022 Express di container `db` melalui Prisma (TCP 1433, `encrypt=true`). |
| 5 | Backend menyimpan foto menu ke volume `uploads`. Basis data hanya menyimpan URL dan urutan fotonya. |
| 6 | Container `ai` memanggil endpoint internal backend di `localhost:5000` (berbagi jaringan dengan backend) memakai header `x-api-key`, lalu mengirim hasil rekomendasi ke endpoint internal yang sama. Backend yang menulis ke `PRODUCTION_RECOMMENDATION`. |
| 7 | Cron pada VM berjalan setiap pukul 19.00 UTC (02.00 WIB) dan menjalankan `run-batch.sh`. |
| 8 | `run-batch.sh` mengambil kunci `flock`, lalu menjalankan container `ai` dengan `docker compose --profile ai run --rm ai`. |
| 9 | Push ke `main` memicu GitHub Actions (lint, tes JavaScript dan Python, build). Jika lulus, workflow masuk ke VM lewat SSH, menjalankan `git pull`, `docker compose up -d --build`, membangun image AI, lalu memeriksa `/api/health`. |

## Kontrol Keamanan

| Komponen | Firewall / akses | Autentikasi | Enkripsi |
|---|---|---|---|
| Caddy (`web`) | Publik, port 80 dan 443 | - | HTTPS otomatis, sertifikat disimpan di volume `caddy-data` |
| Backend (`backend`) | Hanya jaringan Docker, port 5000 tidak dipublikasikan. CORS hanya `FRONTEND_URL` | JWT (pengguna), `x-api-key` (AI), batas laju per endpoint | HTTPS dari Caddy |
| SQL Server (`db`) | Hanya jaringan Docker, port 1433 tidak dipublikasikan | Login `sa`, password dari `deploy/.env` | `encrypt=true` pada koneksi backend |
| Container AI (`ai`) | Tanpa port publik, berbagi jaringan dengan backend | `x-api-key` | Lalu lintas lokal (`localhost:5000`) |
| Foto menu | Disajikan backend lewat Caddy. Hanya PNG, JPEG, dan WebP maksimal 5 MB dengan pemeriksaan magic byte | JWT pemilik restoran untuk unggah | HTTPS dari Caddy |
| VM (SSH) | NSG membuka port 22, 80, dan 443 | Kunci SSH (kunci privat tidak disimpan di repository) | SSH |
| Secret | `deploy/.env` di VM (tidak masuk repository) dan GitHub Secrets (`VM_SSH_KEY`, `VM_KNOWN_HOSTS`, `VM_HOST`) | - | - |
| GitHub Actions | - | Kredensial deploy di GitHub Secrets | HTTPS dan SSH |

## Daftar Resource, Nama, dan Tier

| Lapisan | Layanan | Nama resource | Tier |
|---|---|---|---|
| - | Resource Group | `Resource_Group_19-21` | - |
| Komputasi | Azure Virtual Machine | `reguler-kelompok-19` (Central US) | Standard_B2ls_v2 (2 vCPU, 4 GiB), Ubuntu Server 24.04 |
| Penyimpanan | OS Disk | Dibuat otomatis bersama VM | Standard (LRS), tanpa data disk |
| Jaringan | Public IP | `172.212.162.13`, DNS label `replate-kelompok19` | Standard SKU |
| Jaringan | Virtual Network dan Network Interface | Dibuat otomatis bersama VM | - |
| Keamanan | Network Security Group | Port masuk 22, 80, 443 | Standar |
| Aplikasi | Container `web` | `caddy:2` | Docker Compose |
| Aplikasi | Container `backend` | `node:24-bookworm-slim` (Express, Prisma) | Docker Compose |
| Data | Container `db` | `mssql/server:2022-latest` (edisi Express, memori 2048 MB) | Docker Compose |
| AI | Container `ai` | `python:3.11-slim` (profile Compose `ai`) | Docker Compose |
| Data | Volume Docker | `db-data`, `uploads`, `caddy-data`, `caddy-config` | Disk VM |
| Penjadwal | Cron pada VM | `0 19 * * *` (UTC) | - |
| CI/CD | GitHub Actions | `Replate CI` (`.github/workflows/main.yml`) | Runner standar GitHub |

## Catatan Tambahan

- Seluruh komponen berjalan pada satu VM karena ketentuan Departemen membatasi satu VM per kelompok. VM hanya dinyalakan mulai satu hari sebelum jadwal presentasi.
- Private endpoint tidak dipakai. Keamanan dijaga lewat NSG, isolasi jaringan Docker, autentikasi, dan enkripsi koneksi.
- Hanya container `web` yang mempublikasikan port. Backend, database, dan AI tidak dapat diakses langsung dari internet.
- Container `ai` tidak mengakses database secara langsung. Seluruh data dibaca dan ditulis lewat Backend API.
- Prediktor AI default adalah Ridge Regression per menu dengan fallback median historis. Atur `AI_PREDICTOR=median` di `deploy/.env` untuk kembali ke median.
- Batch AI menargetkan besok WIB dan memakai histori sampai kemarin WIB. Batch yang terlewat karena VM mati tidak dikejar pada hari berikutnya.
- Migrasi Prisma dijalankan saat container backend start (`pnpm prisma:migrate`).
- Compose menolak berjalan jika `DB_PASSWORD`, `JWT_SECRET`, atau `AI_TRAINING_API_KEY` kosong.
- Belum ada backup database otomatis dan pemantauan terpusat. Pemeriksaan kondisi memakai healthcheck Compose, `docker compose logs`, dan `cron.log`.
- Variabel SMTP belum diteruskan oleh `deploy/compose.yml`, sehingga email lupa dan reset password tidak berfungsi pada deployment ini.
