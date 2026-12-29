/**
 * Klien pemesanan langsung untuk Neon Data API (PostgREST-compatible).
 *
 * Memanggil Neon Data API untuk modul Mutu / IKP / Kepuasan / SIGAT dan
 * pendaftaran online. Data modul disimpan sebagai satu JSONB per baris per
 * tabel (lihat neon/schema-awal.sql). Baca mengembalikan `data`, tulis
 * mengembalikan `data` yang disimpan.
 *
 * Tidak ada fallback localStorage di lapisan ini: bila Neon belum
 * dikonfigurasi atau menolak request, kegagalan dilaporkan lewat status
 * (`getStatus`) dan pemanggil menerima null/error. Halaman menampilkan
 * status kosong yang dapat dipakai, bukan data perangkat lama.
 *
 * Status `mode`: "memeriksa" (belum ada permintaan), "neon" (permintaan
 * terakhir diterima), "offline" (belum dikonfigurasi atau permintaan gagal).
 */

import { accessToken, refreshSession } from "./auth";
import { NEON_AUTH_URL, NEON_URL as URL, neonAuthConfigured, neonConfigured } from "./neon-config";

// `neonConfigured` hanya berasal dari neon-config.js (URL Data API ada dan
// valid). Modul ini tidak menghitung ulang dari kunci lain, supaya status
// "tersambung" tidak pernah muncul saat URL kosong.
const backend = { mode: neonConfigured ? "memeriksa" : "offline", error: "" };
let statusSnapshot = { ...backend, configured: neonConfigured };
const listeners = new Set();

function mark(ok, error = "") {
  backend.mode = ok ? "neon" : "offline";
  backend.error = ok ? "" : error;
  statusSnapshot = { ...backend, configured: neonConfigured };
  listeners.forEach((fn) => fn());
}

export function subscribeStatus(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export const getStatus = () => statusSnapshot;
export { neonConfigured };
export const neonMode = () => backend.mode;

/*
 * Token anonim Neon Auth untuk pengunjung belum masuk. Data API menolak
 * request tanpa JWT sama sekali (401 PGRST302), jadi formulir publik
 * (/daftar, /tiket, /pengaduan, newsletter) wajib membawa JWT role
 * `anonymous` dari GET /token/anonymous. Token di-cache di memori sampai
 * mendekati kedaluwarsa; kegagalan TIDAK di-cache supaya panggilan berikut
 * mencoba lagi (tidak ada poison-cache seperti cache ketersediaan dulu).
 */
let anonToken = null;
let anonTokenPromise = null;

function tokenExpired(token) {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return Number(payload.exp || 0) * 1000 <= Date.now() + 30_000;
  } catch {
    return true;
  }
}

async function anonymousToken() {
  if (!neonAuthConfigured) return null;
  if (anonToken && !tokenExpired(anonToken)) return anonToken;
  if (anonTokenPromise) return anonTokenPromise;
  anonTokenPromise = (async () => {
    try {
      const response = await fetch(`${NEON_AUTH_URL}/token/anonymous`);
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.token) return null;
      anonToken = data.token;
      return anonToken;
    } catch {
      return null;
    } finally {
      anonTokenPromise = null;
    }
  })();
  return anonTokenPromise;
}

async function call(path, { method = "GET", body, prefer } = {}, retry = true) {
  // Jangan pernah fetch ke origin relatif: tanpa URL Data API, gagal di sini.
  if (!neonConfigured) {
    const offline = new Error("Neon belum dikonfigurasi (VITE_NEON_URL kosong).");
    offline.code = "OFFLINE";
    throw offline;
  }

  // Data API memakai JWT sesi bila masuk, atau JWT anonim untuk formulir
  // publik. Tanpa JWT sama sekali server menjawab 401 PGRST302.
  const jwt = (await accessToken()) || (await anonymousToken());
  const headers = { "Content-Type": "application/json" };
  if (jwt) headers.Authorization = `Bearer ${jwt}`;
  if (prefer) headers.Prefer = prefer;

  const response = await fetch(`${URL}/rest/v1/${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (response.status === 401 && retry) {
    const fresh = await refreshSession(true);
    if (fresh) return call(path, { method, body, prefer }, false);
  }

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    let message = text;
    let code = "";
    try {
      const parsed = JSON.parse(text);
      message = parsed.message || text;
      code = parsed.code || "";
    } catch {}
    const error = new Error(message || `Neon ${response.status}`);
    error.code = code;
    throw error;
  }

  if (response.status === 204) return null;
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

async function query(path, { method = "GET", body, prefer } = {}) {
  if (!neonConfigured) return null;
  try {
    const data = await call(path, { method, body, prefer });
    mark(true);
    return data;
  } catch (error) {
    mark(false, error.message || "Neon gagal diakses");
    return null;
  }
}

const dataFrom = (rows) =>
  !Array.isArray(rows) ? null : rows.map((row) => row.data || row);

/** Panggil RPC Neon (slot_terisi, daftar_online, cek_tiket, sigat_*). */
export async function rpc(name, params) {
  if (!neonConfigured) {
    const offline = new Error("Neon belum dikonfigurasi.");
    offline.code = "OFFLINE";
    throw offline;
  }
  try {
    const data = await call(`rpc/${name}`, { method: "POST", body: params });
    mark(true);
    return data;
  } catch (error) {
    // Penolakan aturan bisnis (kuota penuh, batas nomor, rate limit, nomor
    // tidak valid, tiket tidak ditemukan) bukan gangguan backend: jangan
    // tandai Neon offline, supaya banner "Database menolak akses" tidak
    // menutupi pesan yang benar untuk pengguna.
    const rule = /SLOT_PENUH|BATAS_NOMOR|RATE_LIMIT|NOMOR_TIDAK_VALID|TIKET_TIDAK_DAPAT_UBAH|TIDAK_DITEMUKAN/.test(
      error.message || ""
    );
    if (!rule) mark(false, `${name}: ${error.message}`);
    const failure = new Error(error.message);
    failure.code = error.code || "";
    throw failure;
  }
}

/** SELECT satu tabel (contoh: "skm_responses?select=data&order=created_at.desc&limit=500"). */
export const select = async (table, filter = "select=data&limit=500") =>
  dataFrom(await query(`${table}?${filter}`));

/**
 * INSERT satu baris penuh; mengembalikan `data` yang disimpan.
 *
 * `row` harus memuat kolom tabel, bukan hanya JSONB: `{ id, data, ... }`
 * plus kolom denormalisasi sesuai tabel (`unit`/`employee`/`status`) dan
 * `user_id` pemilik (klaim `sub` JWT) untuk lolos RLS. Mengirim hanya
 * `{ data }` melanggar PK `id` (23502) dan RLS `user_id` (42501).
 * Contoh: insert("ikp_reports", { id, data: entry, unit, user_id }).
 */
export const insert = async (table, row) =>
  dataFrom(
    await query(`${table}?select=data`, {
      method: "POST",
      body: row,
      prefer: "return=representation",
    })
  );

/**
 * UPSERT satu baris penuh berdasarkan PK; mengembalikan `data` disimpan.
 * Sama seperti `insert`, `row` memuat `{ id, data, ...kolom, user_id }`.
 */
export const upsert = async (table, row) =>
  dataFrom(
    await query(`${table}?select=data&on_conflict=id`, {
      method: "POST",
      body: row,
      prefer: "return=representation,resolution=merge-duplicates",
    })
  );
