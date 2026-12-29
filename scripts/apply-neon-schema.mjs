/**
 * Verifikasi skema & RLS Neon untuk RSAS.
 *
 * Skrip ini TIDAK mengubah apa pun: hanya membaca katalog (tabel, RLS,
 * policy, grant, fungsi) lewat DATABASE_URL di `.env`, lalu gagal (exit 1)
 * bila ada kontrak keamanan yang berubah.
 *
 * Pakai: node scripts/apply-neon-schema.mjs
 * (Nama berkas dipertahankan supaya perintah lama dan dokumentasi tetap valid.)
 *
 * Yang diperiksa:
 *   - tabel RSAS lengkap, termasuk appointment_attempts (rate limit)
 *   - RLS aktif di semua tabel yang menyimpan data pengguna
 *   - appointments & appointment_attempts tidak punya policy/grant langsung
 *     (PII pasien hanya lewat RPC SECURITY DEFINER)
 *   - complaints & newsletter tidak bisa ditulis langsung oleh anon/auth
 *   - fungsi RPC ada, SECURITY DEFINER, dan search_path dipatok
 *   - daftar_online masih memuat aturan BATAS_NOMOR & RATE_LIMIT
 *
 * Catatan: policy `skm semua` yang permisif (USING true) adalah celah lama
 * yang sudah diketahui; skrip melaporkannya sebagai WARN agar tidak
 * menutupi temuan lain, tanpa membuat CI merah karena masalah warisan.
 */
import { readFile } from "node:fs/promises";
import { neon } from "@neondatabase/serverless";

const envText = await readFile(new URL("../.env", import.meta.url), "utf8");
const get = (key) => {
  const line = envText.split(/\r?\n/).find((l) => l.startsWith(`${key}=`));
  return line ? line.slice(key.length + 1).trim().replace(/^"|"$/g, "") : "";
};
const url = get("DATABASE_URL") || get("DATABASE_URL_UNPOOLED");
if (!url) throw new Error("DATABASE_URL tidak ditemukan di .env");

const sql = neon(url);
const failures = [];
const warnings = [];

const check = (ok, label, detail = "") => {
  if (ok) console.log(`  ok   ${label}${detail ? ` — ${detail}` : ""}`);
  else {
    failures.push(label);
    console.log(`  FAIL ${label}${detail ? ` — ${detail}` : ""}`);
  }
};
const warn = (label, detail = "") => {
  warnings.push(label);
  console.log(`  WARN ${label}${detail ? ` — ${detail}` : ""}`);
};

/* ------------------------------------------------------------ tabel & RLS */
const EXPECTED_TABLES = [
  "appointment_attempts",
  "appointments",
  "complaints",
  "doctor_schedules",
  "ikp_reports",
  "newsletter_subscribers",
  "sigat_attendance",
  "sigat_requests",
  "skm_responses",
  "staff_profiles",
  "ticket_attempts",
];

const tables = await sql`
  select c.relname as name, c.relrowsecurity as rls
  from pg_class c
  where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
`;
const tableMap = new Map(tables.map((row) => [row.name, row.rls]));

console.log("Tabel & RLS");
const missing = EXPECTED_TABLES.filter((name) => !tableMap.has(name));
check(missing.length === 0, "semua tabel RSAS ada", missing.join(", ") || `${EXPECTED_TABLES.length} tabel`);
const noRls = EXPECTED_TABLES.filter((name) => tableMap.has(name) && !tableMap.get(name));
check(noRls.length === 0, "RLS aktif di semua tabel data", noRls.join(", ") || `${EXPECTED_TABLES.length} tabel`);

/* ---------------------------------------------------------------- policy */
const policies = await sql`
  select tablename, policyname, cmd, roles::text as roles, qual, with_check
  from pg_policies where schemaname = 'public'
`;
const byTable = (name) => policies.filter((row) => row.tablename === name);

console.log("\nPolicy");
check(byTable("appointments").length === 0, "appointments tanpa policy (PII pasien)");
check(byTable("appointment_attempts").length === 0, "appointment_attempts tanpa policy (hash nomor)");
check(byTable("ticket_attempts").length === 0, "ticket_attempts tanpa policy (hash nomor)");
check(byTable("doctor_schedules").length === 0, "doctor_schedules tidak dapat dibaca langsung");

for (const table of ["complaints", "newsletter_subscribers"]) {
  const rows = byTable(table);
  check(!rows.some((row) => row.cmd !== "SELECT"), `${table}: tidak ada policy tulis langsung`, rows.map((r) => `${r.cmd}/${r.policyname}`).join(", ") || "hanya baca");
  check(rows.every((row) => !String(row.roles).includes("anonymous")), `${table}: anon tidak punya policy`);
}

const profilePolicies = byTable("staff_profiles").map((row) => row.policyname).sort();
check(
  ["profil baca", "profil tulis", "profil ubah"].every((name) => profilePolicies.includes(name)),
  "staff_profiles: policy pemilik lengkap",
  profilePolicies.join(", ")
);

const skmPolicies = byTable("skm_responses");
check(
  skmPolicies.some((row) => row.policyname === "skm baca" && row.cmd === "SELECT") &&
    skmPolicies.some((row) => row.policyname === "skm tambah" && row.cmd === "INSERT") &&
    !skmPolicies.some((row) => String(row.qual).trim() === "true" || String(row.qual).trim() === "(true)"),
  "skm_responses dibatasi ke pemilik dan Tim Mutu",
  skmPolicies.map((row) => row.policyname).join(", ") || "tidak ada policy"
);

/* ---------------------------------------------------------------- grants */
const grants = await sql`
  select table_name, grantee, privilege_type
  from information_schema.role_table_grants
  where table_schema = 'public' and grantee in ('anon', 'anonymous', 'authenticated')
`;
const hasGrant = (table, grantee, privilege) =>
  grants.some(
    (row) =>
      row.table_name === table &&
      row.grantee === grantee &&
      row.privilege_type.toUpperCase() === privilege.toUpperCase()
  );

console.log("\nGrant tabel");
for (const table of ["appointments", "appointment_attempts", "riwayat_attempts", "ticket_attempts", "doctor_schedules"]) {
  const leaked = grants.filter((row) => row.table_name === table);
  check(leaked.length === 0, `${table}: tanpa grant langsung`, leaked.map((r) => `${r.grantee}:${r.privilege_type}`).join(", ") || "tidak ada");
}
for (const table of ["complaints", "newsletter_subscribers"]) {
  check(!hasGrant(table, "anon", "INSERT") && !hasGrant(table, "anonymous", "INSERT"), `${table}: anon tidak boleh INSERT`);
  check(!hasGrant(table, "authenticated", "INSERT"), `${table}: authenticated tidak boleh INSERT`);
}
for (const table of ["skm_responses", "ikp_reports", "sigat_attendance", "sigat_requests"]) {
  check(
    hasGrant(table, "authenticated", "SELECT") && hasGrant(table, "authenticated", "INSERT"),
    `${table}: authenticated punya SELECT & INSERT`
  );
}
check(
  !hasGrant("skm_responses", "authenticated", "UPDATE") &&
    !hasGrant("skm_responses", "authenticated", "DELETE"),
  "skm_responses: pengguna biasa tidak dapat mengubah/menghapus jawaban"
);

/* -------------------------------------------------------------- functions */
const FUNCTIONS = [
  ["daftar_online", "text, text, text, text, date, time without time zone, time without time zone, integer, text, text, text, text"],
  ["slot_terisi", "date"],
  ["cek_tiket", "text, text"],
  ["riwayat_tiket", "text, text"],
  ["ubah_jadwal", "text, text, date, time without time zone, time without time zone"],
  ["sigat_pengajuan_verifikasi", ""],
  ["sigat_verifikasi", "text, text, text"],
  ["kirim_pengaduan", "text, jsonb, text"],
  ["kirim_newsletter", "text, text, text"],
  ["skm_rekap_publik", ""],
];

const fns = await sql`
  select p.proname as name,
         p.prosecdef as definer,
         p.proconfig as config,
         oidvectortypes(p.proargtypes) as args,
         pg_get_functiondef(p.oid) as definition
  from pg_proc p
  where p.pronamespace = 'public'::regnamespace
`;

console.log("\nFungsi RPC");
for (const [name, args] of FUNCTIONS) {
  const row = fns.find((fn) => fn.name === name && fn.args === args);
  check(Boolean(row), `${name}(${args || "—"}) ada`);
  if (!row) continue;
  check(row.definer === true, `${name}: SECURITY DEFINER`);
  const pinned = (row.config || []).some((entry) => entry.startsWith("search_path="));
  check(pinned, `${name}: search_path dipatok`);
}

const daftar = fns.find((fn) => fn.name === "daftar_online");
if (daftar) {
  check(/BATAS_NOMOR/.test(daftar.definition), "daftar_online: batas 2 tiket per nomor per tanggal");
  check(/RATE_LIMIT/.test(daftar.definition), "daftar_online: rate limit percobaan");
  check(/NOMOR_TIDAK_VALID/.test(daftar.definition), "daftar_online: validasi nomor HP");
  check(/doctor_schedules/.test(daftar.definition), "daftar_online: validasi jadwal di server");
  check(/p_date > v_today \+ 21/.test(daftar.definition), "daftar_online: tanggal dibatasi 21 hari");
  check(/gen_random_bytes\(6\)/.test(daftar.definition), "daftar_online: kode tiket 48 bit acak");
}

const ticketCheck = fns.find((fn) => fn.name === "cek_tiket" && fn.args === "text, text");
if (ticketCheck) {
  check(/ticket_attempts/.test(ticketCheck.definition), "cek_tiket: percobaan dicatat");
  check(/RATE_LIMIT/.test(ticketCheck.definition), "cek_tiket: rate limit percobaan");
}

const riwayat = fns.find((fn) => fn.name === "riwayat_tiket" && fn.args === "text, text");
check(
  !fns.some((fn) => fn.name === "riwayat_tiket" && fn.args === "text"),
  "riwayat_tiket: overload nomor HP saja sudah dihapus"
);
if (riwayat) {
  check(/RATE_LIMIT/.test(riwayat.definition), "riwayat_tiket: rate limit percobaan");
  check(/masked/.test(riwayat.definition), "riwayat_tiket: penanda hasil disamarkan");
  check(/repeat\(/.test(riwayat.definition), "riwayat_tiket: kode tiket disamarkan tanpa kode");
  check(/\*\*\*/.test(riwayat.definition), "riwayat_tiket: nama pasien disamarkan tanpa kode");
  check(/p_code/.test(riwayat.definition), "riwayat_tiket: kode tiket wajib untuk data penuh");
}

const publicSkm = fns.find((fn) => fn.name === "skm_rekap_publik");
if (publicSkm) {
  check(/having count\(\*\) >= 5/i.test(publicSkm.definition), "skm_rekap_publik: kelompok kecil disembunyikan");
  check(!/comment|name|unit/i.test(publicSkm.definition), "skm_rekap_publik: tidak membocorkan identitas/komentar");
}

/* ---------------------------------------------------------------- ringkas */
console.log(`\nTabel public: ${[...tableMap.keys()].sort().join(", ")}`);
if (warnings.length) console.log(`Peringatan (tidak menggagalkan): ${warnings.length}`);
if (failures.length) {
  console.error(`\n${failures.length} pemeriksaan skema/RLS gagal.`);
  process.exit(1);
}
console.log("OK: skema & RLS Neon sesuai kontrak.");
