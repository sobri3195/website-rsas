/**
 * Uji alur kritis RSAS terhadap backend Neon sungguhan (bukan mock).
 *
 *   node --test tests/critical.test.mjs
 *
 * Yang diuji: login pegawai, simpan IKP, simpan SKM, daftar online sampai
 * tiket bisa dicek, verifikasi SIGAT oleh SDM, dan permintaan reset sandi.
 *
 * Kredensial akun uji dibaca dari `.env`:
 *   E2E_USER_EMAIL=rsas-test@example.com
 *   E2E_USER_PASSWORD=…
 * Jangan pakai akun produksi. Semua baris uji dihapus lagi di akhir.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import {
  authRequest,
  anonToken,
  ORIGIN,
  dataRequest,
  env,
  insert,
  login,
  rpc,
  select,
  sql,
  stamp,
  TEST_EMAIL,
} from "./helpers.mjs";

const PASSWORD = process.env.E2E_USER_PASSWORD || env("E2E_USER_PASSWORD");
assert.ok(
  PASSWORD,
  "E2E_USER_PASSWORD belum diisi. Tambahkan akun uji ke .env (bukan akun produksi)."
);

const EMAIL = process.env.E2E_USER_EMAIL || TEST_EMAIL;
const session = await login(EMAIL, PASSWORD);
const uid = session.user.id;
const anon = await anonToken();

const db = sql();
const today = new Date();
const wibToday = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(
  today.getDate()
).padStart(2, "0")}`;

const created = { ikp: [], skm: [], sigat: [], appointments: [], phones: [] };

test.after(async () => {
  for (const id of created.ikp) await db`delete from ikp_reports where id = ${id}`;
  for (const id of created.skm) await db`delete from skm_responses where id = ${id}`;
  for (const id of created.sigat) await db`delete from sigat_requests where id = ${id}`;
  for (const code of created.appointments) await db`delete from appointments where code = ${code}`;
  for (const phone of created.phones) {
    const hash = createHash("sha256").update(phone, "utf8").digest("hex");
    await db`delete from appointment_attempts where phone_hash = ${hash}`;
  }
});

/* --------------------------------------------------------------- login */
test("login: akun uji mendapat JWT dengan sub yang benar", async () => {
  assert.equal(session.user.email, EMAIL);
  assert.match(uid, /^[0-9a-f-]{36}$/i);

  const payload = JSON.parse(Buffer.from(session.jwt.split(".")[1], "base64url").toString("utf8"));
  assert.equal(payload.sub, uid, "klaim sub harus sama dengan user.id (dasar RLS)");
  assert.equal(payload.role, "authenticated");

  const me = await authRequest("/get-session", { method: "GET", cookie: session.cookie });
  assert.equal(me.status, 200);
  assert.equal(me.data?.user?.email, EMAIL, "cookie sesi harus mengenali akun yang sama");
});

test("login: kata sandi salah ditolak", async () => {
  const res = await authRequest("/sign-in/email", {
    body: { email: EMAIL, password: `${PASSWORD}-salah` },
  });
  assert.ok(res.status >= 400 && res.status < 500, `status ${res.status}`);
  assert.ok(!res.data?.token, "tidak boleh ada token untuk kredensial salah");
});

/* ----------------------------------------------------------------- IKP */
test("IKP: laporan tersimpan, terbaca pemiliknya, dan RLS menolak user_id asing", async () => {
  const id = `IKP-2099-${stamp()}`;
  const report = {
    id,
    date: wibToday,
    time: "09:15",
    unit: "IGD",
    type: "knc",
    impact: 3,
    probability: 3,
    grade: "kuning",
    status: "review",
    summary: "Uji otomatis alur IKP: pasien nyaris tertukar rekam medis.",
    action: "Verifikasi ganda diterapkan.",
    reporter: "Uji Otomatis",
    contact: "",
  };
  created.ikp.push(id);

  const saved = await insert("ikp_reports", { id, data: report, unit: report.unit, user_id: uid }, session.jwt);
  assert.equal(saved.status, 201, saved.text?.slice(0, 200));

  const rows = await select("ikp_reports", `select=*&id=eq.${encodeURIComponent(id)}`, session.jwt);
  assert.equal(rows.status, 200);
  assert.equal(rows.data?.length, 1, "laporan harus terbaca kembali");
  assert.equal(rows.data[0].data.summary, report.summary);
  assert.equal(rows.data[0].data.grade, "kuning");
  assert.equal(rows.data[0].unit, "IGD");

  // RLS: menulis atas nama pengguna lain harus ditolak.
  const foreign = await insert(
    "ikp_reports",
    { id: `IKP-2099-${stamp()}`, data: { ...report, id: `x-${stamp()}` }, unit: "IGD", user_id: "00000000-0000-0000-0000-000000000000" },
    session.jwt
  );
  assert.ok(foreign.status >= 400, `RLS harus menolak user_id asing, dapat ${foreign.status}`);
});

/* ----------------------------------------------------------------- SKM */
test("SKM: jawaban tersimpan dan ikm tersimpan sesuai 9 unsur", async () => {
  const id = `skm-e2e-${stamp()}`;
  const answers = { u1: 4, u2: 3, u3: 3, u4: 3, u5: 3, u6: 3, u7: 3, u8: 3, u9: 3 };
  const total = Object.values(answers).reduce((sum, value) => sum + value, 0);
  const ikm = Number(((total / 9) * 25).toFixed(2));
  const entry = {
    id,
    date: wibToday,
    unit: "poliklinik",
    unitLabel: "Poliklinik",
    name: "Uji Otomatis",
    comment: "Uji otomatis SKM.",
    answers,
    ikm,
  };
  created.skm.push(id);

  const saved = await insert("skm_responses", { id, data: entry, unit: entry.unit, user_id: uid }, session.jwt);
  assert.equal(saved.status, 201, saved.text?.slice(0, 200));

  const rows = await select("skm_responses", `select=*&id=eq.${encodeURIComponent(id)}`, session.jwt);
  assert.equal(rows.status, 200);
  assert.equal(rows.data?.[0]?.data?.ikm, ikm, "IKM = rata-rata 9 unsur × 25");
  assert.equal(ikm, 77.78);

  // Tanpa login, tabel ini tidak boleh bisa ditulis (tidak ada grant INSERT anon).
  const anonymous = await insert("skm_responses", { id: `skm-e2e-${stamp()}`, data: { id: "x" }, unit: "poliklinik" }, anon);
  assert.ok(anonymous.status >= 400, `anon tidak boleh INSERT langsung, dapat ${anonymous.status}`);
});

/* ------------------------------------------------------- daftar → tiket */
test("daftar online: tiket terbit, cek tiket cocok, nomor lain ditolak, batas nomor berlaku", async () => {
  const phone = `0813${String(Date.now()).slice(-8)}`;
  created.phones.push(phone);
  const base = {
    p_doctor_slug: "dr-ardi-sp-jp",
    p_doctor_name: "dr. Ardi Yudha, Sp.JP",
    p_poli: "Jantung",
    p_room: "Poliklinik Spesialis Jantung",
    p_date: "2026-12-11",
    p_capacity: 4,
    p_name: "Pasien Uji Otomatis",
    p_phone: phone,
    p_payment: "umum",
    p_complaint: "Uji otomatis alur pendaftaran.",
  };

  const first = await rpc("daftar_online", { ...base, p_start: "08:00", p_end: "08:30" }, anon);
  assert.equal(first.status, 200, first.text?.slice(0, 200));
  const ticket = Array.isArray(first.data) ? first.data[0] : first.data;
  assert.match(ticket.code, /^RSAU-\d{6}-[A-F0-9]{12}$/);
  assert.ok(Number(ticket.queue_no) >= 1);
  assert.equal(ticket.poli, "Jantung");
  created.appointments.push(ticket.code);

  const found = await rpc("cek_tiket", { p_code: ticket.code, p_phone: phone }, anon);
  assert.equal(found.status, 200);
  assert.equal(found.data?.length, 1, "tiket harus ditemukan dengan kode + nomor HP");
  assert.equal(found.data[0].code, ticket.code);

  const wrongPhone = await rpc("cek_tiket", { p_code: ticket.code, p_phone: "081300000000" }, anon);
  assert.equal(wrongPhone.status, 200);
  assert.equal(wrongPhone.data?.length, 0, "nomor HP lain tidak boleh melihat tiket");

  // Tiket ke-2 pada tanggal sama masih boleh.
  const second = await rpc("daftar_online", { ...base, p_start: "08:30", p_end: "09:00" }, anon);
  assert.equal(second.status, 200);
  created.appointments.push(second.data[0].code);

  // Tiket ke-3 harus ditolak oleh batas per nomor per tanggal.
  const third = await rpc("daftar_online", { ...base, p_start: "09:00", p_end: "09:30" }, anon);
  assert.ok(third.status >= 400, `tiket ke-3 harus ditolak, dapat ${third.status}`);
  assert.match(JSON.stringify(third.data), /BATAS_NOMOR/);

  // Privasi: anon tidak boleh membaca tabel appointments langsung.
  const direct = await dataRequest("appointments?select=code,phone&limit=1", { jwt: anon });
  assert.ok(direct.status >= 400, `anon tidak boleh SELECT appointments, dapat ${direct.status}`);
});

/* --------------------------------------------------------------- SIGAT */
test("SIGAT: SDM dapat menyetujui pengajuan; status & tanggal keputusan tersimpan (WIB)", async () => {
  const id = `SIGAT-2099-${stamp()}`;
  const entry = {
    id,
    type: "izin",
    from: wibToday,
    to: wibToday,
    reason: "Uji otomatis verifikasi SIGAT oleh SDM.",
    file: "",
    status: "menunggu",
    created: wibToday,
    employee: "RSAS Test",
    nrp: "540001",
    unit: "Bagian SDM",
  };
  created.sigat.push(id);

  const saved = await insert(
    "sigat_requests",
    { id, data: entry, status: "menunggu", user_id: uid },
    session.jwt
  );
  assert.equal(saved.status, 201, saved.text?.slice(0, 200));

  const approved = await rpc(
    "sigat_verifikasi",
    { p_id: id, p_status: "disetujui", p_note: "Uji otomatis" },
    session.jwt
  );
  assert.equal(approved.status, 200);
  assert.equal(approved.data, true, "RPC harus menjawab true untuk SDM");

  const rows = await select("sigat_requests", `select=data,status&id=eq.${encodeURIComponent(id)}`, session.jwt);
  assert.equal(rows.status, 200);
  const row = rows.data?.[0] || {};
  assert.equal(row.status, "disetujui");
  assert.equal(row.data?.status, "disetujui");
  assert.equal(row.data?.note, "Uji otomatis");
  assert.equal(row.data?.reviewed, wibToday, "tanggal keputusan memakai kalender WIB, bukan UTC");

  const badStatus = await rpc("sigat_verifikasi", { p_id: id, p_status: "entah", p_note: "" }, session.jwt);
  assert.equal(badStatus.data, false, "status tidak sah harus ditolak");

  const anonymousCall = await rpc("sigat_verifikasi", { p_id: id, p_status: "ditolak", p_note: "" }, anon);
  assert.ok(anonymousCall.status >= 400, `anon tidak boleh memverifikasi, dapat ${anonymousCall.status}`);
});

/* ---------------------------------------------------------- reset sandi */
test("reset sandi: permintaan seragam, email rusak ditolak, token palsu ditolak", async () => {
  // Aplikasi memakai window.location.origin + RESET_PATH; dev server = ORIGIN.
  const redirectTo = `${ORIGIN}/atur-ulang-sandi`;
  const known = await authRequest("/request-password-reset", {
    body: { email: EMAIL, redirectTo },
  });
  assert.ok([200, 429].includes(known.status), `permintaan reset gagal: ${known.status} ${known.text?.slice(0, 120)}`);

  const unknown = await authRequest("/request-password-reset", {
    body: { email: `tidak-ada-${stamp()}@example.com`, redirectTo },
  });
  assert.equal(
    unknown.status,
    known.status,
    "balasan untuk email tidak terdaftar harus sama (anti-enumerasi)"
  );

  const malformed = await authRequest("/request-password-reset", {
    body: { email: "bukan-email", redirectTo },
  });
  assert.ok([400, 422, 429].includes(malformed.status), `email rusak harus ditolak, dapat ${malformed.status}`);

  const bogus = await authRequest("/reset-password", {
    body: { newPassword: "SandiBaru12345!", token: `palsu-${stamp()}` },
  });
  assert.ok(bogus.status >= 400 && bogus.status < 500, `token palsu harus ditolak, dapat ${bogus.status}`);

  // Tautan email harus menuju halaman atur ulang sandi aplikasi ini.
  const source = await readFile(new URL("../src/lib/auth.js", import.meta.url), "utf8");
  assert.match(source, /RESET_PATH = "\/atur-ulang-sandi"/);
  assert.match(
    source,
    /redirectTo: `\$\{window\.location\.origin\}\$\{RESET_PATH\}`/,
    "tautan reset harus menuju origin aplikasi sendiri, bukan domain lain"
  );
});
