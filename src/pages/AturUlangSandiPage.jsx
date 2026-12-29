/**
 * Halaman atur ulang kata sandi dari tautan email Neon.
 *
 * Tautan email Neon membawa token sekali pakai di query (?token=...). Token
 * langsung dibuang dari address bar setelah dibaca, lalu dipakai sekali untuk
 * menyimpan kata sandi baru lewat POST /reset-password di Neon Auth.
 */

import { useEffect, useMemo, useState } from "react";
import { recoveryFromUrl, updatePassword } from "../lib/auth";
import { clearCache } from "../lib/modules-store";
import { neonAuthConfigured } from "../lib/neon-config";

export default function AturUlangSandiPage() {
  const recovery = useMemo(() => recoveryFromUrl(), []);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [loggedIn, setLoggedIn] = useState(false);

  /* Token tidak boleh tertinggal di riwayat peramban atau ikut tersalin. */
  useEffect(() => {
    if (window.location.hash) window.history.replaceState(null, "", window.location.pathname);
  }, []);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (password.length < 8) {
      setError("Kata sandi minimal 8 karakter.");
      return;
    }
    if (password !== confirm) {
      setError("Ulangi kata sandi dengan isian yang sama.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      // Reset tidak selalu membuat sesi baru: hanya klaim "sudah masuk" bila
      // updatePassword benar-benar mengembalikan sesi.
      const next = await updatePassword(password, recovery);
      clearCache();
      setLoggedIn(Boolean(next?.user));
      setDone(true);
    } catch (failure) {
      setError(failure.message);
      setBusy(false);
    }
  };

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <p className="kicker">AKSES PEGAWAI</p>
          <h1>Atur ulang kata sandi</h1>
          <p className="lead">Buat kata sandi baru untuk akun pegawai Anda, lalu masuk ke modul internal.</p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          {!neonAuthConfigured ? (
            <div className="card login-card">
              <h2>Autentikasi belum dikonfigurasi</h2>
              <p>
                Server login (Neon Auth) belum tersedia untuk situs ini, sehingga kata sandi tidak dapat
                diperbarui. Hubungi admin IT rumah sakit.
              </p>
              <p className="login-actions">
                <a className="btn btn-gold" href="/masuk">
                  Kembali ke halaman masuk
                </a>
              </p>
            </div>
          ) : !recovery.token ? (
            <div className="card login-card">
              <h2>Tautan tidak berlaku</h2>
              <p>
                {recovery.expired
                  ? "Tautan atur ulang ini sudah kedaluwarsa atau sudah dipakai."
                  : "Halaman ini harus dibuka dari tautan yang dikirim ke email dinas Anda."}
              </p>
              <p className="login-actions">
                <a className="btn btn-gold" href="/lupa-sandi">
                  Minta tautan baru
                </a>
                <a className="btn btn-outline-dark" href="/masuk">
                  Kembali ke halaman masuk
                </a>
              </p>
            </div>
          ) : done ? (
            <div className="card login-card">
              <h2>Kata sandi diperbarui</h2>
              <p>
                {loggedIn
                  ? "Kata sandi baru sudah aktif dan Anda sudah masuk di perangkat ini. Gunakan kata sandi tersebut pada perangkat lain."
                  : "Kata sandi baru sudah aktif. Silakan masuk dengan kata sandi tersebut."}
              </p>
              <p className="login-actions">
                <a className="btn btn-gold" href={loggedIn ? "/mutu" : "/masuk"}>
                  {loggedIn ? "Lanjut ke modul" : "Masuk dengan kata sandi baru"}
                </a>
              </p>
            </div>
          ) : (
            <form className="form-card login-card" onSubmit={handleSubmit} noValidate>
              <fieldset>
                <legend>Kata sandi baru</legend>
                <div className="field">
                  <label htmlFor="new-password">Kata sandi baru</label>
                  <input
                    id="new-password"
                    type="password"
                    value={password}
                    autoComplete="new-password"
                    autoFocus
                    maxLength={120}
                    minLength={8}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setError("");
                    }}
                  />
                </div>
                <div className="field">
                  <label htmlFor="confirm-password">Ulangi kata sandi baru</label>
                  <input
                    id="confirm-password"
                    type="password"
                    value={confirm}
                    autoComplete="new-password"
                    maxLength={120}
                    onChange={(event) => {
                      setConfirm(event.target.value);
                      setError("");
                    }}
                  />
                </div>
              </fieldset>

              {error && (
                <p className="field-error" role="alert">
                  {error}
                </p>
              )}

              <div className="form-actions">
                <button type="submit" className="btn btn-gold" disabled={busy}>
                  {busy ? "Menyimpan…" : "Simpan kata sandi"}
                </button>
              </div>

              <p className="muted small login-note">
                Gunakan minimal 8 karakter dan jangan pakai ulang kata sandi dari layanan lain. Setelah tersimpan,
                sesi di perangkat ini langsung aktif.
              </p>
            </form>
          )}
        </div>
      </section>
    </>
  );
}
