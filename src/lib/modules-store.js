/**
 * Penyimpanan data modul Mutu / IKP / Kepuasan / SIGAT di Neon Data API.
 *
 * Data disimpan sebagai satu JSONB per baris (kolom `data` pada tabel di
 * `neon/schema-awal.sql`). Baca dan tulis memanggil Neon langsung.
 *
 * Tidak ada fallback localStorage: bila Neon belum dikonfigurasi atau
 * menolak request, baca mengembalikan daftar kosong (halaman tetap dapat
 * dibuka dengan status kosong) dan tulis mengembalikan `{ ok: false, error }`
 * tanpa menyimpan apa pun di perangkat. Daftar yang tampil antar-aksi dalam
 * satu sesi hanya dari cache memori (hilang saat halaman ditutup).
 */

import { getUser } from "./auth";
import { getStatus, insert, rpc, select, upsert } from "./neon";
import { localDate } from "./local-date";

/** Cache memori sesi ini saja — bukan penyimpanan perangkat. */
const cache = {
  skm: [],
  ikp: [],
  attendance: [],
  requests: [],
};

const merge = (entry, list) => [entry, ...list.filter((item) => item.id !== entry.id)];

/**
 * Sukses tulis hanya bila Data API benar-benar mengembalikan baris tersimpan.
 * `[]` (mis. RLS menyembunyikan baris yang baru ditulis) dan `null` (gagal /
 * belum dikonfigurasi) TIDAK boleh dihitung sukses — keduanya truthy/falsy
 * tidak cukup; array kosong adalah sukses palsu.
 */
const hasSavedRow = (saved) => Array.isArray(saved) && saved.length > 0;

/**
 * Normalisasi hasil RPC boolean (`sigat_verifikasi` returns boolean).
 * PostgREST bisa mengembalikan `true`, `[true]`, atau `{sigat_verifikasi: true}`;
 * hanya `true` eksplisit yang berarti keputusan tersimpan. `[false]` adalah
 * array (truthy) sehingga `if (saved)` lama mengira penolakan RPC sebagai sukses.
 */
function rpcBoolean(result) {
  const value = Array.isArray(result) ? result[0] : result;
  if (value && typeof value === "object") {
    return value.sigat_verifikasi === true || value.result === true;
  }
  return value === true || value === "true";
}

/** Id pemilik dari sesi Neon Auth — harus sama dengan klaim `sub` JWT untuk RLS. */
const ownerId = () => getUser()?.id || "";

/**
 * Bangun baris tabel penuh dari entri: PK `id`, JSONB `data`, kolom
 * denormalisasi (`unit`/`employee`/`status`), dan `user_id` pemilik.
 * Tanpa ini INSERT ditolak (PK 23502 / RLS 42501).
 */
function rowFor(table, entry) {
  const base = { id: entry.id, data: entry, user_id: ownerId() };
  if (table === "skm_responses" || table === "ikp_reports") return { ...base, unit: entry.unit || "" };
  if (table === "sigat_attendance") return { ...base, employee: entry.employee || "" };
  if (table === "sigat_requests") return { ...base, status: entry.status || "menunggu" };
  return base;
}

export const backendStatus = getStatus;

/**
 * Profil staf (NRP/unit/nama tampilan) dari `staff_profiles`.
 * Neon Auth tidak menyimpan field kustom NRP/unit di tabel `neon_auth.user`,
 * jadi profil ini yang dibaca SIGAT; baris dibatasi RLS ke pemiliknya.
 * Kembali `null` bila belum ada profil (akun baru) — presensi lalu diblokir
 * dengan pesan jelas, bukan diam-diam.
 */
export async function loadStaffProfile() {
  const uid = ownerId();
  if (!uid) return null;
  const rows = await select(
    "staff_profiles",
    `select=nrp,unit,display_name&user_id=eq.${uid}&limit=1`
  );
  return Array.isArray(rows) && rows[0] ? rows[0] : null;
}

/** Kosongkan cache memori — dipakai saat keluar. */
export function clearCache() {
  cache.skm = [];
  cache.ikp = [];
  cache.attendance = [];
  cache.requests = [];
}

/* ------------------------------------------------------------ SKM */

export async function loadResponses() {
  const rows = await select("skm_responses", "select=data&order=created_at.desc&limit=500");
  cache.skm = rows ?? [];
  return cache.skm;
}

/** Rekap agregat tanpa nama/komentar/unit untuk halaman publik dan pengisi survei. */
export async function loadPublicSkmStats() {
  const rows = await rpc("skm_rekap_publik", {});
  return Array.isArray(rows) ? rows : [];
}

export async function addResponse(response) {
  const saved = await insert("skm_responses", rowFor("skm_responses", response));
  if (hasSavedRow(saved)) {
    cache.skm = merge(response, cache.skm).slice(0, 300);
    return { ok: true, mode: "neon", list: cache.skm, response };
  }
  return {
    ok: false,
    error: getStatus().error || "Database menolak jawaban ini.",
    response,
  };
}

/* ------------------------------------------------------------ IKP */

export async function loadReports() {
  const rows = await select("ikp_reports", "select=data&order=created_at.desc&limit=500");
  cache.ikp = rows ?? [];
  return cache.ikp;
}

export async function addReport(report) {
  let entry = report;
  let saved = await insert("ikp_reports", rowFor("ikp_reports", entry));
  if (!hasSavedRow(saved) && /23505|duplicate key/i.test(getStatus().error)) {
    entry = { ...entry, id: resuffix(entry.id) };
    saved = await insert("ikp_reports", rowFor("ikp_reports", entry));
  }
  if (hasSavedRow(saved)) {
    cache.ikp = merge(entry, cache.ikp).slice(0, 200);
    return { ok: true, mode: "neon", list: cache.ikp, report: entry };
  }
  return { ok: false, error: getStatus().error || "Database menolak laporan ini.", report: entry };
}

/** IKM = rata-rata nilai unsur × 25 (skala 0–100). */
export function ikmFromAnswers(answers, questions) {
  const values = questions.map((question) => Number(answers[question.id])).filter((value) => value >= 1 && value <= 4);
  if (!values.length) return 0;
  const mean = values.reduce((total, value) => total + value, 0) / questions.length;
  return Number((mean * 25).toFixed(2));
}

/* Kelas mutu dipakai juga oleh agregasi manajerial (src/lib/manajerial.js). */
export { qualityClass } from "../data/quality-seed";

/* ------------------------------------------- SIGAT: presensi & pengajuan */

export async function loadAttendance(employee = "") {
  const filter = employee ? `&employee=eq.${encodeURIComponent(employee)}` : "";
  const rows = await select("sigat_attendance", `select=data&order=created_at.desc&limit=180${filter}`);
  cache.attendance = rows ?? [];
  return cache.attendance;
}

/** Simpan/ubah catatan presensi satu tanggal (upsert pada id). */
export async function saveAttendance(record, employee = "") {
  const entry = { ...record, employee, id: `${employee || "pegawai"}:${record.date}` };
  // Tanpa NRP, id upsert menjadi ":tanggal" yang dipakai BERSAMA semua
  // pegawai tanpa metadata — catatan saling menimpa. Tolak di lapisan ini
  // juga (paranoid), bukan hanya di halaman.
  if (!employee) {
    return {
      ok: false,
      error: "NRP pegawai belum terisi pada akun ini — presensi tidak disimpan agar tidak tercampur pegawai lain.",
      record: entry,
    };
  }
  const saved = await upsert("sigat_attendance", rowFor("sigat_attendance", entry));
  if (hasSavedRow(saved)) {
    cache.attendance = [entry, ...cache.attendance.filter((item) => item.date !== record.date)].slice(0, 180);
    return { ok: true, mode: "neon", list: cache.attendance, record: entry };
  }
  return {
    ok: false,
    error: getStatus().error || "Database menolak catatan presensi ini.",
    record: entry,
  };
}

export async function loadRequests() {
  let rows = await select("sigat_requests", "select=data&order=created_at.desc&limit=200");
  if (getUser()?.role === "sdm") {
    try {
      const viaRpc = await rpc("sigat_pengajuan_verifikasi", {});
      // RPC mengembalikan tabel (pk, t): entri pengajuan ada di kolom `t`,
      // bukan `data`. Memakai baris mentah membuat status/id tak terbaca
      // sehingga daftar verifikasi SDM kosong dan keputusan tak terlacak.
      if (Array.isArray(viaRpc) && viaRpc.length) rows = viaRpc.map((row) => row.t || row.data || row);
    } catch {}
  }
  cache.requests = rows ?? [];
  return cache.requests;
}

export async function addRequest(request, staff = {}) {
  let entry = {
    ...request,
    employee: staff.name || "",
    nrp: staff.nrp || "",
    unit: staff.unit || "",
  };
  let saved = await insert("sigat_requests", rowFor("sigat_requests", entry));
  if (!hasSavedRow(saved) && /23505|duplicate key/i.test(getStatus().error)) {
    entry = { ...entry, id: resuffix(entry.id) };
    saved = await insert("sigat_requests", rowFor("sigat_requests", entry));
  }
  if (hasSavedRow(saved)) {
    cache.requests = merge(entry, cache.requests).slice(0, 200);
    return { ok: true, mode: "neon", list: cache.requests, request: entry };
  }
  return { ok: false, error: getStatus().error || "Database menolak pengajuan ini.", request: entry };
}

/** Verifikasi pengajuan oleh SDM/admin: setujui atau tolak, dengan catatan. */
export async function decideRequest(id, status, note = "") {
  const reviewed = localDate();
  let saved;
  try {
    saved = await rpc("sigat_verifikasi", {
      p_id: id,
      p_status: status,
      p_note: note || null,
    });
  } catch (error) {
    // RPC gagal (offline / 401 / error server): jangan ubah cache.
    return { ok: false, error: error.message || "Database menolak keputusan ini." };
  }
  // RPC menjawab `false` bila pemanggil bukan SDM/admin, status tidak sah,
  // atau id tidak ada. Itu BUKAN sukses — jangan ubah cache, laporkan jujur.
  // (`[false]` adalah array truthy, jadi `if (saved)` tidak cukup.)
  if (!rpcBoolean(saved)) {
    return {
      ok: false,
      error:
        getStatus().error ||
        "Database menolak keputusan ini (pengajuan tidak ditemukan atau Anda bukan SDM/admin).",
    };
  }
  cache.requests = cache.requests.map((item) =>
    item.id === id ? { ...item, status, note, reviewed } : item
  );
  return { ok: true, mode: "neon", list: cache.requests };
}

/* --------------------------------------------------------------- nomor */

const ID_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

function randomSuffix(length = 6) {
  const bytes = new Uint8Array(length);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
  else for (let index = 0; index < length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
  return [...bytes].map((value) => ID_ALPHABET[value % ID_ALPHABET.length]).join("");
}

const resuffix = (id) => `${String(id).replace(/-[0-9A-Z]{6}$/, "")}-${randomSuffix()}`;

function nextSequenceId(prefix, existing) {
  const year = new Date().getFullYear();
  const numbers = existing
    .map((item) => Number(String(item.id || "").split("-")[2]))
    .filter((value) => Number.isFinite(value));
  const next = (numbers.length ? Math.max(...numbers) : 0) + 1;
  return `${prefix}-${year}-${String(next).padStart(4, "0")}-${randomSuffix()}`;
}

/** Nomor pengajuan SIGAT, mis. SIGAT-2026-0045-K7QX. */
export const nextRequestId = (existing) => nextSequenceId("SIGAT", existing);

/** Nomor laporan IKP, mis. IKP-2026-0013-M3ZR. */
export const nextReportId = (existing) => nextSequenceId("IKP", existing);
