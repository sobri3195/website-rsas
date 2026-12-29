import { useState } from "react";
import { signIn, signOut } from "../lib/auth";
import { clearCache } from "../lib/modules-store";
import { neonAuthConfigured } from "../lib/neon-config";
import { useSession } from "../lib/use-session";

/** Target setelah masuk: hanya path internal, bukan alamat luar. */
function safeNext(value) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "";
  return value;
}

export default function MasukPage({ next = "" }) {
  const session = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const target = safeNext(next) || safeNext(new URLSearchParams(window.location.search).get("next"));

  const handleSubmit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await signIn(email, password);
      window.location.assign(target || "/mutu");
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
          <h1>Masuk ke modul internal</h1>
          <p className="lead">
            Laporan insiden (IKP), survei kepuasan, dan presensi SIGAT hanya dapat dibuka dengan akun pegawai
            rumah sakit.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          {session ? (
            <div className="card login-card">
              <h2>Sudah masuk</h2>
              <p>
                Anda masuk sebagai <strong>{session.user.name}</strong>
                {session.user.email ? ` (${session.user.email})` : ""}.
              </p>
              <p className="muted small">
                Keluar menghapus riwayat modul yang tampil di perangkat ini agar tidak dilihat orang lain. Data yang
                sudah tersimpan tetap di Neon dan muncul lagi saat Anda masuk.
              </p>
              <p className="login-actions">
                <a className="btn btn-gold" href={target || "/mutu"}>
                  Lanjut ke modul
                </a>
                <button
                  type="button"
                  className="btn btn-outline-dark"
                  onClick={async () => {
                    clearCache();
                    await signOut();
                  }}
                >
                  Keluar
                </button>
              </p>
            </div>
          ) : !neonAuthConfigured ? (
            <div className="card login-card">
              <h2>Autentikasi belum dikonfigurasi</h2>
              <p>
                Server login (Neon Auth) belum tersedia untuk situs ini, sehingga Anda belum dapat masuk.
                Hubungi admin IT rumah sakit.
              </p>
            </div>
          ) : (
            <form className="form-card login-card" onSubmit={handleSubmit} noValidate>
              <fieldset>
                <legend>Akun pegawai</legend>
                <div className="field">
                  <label htmlFor="login-email">Email dinas</label>
                  <input
                    id="login-email"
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
                <div className="field">
                  <label htmlFor="login-password">Kata sandi</label>
                  <input
                    id="login-password"
                    type="password"
                    value={password}
                    autoComplete="current-password"
                    maxLength={120}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setError("");
                    }}
                  />
                </div>
              </fieldset>

              <p className="small login-links">
                <a href="/lupa-sandi">Lupa kata sandi?</a>
              </p>

              {error && (
                <p className="field-error" role="alert">
                  {error}
                </p>
              )}

              <div className="form-actions">
                <button type="submit" className="btn btn-gold" disabled={busy}>
                  {busy ? "Memeriksa…" : "Masuk"}
                </button>
              </div>

              <p className="muted small login-note">
                Akun dibuat admin lewat Neon → Auth. Jika akun belum aktif atau emailnya berubah,
                hubungi admin IT rumah sakit. Sesi tersimpan di perangkat ini sampai Anda keluar.
              </p>
            </form>
          )}
        </div>
      </section>
    </>
  );
}
