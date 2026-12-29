import { useState } from "react";
import DatabaseNotice from "../components/DatabaseNotice";
import { findTicket, formatDate } from "../lib/appointments";
import { useBackendStatus } from "../lib/use-backend";
import { recallTicketPhone } from "../lib/appointment-phone";

const STATUS_LABEL = {
  menunggu: "Menunggu dipanggil",
  dilayani: "Sedang dilayani",
  selesai: "Selesai",
  batal: "Dibatalkan",
};

export default function TiketPage() {
  // Status reaktif (useSyncExternalStore atas subscribeStatus Neon).
  const backend = useBackendStatus();
  const [code, setCode] = useState(() => new URLSearchParams(window.location.search).get("kode") || "");
  // Diisi otomatis dari pendaftaran di tab ini (sessionStorage), bukan URL.
  const [phone, setPhone] = useState(() => recallTicketPhone());
  const [ticket, setTicket] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setTicket(null);
    if (!code.trim()) {
      setError("Kode tiket wajib diisi.");
      return;
    }
    if (phone.replace(/\D/g, "").length < 9) {
      setError("Masukkan nomor HP yang dipakai saat mendaftar.");
      return;
    }
    setBusy(true);
    try {
      setTicket(await findTicket(code, phone));
    } catch (failure) {
      setError(
        failure.message === "TIDAK_DITEMUKAN"
          ? "Tiket tidak ditemukan. Periksa kode tiket dan nomor HP pendaftar."
          : `Tiket belum bisa dibuka: ${failure.message}`
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <p className="kicker">CEK TIKET</p>
          <h1>Cek tiket &amp; antrean</h1>
          <p className="lead">
            Masukkan kode tiket yang Anda terima saat pendaftaran beserta nomor HP yang dipakai.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container narrow">
          <DatabaseNotice status={backend} />
          <form className="form-card" onSubmit={handleSubmit} noValidate>
            <div className="field-row">
              <div className="field">
                <label htmlFor="tiket-code">Kode tiket</label>
                <input
                  id="tiket-code"
                  type="text"
                  value={code}
                  maxLength={24}
                  placeholder="RSAU-261118-012345ABCDEF"
                  autoComplete="off"
                  onChange={(event) => {
                    setCode(event.target.value.toUpperCase());
                    setError("");
                  }}
                />
              </div>
              <div className="field">
                <label htmlFor="tiket-phone">Nomor HP pendaftar</label>
                <input
                  id="tiket-phone"
                  type="tel"
                  value={phone}
                  maxLength={20}
                  placeholder="08xxxxxxxxxx"
                  autoComplete="tel"
                  onChange={(event) => {
                    setPhone(event.target.value);
                    setError("");
                  }}
                />
              </div>
            </div>

            {error && (
              <p className="field-error" role="alert">
                {error}
              </p>
            )}

            <div className="form-actions">
              <button type="submit" className="btn btn-gold" disabled={busy}>
                {busy ? "Mencari…" : "Cari tiket"}
              </button>
              <a className="btn btn-outline-dark" href="/daftar">
                Daftar baru
              </a>
            </div>
          </form>

          {ticket && (
            <div className="ticket" role="status">
              <div className="ticket-head">
                <div>
                  <p className="kicker">TIKET ANTREAN</p>
                  <p className="ticket-code">{ticket.code}</p>
                </div>
                <div>
                  <p className="muted small">Nomor antrean</p>
                  <p className="ticket-queue">{ticket.queue}</p>
                </div>
              </div>
              <p className="badge badge-info">
                {STATUS_LABEL[ticket.status] || ticket.status}
              </p>
              <dl className="ticket-meta">
                <div>
                  <dt>Dokter</dt>
                  <dd>{ticket.doctorName}</dd>
                </div>
                <div>
                  <dt>Poli</dt>
                  <dd>{ticket.poli}</dd>
                </div>
                <div>
                  <dt>Tanggal</dt>
                  <dd>{formatDate(ticket.date, { short: true })}</dd>
                </div>
                <div>
                  <dt>Jam</dt>
                  <dd>
                    {ticket.start}–{ticket.end}
                  </dd>
                </div>
                <div>
                  <dt>Ruang</dt>
                  <dd>{ticket.room || ticket.poli}</dd>
                </div>
                <div>
                  <dt>Pasien</dt>
                  <dd>{ticket.name}</dd>
                </div>
              </dl>
              <p className="muted small">
                Data tiket dibaca dari database rumah sakit. Datang 15 menit sebelum jam praktik dengan KTP dan kartu
                penjamin.
              </p>
            </div>
          )}

          <p className="muted small">
            Tiket hanya bisa dibuka dengan nomor HP yang dipakai saat mendaftar. Butuh bantuan? Hubungi{" "}
            <a href="/kontak">loket pendaftaran</a>.
          </p>
        </div>
      </section>
    </>
  );
}
