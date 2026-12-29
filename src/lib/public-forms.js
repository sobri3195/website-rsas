/**
 * Pengirim formulir publik warisan situs PHP ke Neon Data API.
 *
 * Halaman HTML pra-render (dari situs PHP) memuat formulir POST:
 *   - /pengaduan          → tabel complaints
 *   - /newsletter         → tabel newsletter_subscribers (subscription aktif)
 *   - /newsletter/berhenti → tabel yang sama (subscription berhenti)
 *
 * App.jsx mencegat submit formulir raw HTML dan memanggil modul ini, bukan
 * lagi memblokir semuanya dengan toast "butuh backend PHP". Insert berjalan
 * sebagai JWT anonim (lihat anonymousToken di neon.js) — policy INSERT
 * dibuka untuk anonymous, sedangkan baca dibatasi Tim KP.
 *
 * Newsletter bersifat append-only: setiap pengiriman = satu baris; baris
 * terbaru per email yang berlaku (aktif/berhenti).
 */

import { rpc } from "./neon";
import { localDate } from "./local-date";

const clean = (value) => String(value ?? "").trim();
const isEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const today = () => localDate();

/** RPC mengembalikan id (skalar) atau [id]; sukses hanya bila id cocok. */
const rpcSaved = (result, id) => (Array.isArray(result) ? result[0] : result) === id;

async function kirim(namaRpc, params, id) {
  let result;
  try {
    result = await rpc(namaRpc, params);
  } catch {
    throw new Error("Belum tersimpan. Periksa koneksi lalu coba lagi.");
  }
  if (!rpcSaved(result, id)) throw new Error("Belum tersimpan. Periksa koneksi lalu coba lagi.");
}

/**
 * Kirim satu formulir publik. Mengembalikan { ok, message } atau melempar
 * Error berpesan ramah pengguna bila validasi/server gagal.
 */
export async function submitPublicForm(action, fields = {}) {
  const data = Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, clean(value)]));

  if (action === "/pengaduan") {
    // Honeypot: bot mengisi kolom tersembunyi "website". Pura-pura sukses
    // tanpa menyimpan apa pun.
    if (data.website) return { ok: true, message: KIND_MESSAGES.pengaduan };
    if (!data.name) throw new Error("Nama wajib diisi.");
    if (!isEmail(data.email)) throw new Error("Alamat email belum benar.");
    if (!data.subject) throw new Error("Judul pengaduan wajib diisi.");
    if (data.message.length < 10) throw new Error("Tuliskan isi pengaduan minimal 10 karakter.");
    const entry = {
      id: `pengaduan-${Date.now()}`,
      date: today(),
      name: data.name,
      category: data.category || "pengaduan",
      email: data.email,
      phone: data.phone || "",
      subject: data.subject,
      message: data.message,
    };
    await kirim("kirim_pengaduan", { p_id: entry.id, p_data: entry, p_category: entry.category }, entry.id);
    return { ok: true, message: KIND_MESSAGES.pengaduan };
  }

  if (action === "/newsletter" || action === "/newsletter/berhenti") {
    if (!isEmail(data.email)) throw new Error("Alamat email belum benar.");
    const subscription = action === "/newsletter" ? "aktif" : "berhenti";
    const entry = { id: `nl-${Date.now()}`, date: today(), email: data.email, subscription };
    await kirim("kirim_newsletter", { p_id: entry.id, p_email: entry.email, p_subscription: subscription }, entry.id);
    return { ok: true, message: subscription === "aktif" ? KIND_MESSAGES.newsletter : KIND_MESSAGES.berhenti };
  }

  throw new Error(
    "Formulir ini membutuhkan backend (pendaftaran, tiket, reschedule). Gunakan halaman Pendaftaran / Cek Tiket untuk mengaksesnya."
  );
}

const KIND_MESSAGES = {
  pengaduan: "Terima kasih. Pengaduan Anda telah kami terima dan akan ditindaklanjuti Tim KP.",
  newsletter: "Terima kasih. Anda telah berlangganan newsletter RSAU.",
  berhenti: "Anda telah berhenti berlangganan newsletter. Terima kasih telah mengikuti kami.",
};
