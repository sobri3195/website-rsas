/**
 * Permintaan tautan atur ulang kata sandi.
 *
 * Pesan sukses selalu sama, baik email terdaftar maupun tidak, supaya halaman
 * ini tidak bisa dipakai menebak alamat pegawai rumah sakit.
 */

import { useState } from "react";
import { requestPasswordReset } from "../lib/auth";
import { neonAuthConfigured } from "../lib/neon-config";

export default function LupaSandiPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!email.trim()) {
      setError("Masukkan email dinas Anda.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await requestPasswordReset(email);
      setSent(true);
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
          <h1>Lupa kata sandi</h1>
          <p className="lead">
            Masukkan email dinas Anda. Kami akan mengirim tautan untuk membuat kata sandi baru.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          {!neonAuthConfigured ? (
            <div className="card login-card">
              <h2>Autentikasi belum dikonfigurasi</h2>
              <p>
                Server login (Neon Auth) belum tersedia untuk situs ini, sehingga tautan atur ulang tidak dapat
                dikirim. Hubungi admin IT rumah sakit.
              </p>
              <p className="login-actions">
                <a className="btn btn-gold" href="/masuk">
                  Kembali ke halaman masuk
                </a>
              </p>
            </div>
          ) : sent ? (
            <div className="card login-card">
              <h2>Periksa email Anda</h2>
              <p>
                Jika alamat email itu terdaftar, kami sudah mengirim tautan atur ulang kata sandi. Tautan hanya
                berlaku untuk waktu terbatas dan sekali pakai.
              </p>
              <p className="muted small">
                Tidak menemukan emailnya? Periksa folder spam, atau minta tautan baru setelah satu menit. Demi
                keamanan, halaman ini tidak memberi tahu apakah suatu alamat terdaftar.
              </p>
              <p className="login-actions">
                <a className="btn btn-gold" href="/masuk">
                  Kembali ke halaman masuk
                </a>
              </p>
            </div>
          ) : (
            <form className="form-card login-card" onSubmit={handleSubmit} noValidate>
              <fieldset>
                <legend>Atur ulang kata sandi</legend>
                <div className="field">
                  <label htmlFor="reset-email">Email dinas</label>
                  <input
                    id="reset-email"
                    type="email"
                    value={email}
                    autoComplete="username"
                    autoFocus
                    maxLength={120}
                    placeholder="nama@rsau.go.id"
                    onChange={(event) => {
                      setEmail(event.target.value);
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
                  {busy ? "Mengirim…" : "Kirim tautan atur ulang"}
                </button>
              </div>

              <p className="muted small login-note">
                Tautan dikirim ke email yang terdaftar di akun pegawai. Jika akun Anda belum aktif atau emailnya
                berubah, hubungi admin IT rumah sakit.
              </p>
              <p className="small login-links">
                <a href="/masuk">Kembali ke halaman masuk</a>
              </p>
            </form>
          )}
        </div>
      </section>
    </>
  );
}
