import { useState } from "react";
import DatabaseNotice from "../components/DatabaseNotice";
import { findTicketsByPhone, formatDate } from "../lib/appointments";
import { useBackendStatus } from "../lib/use-backend";

const STATUS_LABEL = {
  menunggu: "Menunggu dipanggil",
  dilayani: "Sedang dilayani",
  selesai: "Selesai",
  batal: "Dibatalkan",
};

export default function RiwayatPage() {
  const backend = useBackendStatus();
  const [phone, setPhone] = useState(() => new URLSearchParams(window.location.search).get("phone") || "");
  const [code, setCode] = useState("");
  const [tickets, setTickets] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");
    setTickets(null);
    if (phone.replace(/\D/g, "").length < 9) {
      setError("Masukkan nomor HP yang dipakai saat mendaftar.");
      return;
    }
    setBusy(true);
    try {
      setTickets(await findTicketsByPhone(phone, code));
    } catch (failure) {
      const message = failure.message || "";
      setError(
        /RATE_LIMIT/.test(message)
          ? "Terlalu banyak percobaan untuk nomor ini. Tunggu sekitar 10 menit lalu coba lagi."
          : /NOMOR_TIDAK_VALID/.test(message)
            ? "Masukkan nomor HP yang dipakai saat mendaftar."
            : `Riwayat belum bisa dibuka: ${message}`,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <p className="kicker">RIWAYAT KUNJUNGAN</p>
          <h1>Riwayat kunjungan</h1>
          <p className="lead">
            Masukkan nomor HP yang digunakan saat mendaftar. Demi privasi, kode tiket dan nama pasien disamarkan;
            isi juga kode tiket bila Anda ingin melihat detail lengkapnya.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container narrow">
          <DatabaseNotice status={backend} />
          <form className="form-card" onSubmit={handleSubmit} noValidate>
            <div className="field">
              <label htmlFor="riwayat-phone">Nomor HP pendaftar</label>
              <input
                id="riwayat-phone"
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

            <div className="field">
              <label htmlFor="riwayat-code">Kode tiket (opsional)</label>
              <input
                id="riwayat-code"
                type="text"
                value={code}
                maxLength={24}
                placeholder="RSAU-261126-012345ABCDEF"
                autoComplete="off"
                onChange={(event) => {
                  setCode(event.target.value);
                  setError("");
                }}
              />
              <p className="muted small">
                Tanpa kode, riwayat tetap tampil tetapi kode tiket dan nama pasien disamarkan.
              </p>
            </div>

            {error && (
              <p className="field-error" role="alert">
                {error}
              </p>
            )}

            <div className="form-actions">
              <button type="submit" className="btn btn-gold" disabled={busy}>
                {busy ? "Mencari…" : "Cari riwayat"}
              </button>
            </div>
          </form>

          {tickets !== null && tickets.length === 0 && (
            <p className="muted small" role="status">
              Tidak ada tiket untuk nomor HP ini. Periksa kembali nomor yang dipakai saat mendaftar.
            </p>
          )}

          {tickets && tickets.length > 0 && (
            <ul className="sigat-requests">
              {tickets.map((ticket, index) => (
                <li key={`${ticket.code}-${ticket.start}-${index}`} className="report-item">
                  <div className="report-head">
                    <strong>{ticket.code}</strong>
                    <span className="badge badge-info">{STATUS_LABEL[ticket.status] || ticket.status}</span>
                  </div>
                  <p className="report-meta muted small">
                    {ticket.doctorName} · {ticket.poli} · {formatDate(ticket.date, { short: true })} ·{" "}
                    {ticket.start}–{ticket.end}
                  </p>
                  <p>
                    Nomor antrean {ticket.queue} · Ruang {ticket.room || ticket.poli} · Pasien {ticket.name}
                  </p>
                  {ticket.masked ? (
                    <p className="muted small">
                      Kode dan nama disamarkan untuk privasi. Masukkan kode tiket di atas untuk melihat detail lengkap.
                    </p>
                  ) : (
                    <p className="muted small">
                      <a href={`/tiket?kode=${encodeURIComponent(ticket.code)}`}>Lihat detail tiket</a>
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}

          <p className="muted small">
            Riwayat hanya bisa dibuka dengan nomor HP yang dipakai saat mendaftar. Ubah jadwal memerlukan kode tiket
            dan nomor HP — buka <a href="/reschedule">reschedule</a>.
          </p>
        </div>
      </section>
    </>
  );
}
