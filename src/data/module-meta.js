/**
 * Judul & deskripsi modul React.
 *
 * Dipakai dua tempat: App.jsx (judul tab + meta saat navigasi klien) dan
 * scripts/prerender.mjs (HTML statis per rute). Satu sumber supaya tidak
 * menyimpang.
 */

export const MODULE_META = {
  "/grafik-inm": {
    title: "Tabel & Grafik INM 2026 — RSAU Prof. dr. Abdulrachman Saleh",
    description: "Tabel dan grafik capaian 13 Indikator Nasional Mutu RSAU Prof. dr. Abdulrachman Saleh periode Juli–November 2026.",
  },
  "/mutu": {
    title: "Indikator Mutu — RSAU Prof. dr. Abdulrachman Saleh",
    description:
      "Capaian indikator mutu nasional dan prioritas rumah sakit dibandingkan target Komite Mutu.",
  },
  "/ikp": {
    title: "Laporan Insiden (IKP) — RSAU Prof. dr. Abdulrachman Saleh",
    description:
      "Pelaporan insiden keselamatan pasien dengan grading risiko otomatis dari matriks dampak dan probabilitas.",
  },
  "/daftar": {
    title: "Pendaftaran Online — RSAU Prof. dr. Abdulrachman Saleh",
    description:
      "Daftar antrean rawat jalan: pilih poliklinik, dokter, dan jam praktik; dapatkan nomor antrean dan tiket.",
  },
  "/tiket": {
    title: "Cek Tiket & Antrean — RSAU Prof. dr. Abdulrachman Saleh",
    description: "Cek tiket pendaftaran rawat jalan dengan kode tiket dan nomor HP pendaftar.",
  },
  "/riwayat": {
    title: "Riwayat Kunjungan — RSAU Prof. dr. Abdulrachman Saleh",
    description: "Lihat riwayat tiket kunjungan rawat jalan berdasarkan nomor HP pendaftar.",
  },
  "/reschedule": {
    title: "Reschedule Kunjungan — RSAU Prof. dr. Abdulrachman Saleh",
    description: "Ubah jadwal kunjungan rawat jalan dengan kode tiket dan nomor HP pendaftar.",
  },
  "/sigat": {
    title: "SIGAT — Presensi Pegawai RSAU Prof. dr. Abdulrachman Saleh",
    description: "Presensi pegawai, jadwal shift, dan pengajuan izin/cuti SIGAT.",
  },
  "/jadwal-dokter": {
    title: "Kalender Praktik Dokter — RSAU Prof. dr. Abdulrachman Saleh",
    description:
      "Kalender mingguan jadwal praktik dokter RSAU Prof. dr. Abdulrachman Saleh dengan nama dari direktori dokter.",
  },
  "/manajerial": {
    title: "Tren IKP, Rekap SKM & Verifikasi SIGAT — RSAU Prof. dr. Abdulrachman Saleh",
    description:
      "Lapisan manajerial: tren insiden per unit dan grading, rekap kepuasan per unit/periode dengan ekspor CSV-PDF, serta verifikasi pengajuan SIGAT.",
  },
  "/masuk": {
    title: "Masuk pegawai — RSAU Prof. dr. Abdulrachman Saleh",
    description: "Login pegawai untuk modul IKP, survei kepuasan, dan presensi SIGAT.",
  },
  "/lupa-sandi": {
    title: "Lupa kata sandi — RSAU Prof. dr. Abdulrachman Saleh",
    description: "Minta tautan atur ulang kata sandi akun pegawai RSAU melalui email dinas.",
  },
  "/atur-ulang-sandi": {
    title: "Atur ulang kata sandi — RSAU Prof. dr. Abdulrachman Saleh",
    description: "Buat kata sandi baru untuk akun pegawai RSAU dari tautan email resmi.",
  },
  "/kepuasan": {
    title: "Survei Kepuasan Masyarakat — RSAU Prof. dr. Abdulrachman Saleh",
    description:
      "Survei kepuasan masyarakat 9 unsur PermenPANRB 14/2017 beserta rekap indeks kepuasan masyarakat.",
  },
};

/** Modul yang boleh diindeks & masuk sitemap; sisanya internal (noindex). */
export const PUBLIC_MODULES = new Set([
  "/grafik-inm",
  "/mutu",
  "/jadwal-dokter",
  "/daftar",
  "/tiket",
  "/riwayat",
  "/reschedule",
]);

/** Modul yang wajib login pegawai (digerbang di App.jsx). */
export const PROTECTED_MODULES = new Set(["/ikp", "/kepuasan", "/sigat", "/manajerial"]);

/** Rute internal: noindex, tanpa sitemap, dan ditolak robots.txt. */
export const NOINDEX_ROUTES = [
  "/masuk",
  "/lupa-sandi",
  "/atur-ulang-sandi",
  "/ikp",
  "/kepuasan",
  "/sigat",
  "/manajerial",
  "/cari",
];
