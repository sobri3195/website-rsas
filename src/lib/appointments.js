/**
 * Pendaftaran online (rawat jalan): slot dari jadwal dokter, kuota per slot,
 * nomor antrean, dan tiket.
 *
 * Sumber slot: src/data/jadwal-dokter.js (jam praktik per dokter per hari).
 * Setiap blok praktik dipecah menjadi slot 30 menit dengan kuota 4 pasien.
 *
 * Penyimpanan: Neon Data API lewat tiga RPC di neon/schema-awal.sql
 *   - slot_terisi(p_date)      → sisa kuota per slot (tanpa membuka isi tabel)
 *   - daftar_online(...)       → cek kuota + nomor antrean + kode tiket, atomik
 *   - cek_tiket(code, phone)   → tiket hanya untuk pemilik nomor HP
 *
 * Tidak ada fallback localStorage: bila Neon belum dikonfigurasi atau RPC
 * gagal, fungsi melempar Error yang jelas dan tidak ada tiket di perangkat.
 * Halaman menampilkan form kosong yang siap dipakai ulang.
 */

import { DOCTORS, minutes } from "../data/jadwal-dokter.js";
import { rpc } from "./neon";

export const SLOT_MINUTES = 30;
export const SLOT_CAPACITY = 4;
export const BOOKING_DAYS = 21;

const pad = (value) => String(value).padStart(2, "0");
const hhmm = (total) => `${pad(Math.floor(total / 60))}:${pad(total % 60)}`;

export const isoDate = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export function formatDate(value, { short = false } = {}) {
  const date = new Date(`${value}T00:00:00`);
  return date.toLocaleDateString("id-ID", {
    weekday: short ? "short" : "long",
    day: "numeric",
    month: short ? "short" : "long",
    year: short ? undefined : "numeric",
  });
}

/** Slot 30 menit untuk satu dokter pada satu tanggal. */
export function slotWindows(doctor, dateISO) {
  const day = new Date(`${dateISO}T00:00:00`).getDay();
  const now = new Date();
  const today = isoDate(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  return doctor.slots
    .filter((block) => block.day === day)
    .flatMap((block) => {
      const windows = [];
      for (let start = minutes(block.start); start + SLOT_MINUTES <= minutes(block.end); start += SLOT_MINUTES) {
        // Slot hari ini yang sudah lewat (atau tinggal <15 menit) tidak dijual.
        if (dateISO === today && start < nowMinutes + 15) continue;
        windows.push({ start: hhmm(start), end: hhmm(start + SLOT_MINUTES) });
      }
      return windows;
    });
}

/** Tanggal-tanggal terdekat ketika dokter punya jadwal. */
export function availableDates(doctor, days = BOOKING_DAYS) {
  const out = [];
  const base = new Date();
  base.setHours(0, 0, 0, 0);
  for (let offset = 0; offset <= days; offset += 1) {
    const date = new Date(base);
    date.setDate(base.getDate() + offset);
    const value = isoDate(date);
    if (slotWindows(doctor, value).length) out.push(value);
  }
  return out;
}

export const doctorsOfPoli = (poli) => DOCTORS.filter((doctor) => doctor.poli === poli);

const digits = (value) => (value || "").replace(/\D/g, "");

/** Jumlah pendaftar per slot pada satu tanggal: { "slug|HH:MM": terisi }. */
export async function loadTaken(dateISO) {
  const rows = await rpc("slot_terisi", { p_date: dateISO });
  // Neon mengirim time sebagai "08:00:00"; kunci internal memakai "08:00".
  return Object.fromEntries(
    (rows || []).map((row) => [`${row.doctor_slug}|${String(row.start_time).slice(0, 5)}`, Number(row.terisi)])
  );
}

/**
 * Daftarkan pasien. Mengembalikan tiket; melempar Error("SLOT_PENUH") bila
 * kuota habis dan Error lain untuk kegagalan teknis (termasuk Neon belum
 * dikonfigurasi). Tidak ada tiket cadangan di perangkat.
 */
export async function register({ doctor, date, start, end, name, phone, payment, complaint }) {
  const payload = {
    p_doctor_slug: doctor.slug,
    p_doctor_name: doctor.name,
    p_poli: doctor.poli,
    p_room: doctor.room,
    p_date: date,
    p_start: start,
    p_end: end,
    p_capacity: SLOT_CAPACITY,
    p_name: name,
    p_phone: digits(phone),
    p_payment: payment,
    p_complaint: complaint || "",
  };

  let rows;
  try {
    rows = await rpc("daftar_online", payload);
  } catch (error) {
    // Semua pelanggaran aturan memakai SQLSTATE P0001; jangan disamakan.
    // Pesan dari RPC adalah kode aturannya (SLOT_PENUH, BATAS_NOMOR,
    // RATE_LIMIT, NOMOR_TIDAK_VALID), jadi teruskan kode yang benar.
    const message = error.message || "";
    const rule = ["SLOT_PENUH", "BATAS_NOMOR", "RATE_LIMIT", "NOMOR_TIDAK_VALID", "JADWAL_TIDAK_VALID", "DATA_TIDAK_VALID"].find((code) =>
      message.includes(code)
    );
    if (rule) throw new Error(rule);
    throw error;
  }

  const row = Array.isArray(rows) ? rows[0] : rows;
  if (!row) {
    throw new Error("Database tidak mengembalikan tiket. Pendaftaran belum tersimpan — coba lagi.");
  }

  return {
    code: row.code,
    queue: Number(row.queue_no),
    doctorName: row.doctor_name,
    poli: row.poli,
    room: row.room,
    date: row.date,
    start: String(row.start_time).slice(0, 5),
    end: String(row.end_time).slice(0, 5),
    status: row.status,
    name,
    phone: digits(phone),
  };
}

const toTicket = (row) => ({
  code: row.code,
  queue: Number(row.queue_no),
  doctorName: row.doctor_name,
  poli: row.poli,
  room: row.room,
  date: row.date,
  start: String(row.start_time).slice(0, 5),
  end: String(row.end_time).slice(0, 5),
  status: row.status,
  name: row.patient_name,
});

/** Cari tiket dengan kode + nomor HP pendaftar. */
export async function findTicket(code, phone) {
  const clean = String(code || "").trim().toUpperCase();
  const phoneDigits = digits(phone);
  if (!clean) throw new Error("KODE_KOSONG");

  const rows = await rpc("cek_tiket", { p_code: clean, p_phone: phoneDigits });
  if (!rows || !rows.length) throw new Error("TIDAK_DITEMUKAN");
  return toTicket(rows[0]);
}

/**
 * Riwayat tiket untuk satu nomor HP.
 * Tanpa kode tiket, server menyamarkan kode & nama pasien; kirim kode untuk
 * mendapat data penuh (kode + nomor HP adalah kredensial /reschedule).
 */
export async function findTicketsByPhone(phone, code = "") {
  const phoneDigits = digits(phone);
  if (phoneDigits.length < 9) throw new Error("Nomor HP tidak valid.");
  const clean = String(code || "").trim().toUpperCase();
  const rows = await rpc("riwayat_tiket", { p_phone: phoneDigits, p_code: clean || null });
  return Array.isArray(rows) ? rows.map((row) => ({ ...toTicket(row), masked: Boolean(row.masked) })) : [];
}

/**
 * Pindahkan tiket (status 'menunggu') ke tanggal/jam baru. Dokter tidak berubah.
 * Melempar SLOT_PENUH / TIKET_TIDAK_DAPAT_UBAH / TIDAK_DITEMUKAN bila gagal.
 */
export async function rescheduleTicket({ code, phone, date, start, end }) {
  const clean = String(code || "").trim().toUpperCase();
  const payload = {
    p_code: clean,
    p_phone: digits(phone),
    p_date: date,
    p_start: start,
    p_end: end,
  };
  let rows;
  try {
    rows = await rpc("ubah_jadwal", payload);
  } catch (error) {
    if (/SLOT_PENUH|TIKET_TIDAK_DAPAT_UBAH|TIDAK_DITEMUKAN|JADWAL_TIDAK_VALID/.test(error.message || "")) {
      throw new Error(error.message);
    }
    throw error;
  }
  const row = Array.isArray(rows) ? rows[0] : rows;
  if (!row) throw new Error("Database tidak mengembalikan tiket. Jadwal belum diubah — coba lagi.");
  return toTicket(row);
}
