/**
 * Tanggal kalender lokal (YYYY-MM-DD).
 *
 * `new Date().toISOString().slice(0, 10)` memakai UTC: antara pukul 00:00–06:59
 * WIB nilainya masih tanggal kemarin, sehingga presensi, pengaduan, dan
 * keputusan verifikasi tercatat sehari lebih awal.
 */
export function localDate(date = new Date()) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
