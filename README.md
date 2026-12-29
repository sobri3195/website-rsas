# RSAU Prof. dr. Abdulrachman Saleh — Vite + React

Salinan lengkap situs PHP `public/` (RSAU Prof. dr. Abdulrachman Saleh, Pancoran)
ke dalam aplikasi Vite + React. Tampilan, isi, aset, dan animasinya diambil
langsung dari situs PHP, bukan digambar ulang, sehingga keduanya identik.
Backend-nya **Neon** (Postgres + Neon Auth + Data API + Functions + Realtime);
tidak ada lagi backend Supabase maupun fallback `localStorage` untuk data modul.

## Struktur

```
website-rsas-v2/
├── index.html                  # <head> statis: meta, favicon, stylesheet PHP
├── vite.config.js              # copyPublicDir: false (aset disajikan dari public/)
├── neon.ts                     # deklarasi layanan Neon (auth, functions, realtime)
├── hello.ts                    # fungsi Neon "Hello World" (ter-deploy via neon deploy)
├── neon/
│   └── schema-awal.sql         # skema resmi: tabel, RLS, RPC, grant (sumber kebenaran)
├── public/
│   ├── assets/                 # salinan persis public/assets situs PHP
│   │   ├── css/style.min.css   # seluruh gaya + 19 @keyframes
│   │   ├── js/main.js          # interaksi: menu, tema, bahasa, reveal, counter,
│   │   │                       #   pencarian
│   │   ├── img/ fonts/ leaflet/ akreditasi/ mutu/
│   ├── docs/                   # PDF formulir & tarif + ZIP leaflet
├── scripts/
│   ├── export-content.mjs      # ekspor halaman + header/footer dari situs PHP
│   ├── audit-assets.mjs        # pastikan semua aset/tautan ada
│   └── apply-neon-schema.mjs   # verifikasi tabel & fungsi RSAS ada di Neon
└── src/
    ├── App.jsx                 # shell: header, <main>, footer, meta per halaman
    ├── main.jsx                # React root
    ├── App.css                 # hanya gaya tambahan (toast, display:contents)
    ├── data/site-content.json  # 91 halaman konten + layout dari situs PHP
    ├── lib/
    │   ├── content.js          # akses halaman + pencarian lokal + shim /api/cari
    │   ├── legacy-routes.js    # /promo/*/klik, /promo/*/bagikan/*, ZIP leaflet, /mutu
    │   ├── neon.js             # klien Data API Neon (REST PostgREST-compatible)
    │   ├── neon-config.js      # URL Data API + URL Auth + neonConfigured (satu sumber)
    │   ├── auth.js             # Neon Auth (Better Auth): sign-in/session/sign-out/reset
    │   ├── modules-store.js    # baca/tulis modul Mutu/IKP/Kepuasan/SIGAT ke Neon
    │   ├── appointments.js     # pendaftaran online via RPC (slot/tiket)
    │   ├── public-forms.js     # formulir publik warisan PHP (pengaduan/newsletter)
    │   ├── backend-state.js    # terjemahan status Neon menjadi label UI
    │   ├── use-backend.js      # hook reaktif status Neon (useSyncExternalStore)
    │   └── reveal.js           # pengaman animasi masuk
    └── pages/SearchPage.jsx    # halaman /cari
```

## Menjalankan

```bash
bun install
bun run dev        # http://localhost:5173
bun run build
```

Variabel lingkungan ada di `.env` (jangan commit isinya; lihat `.env.example`):

- `VITE_NEON_URL` — base URL Data API Neon, mis.
  `https://ep-xxx.apirest.<region>.aws.neon.tech/neondb`.
  URL Neon Auth diturunkan otomatis (label host `.apirest.` → `.neonauth.`,
  akhiran `/auth`); override opsional lewat `VITE_NEON_AUTH_URL`.
- Variabel lain (`DATABASE_URL`, `NEON_AUTH_*`, `NEON_REALTIME_*`, …) ditarik
  otomatis oleh `neon init` / `neon deploy` ke `.env`. Tidak ada kunci klien:
  Data API diautentikasi JWT Neon Auth, akses dibatasi RLS.

## Backend Neon

Satu-satunya sumber kebenaran skema adalah **`neon/schema-awal.sql`**. Terapkan
sekali ke project Neon:

```bash
neon psql < neon/schema-awal.sql
neon data-api refresh-schema   # bila mengubah skema setelah Data API aktif
```

Verifikasi cepat (tabel + fungsi RSAS ada, tanpa mencetak kunci):

```bash
node scripts/apply-neon-schema.mjs
```

### Data modul (Neon)

Modul Mutu, IKP, Kepuasan, dan SIGAT menyimpan datanya ke Neon Data API
(PostgREST-compatible), bukan ke `localStorage`. Data disimpan sebagai satu
JSONB per baris (`data`) plus kolom denormalisasi (`unit`, `employee`,
`status`) dan `user_id` pemilik (klaim `sub` JWT) untuk RLS. Tabel:
`skm_responses`, `ikp_reports`, `sigat_attendance`, `sigat_requests`,
`complaints`, `newsletter_subscribers`, `appointments`.

### Status koneksi dan peringatan akses

Bar akun di atas modul menampilkan status ringkas: **Database: tersambung**
(hijau), **ditolak / tidak dapat diakses** (merah, dengan pesan server pada
tooltip), atau **belum dikonfigurasi** (kuning, `VITE_NEON_URL` kosong).
Status ikut berubah tanpa reload lewat `useBackendStatus()`
(`src/lib/use-backend.js`, `useSyncExternalStore` atas `subscribeStatus`).

Bila Neon terkonfigurasi tetapi server menolak baca/tulis — umumnya karena
skema belum dijalankan, RLS, atau peran akun — modul `/ikp`, `/kepuasan`,
`/sigat`, `/daftar`, dan `/tiket` menampilkan kotak merah
“Database menolak akses” berisi pesan server, sebelum formulirnya. Kegagalan
tidak pernah dilaporkan sebagai sukses: tulis mengembalikan `{ ok: false }`
dan formulir tetap terisi untuk dicoba ulang. Komponennya
`src/components/DatabaseNotice.jsx`.

### Nomor otomatis dan kegagalan simpan

Nomor laporan IKP dan pengajuan SIGAT dibentuk dari urutan yang terlihat
pengguna + akhiran acak enam karakter, mis. `IKP-2026-0013-M3ZR8Q`. Bila
database tetap menolak nomor ganda (`23505`), penyimpanan diulang sekali
dengan akhiran baru.

### Login pegawai dan RLS berbasis klaim JWT

Modul IKP, Kepuasan, dan SIGAT hanya terbuka setelah pegawai masuk di
`/masuk` (Neon Auth — Managed Better Auth, email + kata sandi). Sesi disimpan
di perangkat; JWT dari `GET /get-session` (header `Set-Auth-Jwt`) dikirim ke
Data API sebagai `Authorization: Bearer …`, sehingga RLS dapat memakai klaim
`sub` (untuk kepemilikan baris) dan `app_role()` (untuk peran akun).

Klien Auth ditulis sendiri (`src/lib/auth.js`, tanpa dependensi SDK):
`POST /sign-in/email`, `GET /get-session`, `POST /sign-out`,
`POST /request-password-reset`, `POST /reset-password`. Pengunjung belum
masuk memakai JWT anonim (`GET /token/anonymous`, role `anonymous`) untuk
formulir publik — Data API menolak request tanpa JWT sama sekali (401).

Daftar modul yang wajib login (`PROTECTED_MODULES`) dan rute `noindex`
(`NOINDEX_ROUTES`) hanya ada di `src/data/module-meta.js`; App, prerender,
dan robots.txt membacanya dari sana.

Ringkasan kebijakan RLS (Tim KP = peran `admin`/`komite_mutu`):

| Tabel | Baca | Tulis |
|---|---|---|
| `skm_responses` | semua pegawai | tambah sebagai diri sendiri |
| `ikp_reports` | pelapor + Tim KP | tambah sebagai diri sendiri |
| `sigat_attendance` | pegawai (baris sendiri) + Tim KP | tambah/ubah milik sendiri |
| `sigat_requests` | pemohon + Tim KP | ajukan sendiri; verifikasi SDM lewat RPC |
| `appointments` | **tidak ada akses langsung** (PII pasien) | hanya lewat RPC |
| `complaints`, `newsletter_subscribers` | Tim KP | hanya lewat RPC formulir publik |

SDM membaca/menulis SIGAT lewat dua fungsi `security definer` yang memeriksa
peran di server: `sigat_pengajuan_verifikasi()` untuk daftar pengajuan dan
`sigat_verifikasi(p_id, p_status, p_note)` untuk keputusan (status, catatan,
dan tanggal keputusan disimpan ke kolom `status` + JSONB `data`).

Peran akun disimpan di kolom `neon_auth.user.role` (JWT Neon Auth tidak
membawa `app_metadata`); `app_role()` membaca kolom itu lewat klaim `sub`.
NRP/unit/nama tampilan staf disimpan di `staff_profiles` (NRP tidak bisa
ditempatkan di tabel auth Neon karena tabelnya dikelola Neon) dan dibaca
SIGAT lewat `loadStaffProfile()` dengan RLS baris milik sendiri.

Menyiapkan akun SDM baru:

1. Buat akun lewat `neon neon-auth user create` (atau Neon Console).
2. `neon neon-auth user set-role <user-id> sdm` (atau `admin`/`komite_mutu`).
3. Isi profil: `insert into staff_profiles (user_id, nrp, unit, display_name)
   values ('<user-id>', '<NRP>', '<unit>', '<nama>')` via `neon psql`.

Keluar (`clearCache()`) menghapus cache memori sesi ini — riwayat modul yang
tampil di perangkat hilang, tetapi data tetap di Neon dan muncul lagi saat
masuk. Hal ini dijelaskan di halaman `/masuk` dan tooltip tombol Keluar.

### Lupa kata sandi

Alur: `/lupa-sandi` (minta tautan) → email Neon Auth →
`/atur-ulang-sandi` (buat kata sandi baru, token sekali pakai di `?token=…`).
Endpoint pengirimnya adalah **`POST /request-password-reset`** (bukan
`/forget-password` ala Better Auth umum — itu 404 di Neon); balasan 200
seragam untuk email terdaftar/tidak, dan alamat rusak mendapat 400.

- **Trusted domain** harus didaftarkan agar tautan email mengarah ke halaman
  ini: `neon neon-auth domain add https://rsau-abdulrachman.id`
  (dan `neon neon-auth domain allow-localhost enable` untuk pengembangan).
- **Email** dikirim Neon Auth (server bersama `noreply@stackframe.co` secara
  bawaan; untuk produksi atur Custom SMTP di Neon → Auth → Configuration →
  Email server). Masa berlaku tautan 1 jam.
- Pesan sukses selalu sama, jadi halaman ini tidak bisa dipakai menebak
  alamat pegawai.

Akun dibuat admin lewat Neon Auth dengan metadata `full_name`, `nrp`, `unit`,
dan `app_metadata.role` (`admin`, `komite_mutu`, atau `sdm` untuk verifikasi
SIGAT lintas unit). Presensi SIGAT **memblokir** absen bila NRP kosong —
jangan mengisi metadata dengan NRP demo, karena semua pegawai tanpa metadata
akan berbagi satu bucket presensi. Pendaftaran mandiri sebaiknya dimatikan
di Neon → Auth.

## Pendaftaran online (`/daftar`, `/tiket`)

Slot dibangkitkan dari `src/data/jadwal-dokter.js`: setiap blok praktik dokter
dipecah menjadi slot 30 menit dengan kuota **4 pasien per slot**. Tanggal yang
ditawarkan adalah 21 hari ke depan yang cocok dengan hari praktik dokter.

Penyimpanan dan kuota ada di Neon, bukan di browser (tidak ada fallback lokal;
tiket yang sama bisa dicek dari perangkat mana pun):

- `appointments` menyimpan tiket (kode `RSAU-YYMMDD-XXXXXXXXXXXX`, 48 bit acak,
  nomor antrean per
  dokter per tanggal, data pasien, status). Tabel ini **tidak punya policy
  baca/tulis langsung** — PII pasien tidak boleh bocor lewat Data API.
- `daftar_online(...)` memvalidasi dokter, poli, ruang, tanggal, jam praktik,
  dan data pasien terhadap `doctor_schedules` di server; lalu mengunci dokter
  + tanggal dengan `pg_advisory_xact_lock`, menolak `SLOT_PENUH` bila kuota
  habis, dan menerbitkan nomor antrean serta kode tiket dalam satu transaksi.
  Kuota 4 pasien ditetapkan server.
- `slot_terisi(tanggal)` memberi sisa kuota per slot berupa agregat, tanpa
  membuka isi tabel.
- `cek_tiket(kode, no_hp)` hanya mengembalikan tiket bila nomor HP cocok;
  kode 12 karakter acak dan percobaan dibatasi 8 kali per nomor per 10 menit.
- `riwayat_tiket(no_hp, kode?)` tanpa kode hanya mengembalikan riwayat yang
  **disamarkan** (kode `RSAU-YYMMDD-••••`, nama `P***`) dan maksimal 8
  percobaan per nomor per 10 menit; data penuh hanya bila kode + nomor HP
  cocok. Catatan percobaan disimpan sebagai hash nomor di `riwayat_attempts`
  (RLS aktif, tanpa grant Data API).

Ketiganya dipanggil sebagai JWT anonim untuk pengunjung belum masuk. Tanpa
migrasi skema, RPC gagal dan halaman menampilkan error yang jujur — tidak ada
tiket cadangan di perangkat.

- `/tiket` → RPC `cek_tiket` (kode + nomor HP; hanya pemilik nomor HP).
- `/riwayat` → RPC `riwayat_tiket` (nomor HP; kode tiket opsional untuk data
  penuh — tanpa kode hasilnya disamarkan; 50 tiket terbaru).
- `/reschedule` → RPC `ubah_jadwal` (hanya status `menunggu`; kunci per
  dokter+tanggal, kuota 4, nomor antrean baru diterbitkan dari maksimum +
  1; dokter tidak berubah). Tanpa nomor HP yang cocok, RPC menolak.

## Formulir publik warisan PHP (`/pengaduan`, `/newsletter`)

Formulir POST pada HTML pra-render dicegat `App.jsx` dan dikirim ke Neon oleh
`src/lib/public-forms.js` (bukan lagi diblokir dengan toast "butuh backend"):

- `/pengaduan` → RPC `kirim_pengaduan` → tabel `complaints` (honeypot
  `website` dipertahankan: bot yang mengisinya mendapat sukses palsu).
- `/newsletter` + `/newsletter/berhenti` → RPC `kirim_newsletter` → tabel
  `newsletter_subscribers` (append-only; baris terbaru per email yang berlaku).
- Formulir HTML warisan lain (mis. `/tiket/cari` sebagai POST PHP) tetap
  diblokir dengan pesan jelas — gunakan halaman React `/daftar`, `/tiket`,
  `/riwayat`, dan `/reschedule`.

## Lapisan manajerial (`/manajerial`)

Halaman `/manajerial` (perlu login pegawai) merangkum data yang sudah masuk ke
Neon:

- **Tren IKP** — filter periode (6/12 bulan atau semua) dan unit. Menampilkan
  jumlah laporan per bulan yang ditumpuk per grading (merah/kuning/hijau/biru),
  tabel per unit (total, merah, kuning, selesai, % merah), serta sebaran per
  jenis insiden dan grading. Agregasi: `src/lib/manajerial.js` (`ikpTrends`).
- **Rekap SKM** — filter rentang bulan dan unit. Ringkasan responden, IKM, kelas
  mutu, tabel per unit, rata-rata 9 unsur, tren IKM per bulan, dan komentar
  terbaru. **Ekspor CSV** (BOM + pemisah `;`, siap dibuka di Excel) dan **Ekspor
  PDF** (A4 landscape, banyak halaman) dari data yang sedang difilter. PDF dibuat
  tanpa pustaka tambahan oleh `src/lib/pdf.js` (`tablePdf`).
- **Verifikasi SIGAT** — daftar pengajuan "menunggu" dengan nama/NRP/unit
  pemohon, jenis, tanggal, alasan, dan lampiran; tombol **Setujui/Tolak** +
  catatan (nonaktif untuk akun tanpa peran `sdm`/`admin`). Riwayat keputusan
  ditampilkan terpisah. Aksi: `decideRequest()` di `src/lib/modules-store.js`.

## Lapisan tampilan (override)

Tampilan situs PHP disalin apa adanya, lalu diperbaiki lewat lapisan Vite.
**Situs PHP tidak diubah.**

| Berkas | Fungsi |
|---|---|
| `src/App.css` | Font heading (Plus Jakarta Sans, self-host), tema terang sebagai default, koreksi komponen gelap, bottom-nav |
| `src/lib/home-overrides.js` | Beranda 14 → 8 section; hero berbasis manfaat + satu CTA |
| `src/pages/MutuPage.jsx` | Modul mutu: 8 indikator, capaian vs target, filter unit, tren 6 bulan |
| `src/pages/IkpPage.jsx` | Modul IKP: form laporan insiden, grading risiko 5×5, daftar laporan |
| `src/pages/KepuasanPage.jsx` | Modul kepuasan: survei SKM 9 unsur, IKM & kelas mutu, rekap |
| `src/pages/SigatPage.jsx` | Modul SIGAT: presensi masuk/pulang, jadwal shift, pengajuan izin/cuti |
| `src/data/quality-seed.js` | Data acuan modul (indikator, unsur SKM, daftar unit) |
| `src/data/sigat-seed.js` | Shift, rotasi mingguan, riwayat presensi & pengajuan contoh |
| `src/lib/modules-store.js` | Penyimpanan Neon + rumus IKM/kelas mutu + nomor laporan |
| `src/lib/i18n.js` | 5 bahasa (id/en/ms/ja/ar, default Indonesia) untuk teks buatan React: hero, strip status, bottom nav |
| `src/lib/image-optimizer.js` | `srcset`/`sizes`/`loading` untuk foto dari manifest |
| `src/components/MobileTabBar.jsx` | Navigasi bawah 5 tujuan (≤900 px) |
| `scripts/optimize_images.py` | WebP 640/1080 px + `src/data/image-manifest.json` |
| `scripts/check-ui.mjs` | Cek headless: 8 section, hero, srcset |

```bash
bun run images:optimize   # 55 MB foto → 364 varian 480/800/1200 px (WebP + AVIF)
bun run images:check      # varian, srcset, loading, dan berat beranda < 1 MB
bun run i18n:check        # 5 bahasa lengkap, Indonesia tetap default
bun run ui:check          # verifikasi lapisan override tanpa browser
```

Enam section beranda dipindahkan ke halaman yang memang memuatnya: profil
(sejarah + visi/misi), galeri (fasilitas), promo, dan layanan (testimoni + FAQ).
Tema gelap tetap tersedia lewat tombol tema; preferensi disimpan di
`localStorage.rsau_theme`.

## Cara konten dibuat

`src/data/site-content.json` bukan tulisan tangan. Isinya diambil dari situs PHP:

```bash
# 1. jalankan situs PHP dari root proyek
php -d max_input_vars=20000 -S 127.0.0.1:8099 dev-server.php

# 2. ekspor ulang (dari folder ini)
bun run content:export

# 3. periksa tidak ada aset/tautan yang hilang
bun run content:audit
```

Skrip menyalin `<main>` setiap halaman apa adanya, mengambil `<header>` dan
`<footer>` dari layout PHP, membuang origin absolut agar semua tautan relatif,
serta memisahkan JSON-LD. Cuplikan `/api/*` (status-layanan, antrian, slot)
tidak lagi dikumpulkan: isinya data beku 17 Nov 2026 dan front-end sudah
tidak memanggilnya.

Bila halaman/aset di situs PHP berubah, cukup ulangi langkah di atas — jangan
mengedit `site-content.json` manual.

Skrip ini hanya alat penyegaran snapshot: aplikasi React tidak memerlukan
server PHP saat runtime. Snapshot terakhir 17 Nov 2026.

**Artefak warisan yang diketahui:** halaman promo hasil ekspor masih memakai
slug `demo-funnel-mcu`, `demo-funnel-ibu-anak`, dan `demo-funnel-rontgen`
(23 tautan internal). Itu berasal dari situs PHP dan sengaja tidak diubah di
sini: mengganti slug berarti memutus URL yang sudah ada dan isi promonya.
Perbaikan yang benar dilakukan di sumber PHP, lalu ekspor ulang.

## Konten statis vs panel admin — keputusan arsitektur

**Diputuskan: konten tetap statis.** Jadwal dokter (`src/data/jadwal-dokter.js`),
kapasitas tempat tidur (`src/data/bed-capacity.js`), dan 91 halaman hasil ekspor
PHP (`site-content.json`) adalah snapshot; perubahannya = edit kode + rebuild.
Tidak ada panel admin untuk konten-konten ini.

Alasan:

- `DOCTORS` dipakai **sinkron** oleh jalur kritis pendaftaran (`appointments.js`
  + `DaftarPage`), skema SEO `Physician`, dan prerender. Memindahkannya ke
  Neon (tabel + RLS + UI admin + fallback) berarti jalur booking dipadatkan ke
  pembacaan async/bersyarat — risiko terbesar ada di sistem yang justru paling
  penting.
- 91 halaman konten memang dirancang sebagai salinan situs PHP ("Situs PHP
  tidak diubah"). Admin untuk konten ini pada dasarnya membangun ulang CMS
  yang sudah ada.
- Perubahan jadwal/kapasitas jarang (biasanya mengikuti poster/pengumuman).

**Cara mengubah konten statis:**

1. Jadwal dokter: edit `DOCTORS` di `src/data/jadwal-dokter.js`.
2. Kapasitas: edit `BED_CLASSES` di `src/data/bed-capacity.js` (satu sumber;
   kartu beranda, `/profil`, dan `/kontak` ikut menyesuaikan).
3. Halaman konten: ubah di situs PHP, lalu `bun run content:export`.
4. Verifikasi: `bun run ui:check` lalu `bun run build`. Jangan edit
   `site-content.json` manual.

**Bila diputuskan kelak membangun admin**, polanya sudah tersedia di proyek:
tabel JSONB + RLS privat `staff_profiles`, peran `is_quality_admin()` /
`is_hr_admin()` di `neon/schema-awal.sql`, dan ganti bertahap dengan fallback
statis (mis. `doctor_schedules` + `bed_capacity` baca-untuk-semua,
tulis-hanya-admin). Jangan migrasi serentak ke jalur booking — pindahkan
halaman tampilan dulu, jalur pendaftaran menyusul.

## Yang berfungsi

- 91 rute publik: beranda, profil, 10 layanan + detail, 50 dokter + detail,
  jadwal, tarif, 6 berita + detail, galeri, edukasi + 5 modul, mutu, karier,
  unduhan, kontak, promo + detail, status layanan, estimasi biaya,
  pendaftaran, tiket, reschedule, riwayat, pengaduan, newsletter berhenti,
  dan pencarian.
- Navigasi, drawer mobile, tema gelap/terang, pemilih bahasa, pengaturan
  aksesibilitas (ukuran teks, kontras tinggi), pencarian `Ctrl+K` (seluruh teks
  halaman diindeks, termasuk bagian akhir).
- Semua animasi: reveal saat scroll, penghitung angka, hero zoom/aurora,
  shimmer. (Polling "live" warisan PHP — pil status, antrean, chip slot —
  sudah dihapus: ketiganya melayani cuplikan beku 17 Nov 2026.)
- Unduhan: PDF formulir/tarif dan ZIP leaflet.
- Backend Neon: login pegawai, IKP, SKM, presensi & pengajuan SIGAT,
  pendaftaran/tiket online, pengaduan, dan newsletter.

Rute berikut tidak ikut karena di situs PHP sendiri tidak terdaftar:
`/estimasi-biaya`, `/edukasi` (views ada, rute tidak), dan `/mutu` (modul
MySQL terpisah, dialihkan ke `/mutu/informasi`).

## SEO: HTML per rute, sitemap, robots

`bun run build` menjalankan `vite build` lalu `scripts/prerender.mjs`, yang
menulis HTML statis untuk **setiap** rute ke `dist/<rute>/index.html` (96 berkas):
header/footer + isi halaman sudah ada di HTML, ditambah `<title>`, meta
description, `link rel=canonical`, Open Graph/Twitter, dan JSON-LD. Saat
dimuat, React mengganti isi `#root` dengan versi interaktifnya, jadi perilaku
pengguna tidak berubah.

- Halaman dokter (`/dokter/<slug>`) mendapat schema `Physician` (spesialisasi,
  foto absolut, jam praktik dari `src/data/jadwal-dokter.js`, alamat rumah sakit)
  plus `BreadcrumbList`. Schema `Physician`/`BreadcrumbList` bawaan PHP dibuang
  agar tidak ganda dan URL-nya tidak relatif.
- Beranda memakai schema `Hospital` + `FAQPage` dari konten PHP; halaman lain
  memakai schema yang sudah ada di konten PHP (dinormalisasi ke URL absolut).
- Modul React (`/daftar`, `/tiket`, `/jadwal-dokter`, `/mutu`) diprerender
  sebagai ringkasan (di `/jadwal-dokter` termasuk daftar 17 dokter dan jamnya).
- `/masuk`, `/ikp`, `/kepuasan`, `/sigat`, `/cari` dibuat `noindex` dan
  dikecualikan dari sitemap.
- `/dokter/dr-dedi-purnomo-sp-m` adalah halaman kembar: canonical-nya menunjuk
  `/dokter/dedi-purnomo` dan tidak masuk sitemap.
- `dist/sitemap.xml` (92 URL) dan `dist/robots.txt` dibuat otomatis. Domain
  bawaan `https://rsau-abdulrachman.id`; ganti dengan `SITE_URL` saat build bila
  berbeda:

```bash
SITE_URL=https://domain-baru.example bun run build
```

Skripnya idempoten — boleh dijalankan ulang di atas `dist/` yang sudah berisi
hasil prerender.

## Deploy

- Hasil `bun run build` ada di `dist/`. Karena `copyPublicDir: false`, sajikan
  folder `public/` (aset + docs) di samping `dist/`.
- Tiap rute sudah punya `dist/<rute>/index.html`, jadi server harus menyajikan
  directory index (`/dokter/x/` → `dist/dokter/x/index.html`) sebelum jatuh ke
  SPA fallback. SPA fallback (`FallbackResource /index.html` atau rewrite
  setara) tetap perlu untuk alamat tak dikenal dan tautan tanpa garis miring.
- `dist/sitemap.xml` dan `dist/robots.txt` harus ikut tersaji di akar domain,
  lalu daftarkan sitemap di Google Search Console.
- Backend Neon tidak perlu di-deploy ulang bersama situs statis; skema hanya
  diterapkan manual lewat `neon psql < neon/schema-awal.sql` bila berubah.
