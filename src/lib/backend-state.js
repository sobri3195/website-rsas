/**
 * Terjemahan status Neon menjadi label UI.
 *
 * Dipakai bar akun (SessionBar) dan peringatan modul (DatabaseNotice) supaya
 * keduanya tidak punya daftar kondisi sendiri-sendiri.
 */

export function describeBackend(status) {
  if (!status.configured) {
    return {
      state: "local",
      label: "Database: belum dikonfigurasi",
      detail: "Database Neon belum dikonfigurasi — modul tidak menyimpan data di mana pun",
    };
  }
  if (status.mode === "memeriksa") {
    // Halaman yang belum butuh data (mis. /tiket sebelum pengguna mencari)
    // tidak akan pernah mengubah status ini. Label "memeriksa…" yang tidak
    // berkesudahan terbaca seperti kerusakan, jadi sebut apa adanya.
    return {
      state: "checking",
      label: "Database: siap",
      detail: "Belum ada permintaan data pada sesi ini",
    };
  }
  if (status.mode === "offline") {
    // configured=true di sini (cabang !configured sudah ditangani), jadi
    // "offline" berarti permintaan terakhir GAGAL (transient/server), bukan
    // belum dikonfigurasi. Label lama "belum dikonfigurasi" menyesatkan
    // setelah satu kegagalan sesaat. Status ini hanya tampilan: tidak ada
    // gerbang yang menghalangi percobaan ulang — rpc() selalu fetch ulang.
    return {
      state: "denied",
      label: "Database: tidak dapat diakses",
      detail: `Permintaan terakhir gagal${status.error ? `: ${status.error}` : ""} — coba lagi; tidak ada data yang tersimpan lokal`,
    };
  }
  if (status.mode === "neon") {
    return {
      state: "online",
      label: "Database: tersambung",
      detail: "Permintaan data terakhir diterima database",
    };
  }
  return {
    state: "denied",
    label: "Database: ditolak",
    detail: `Server menolak akses data${status.error ? `: ${status.error}` : ""}`,
  };
}
