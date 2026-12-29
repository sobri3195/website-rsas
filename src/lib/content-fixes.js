/**
 * Koreksi konten PHP yang sudah berubah.
 *
 * Konten halaman berasal dari salinan PHP di site-content.json; berkas itu
 * sengaja tidak disunting. Perbaikan diterapkan di lapisan React supaya ekspor
 * berikutnya tidak menimpanya.
 *
 * Angka tempat tidur tidak ditulis di sini: /profil dan /kontak memakai
 * `applyBedCapacity` dari src/data/bed-capacity.js, sumber yang sama dengan
 * kartu KAPASITAS di beranda.
 */

import { applyBedCapacity } from "../data/bed-capacity";

/**
 * Kata pengantar /status-layanan menyebut halaman "diperbarui langsung" dan
 * "menyegarkan dirinya otomatis". Kenyataannya halaman ini adalah salinan
 * statis situs PHP (status per 17 Nov 2026); polling live di main.js sudah
 * dihapus, jadi teksnya diselaraskan sebelum dirender.
 */
const fixStatusLayanan = (html) =>
  html.replace(
    "Informasi kesiapan tiap layanan RSAU, diperbarui langsung oleh admin rumah sakit. Halaman ini menyegarkan dirinya secara otomatis.",
    "Informasi kesiapan tiap layanan RSAU berdasarkan salinan status per 17 November 2026. Halaman ini tidak lagi " +
      "menyegarkan otomatis; hubungi rumah sakit untuk status terbaru."
  );

/**
 * Pil "OPERASIONAL" pada kartu layanan berasal dari cuplikan status situs PHP
 * per 17 Nov 2026 dan tidak pernah diperbarui — tampilannya menyiratkan status
 * live, padahal strip status live sudah dihapus. Status snapshot tetap tersedia
 * (bertanggal) di /status-layanan, jadi pil tanpa tanggal ini dibuang.
 * Hanya teks tepat "OPERASIONAL" yang disentuh; pil keterangan lain di halaman
 * detail layanan tidak berubah.
 */
const STATIC_STATUS_PILL = /\s*<p\b[^>]*class="[^"]*\bstatus-pill\b[^"]*"[^>]*>\s*OPERASIONAL\s*<\/p>/gi;

export function removeStaticStatusPills(html) {
  return html ? html.replace(STATIC_STATUS_PILL, "") : html;
}

/**
 * Pengantar /layanan menjanjikan setiap kartu menampilkan status kesiapan.
 * Setelah pil statis dibuang, janji itu tidak lagi benar; arahkan pembaca ke
 * salinan status yang bertanggal.
 */
const fixLayananIntro = (html) =>
  html.replace(
    "Setiap layanan ditampilkan dengan status kesiapan operasional.",
    "Kartu ini tidak menampilkan status kesiapan. Salinan status per 17 November 2026 tersedia di halaman " +
      '<a href="/status-layanan">Status Layanan</a>; hubungi rumah sakit untuk status terbaru.'
  );

/**
 * Deskripsi meta yang tidak boleh lagi berbunyi "diperbarui langsung":
 * dipakai App (meta tag klien) dan scripts/prerender.mjs (HTML statis + OG).
 */
export const PAGE_DESCRIPTION_FIXES = {
  "/status-layanan":
    "Kesiapan operasional tiap layanan RSAU berdasarkan salinan status per 17 November 2026; " +
    "halaman ini tidak diperbarui otomatis.",
};

/** Tambahkan submenu dokter pada navigasi desktop tanpa mengubah data ekspor. */
export function applyHeaderMenu(html) {
  if (!html) return html;
  return html.replace(
    '<a href="/dokter" class="" data-i18n="nav:dokter">Dokter</a>',
    '<details class="nav-dropdown">' +
      '<summary class="nav-dropdown-trigger" data-i18n="nav:dokter">Dokter</summary>' +
      '<div class="nav-dropdown-menu">' +
        '<a href="/dokter">Direktori Dokter</a>' +
        '<a href="/jadwal-dokter" data-i18n="nav:jadwal">Jadwal Dokter</a>' +
      '</div>' +
    '</details>'
  );
}

/** Setiap halaman berisi daftar fungsi yang menerima dan mengembalikan HTML. */
const FIXES = {
  "/profil": [applyBedCapacity],
  "/kontak": [applyBedCapacity],
  "/status-layanan": [fixStatusLayanan],
  "/layanan": [fixLayananIntro, removeStaticStatusPills],
};

export function applyContentFixes(html, path) {
  const fixes = FIXES[path];
  if (!fixes || !html) return html;
  return fixes.reduce((text, fix) => fix(text), html);
}
