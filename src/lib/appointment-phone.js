/**
 * Nomor HP pendaftar untuk sesi tab ini (bukan URL).
 *
 * Setelah pasien berhasil mendaftar di /daftar, nomor HP disimpan di
 * sessionStorage agar /tiket bisa mengisinya otomatis tanpa menaruh nomor
 * (PII) di query string — URL ikut tersimpan di riwayat peramban, log server,
 * dan header Referer. sessionStorage berlaku per tab dan hilang saat tab
 * ditutup; nomor tidak pernah dikirim ke mana pun kecuali saat pengguna
 * menekan "Cari tiket".
 */

const KEY = "rsau_ticket_phone";

const digits = (value) => String(value || "").replace(/\D/g, "");

export function rememberTicketPhone(phone) {
  const clean = digits(phone);
  if (clean.length < 9) return;
  try {
    sessionStorage.setItem(KEY, clean);
  } catch {
    /* mode privat / storage penuh: pengguna cukup mengetik ulang */
  }
}

export function recallTicketPhone() {
  try {
    return digits(sessionStorage.getItem(KEY) || "");
  } catch {
    return "";
  }
}
