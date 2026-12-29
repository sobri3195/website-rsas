/**
 * Data acuan modul SIGAT (presensi pegawai).
 *
 * SIGAT aslinya aplikasi Node + SQLite dengan login pegawai (nama depan,
 * NRP/NIP, kata sandi), GPS radius, dan selfie. Di aplikasi statis ini tidak ada
 * server maupun kamera server-side, jadi presensi dicatat lokal dan jadwal
 * dibangkitkan dari pola rotasi tetap.
 */

export const SHIFTS = {
  pagi: { label: "Pagi", start: "07:00", end: "14:00" },
  siang: { label: "Siang", start: "14:00", end: "21:00" },
  malam: { label: "Malam", start: "21:00", end: "07:00" },
  libur: { label: "Libur", start: null, end: null },
};

/** Rotasi mingguan contoh (indeks 0 = Minggu, mengikuti Date#getDay). */
export const WEEK_ROTATION = ["libur", "pagi", "pagi", "siang", "siang", "pagi", "libur"];

/** Toleransi keterlambatan dalam menit. */
export const LATE_TOLERANCE_MIN = 10;

export const REQUEST_TYPES = [
  { id: "izin", label: "Izin" },
  { id: "cuti", label: "Cuti tahunan" },
  { id: "sakit", label: "Sakit" },
  { id: "dinas", label: "Dinas luar" },
];

export const LOCATION = {
  label: "RSAU Prof. dr. Abdulrachman Saleh, Pancoran",
  radius: 150,
};

export function shiftForDate(date) {
  return WEEK_ROTATION[date.getDay()];
}

/** "07:32" → 452 menit. */
export function minutesOf(time) {
  if (!time) return null;
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
}

export function isLate(time, shiftKey) {
  const shift = SHIFTS[shiftKey];
  if (!shift.start || !time) return false;
  return minutesOf(time) > minutesOf(shift.start) + LATE_TOLERANCE_MIN;
}
