/**
 * Peringatan status database untuk modul internal (IKP, Kepuasan, SIGAT,
 * Mutu, Manajerial).
 *
 * Muncul saat Neon belum dikonfigurasi atau saat server menolak baca/tulis
 * (mis. skema neon/schema-awal.sql belum dijalankan). Tujuannya agar
 * pegawai tidak mengira isian sudah tersimpan di database rumah sakit.
 *
 * Halaman auth (/masuk, /lupa-sandi, /atur-ulang-sandi) SENGAJA tidak memakai
 * ini: mereka memakai Neon Auth (guard sendiri `neonAuthConfigured`) dan pesan
 * "data tidak tersimpan" tidak cocok untuk kegagalan login/atur-ulang sandi.
 */

import { describeBackend } from "../lib/backend-state";

export default function DatabaseNotice({ status, loading = false }) {
  const view = describeBackend(status);

  if (loading) {
    return <p className="muted small module-connection-note">Memeriksa koneksi database…</p>;
  }

  // Belum ada permintaan: tidak ada yang sedang diperiksa, jadi jangan
  // menampilkan pesan "memeriksa…" yang menggantung (mis. /tiket sebelum cari).
  if (view.state === "checking") return null;

  if (view.state === "online") return null;

  if (view.state === "local") {
    return (
      <div className="module-result module-warn" role="status">
        <p>
          <strong>Database belum dikonfigurasi.</strong> Modul ini membutuhkan Neon. Isian tidak disimpan di mana
          pun sampai database terhubung — daftar di bawah kosong dan formulir siap dipakai ulang.
        </p>
      </div>
    );
  }

  return (
    <div className="module-result module-error" role="alert">
      <p>
        <strong>Database menolak akses.</strong> Data tidak dibaca atau disimpan ke Neon; isian Anda tidak
        tersimpan di mana pun dan tidak terlihat oleh unit lain.
      </p>
      {status.error && <p className="muted small">Pesan server: {status.error}</p>}
      <p className="muted small">
        Penyebab umum: skema Neon <code>neon/schema-awal.sql</code> belum dijalankan atau akun
        belum diberi peran. Hubungi admin IT sebelum mengandalkan data ini.
      </p>
    </div>
  );
}
