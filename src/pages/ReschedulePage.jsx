import { useCallback, useEffect, useMemo, useState } from "react";
import DatabaseNotice from "../components/DatabaseNotice";
import { DOCTORS } from "../data/jadwal-dokter";
import {
  SLOT_CAPACITY,
  availableDates,
  findTicket,
  formatDate,
  loadTaken,
  rescheduleTicket,
  slotWindows,
} from "../lib/appointments";
import { useBackendStatus } from "../lib/use-backend";

const STATUS_LABEL = {
  menunggu: "Menunggu dipanggil",
  dilayani: "Sedang dilayani",
  selesai: "Selesai",
  batal: "Dibatalkan",
};

export default function ReschedulePage() {
  const backend = useBackendStatus();
  const [code, setCode] = useState(() => new URLSearchParams(window.location.search).get("kode") || "");
  const [phone, setPhone] = useState("");
  const [ticket, setTicket] = useState(null);
  const [date, setDate] = useState("");
  const [slot, setSlot] = useState("");
  const [taken, setTaken] = useState({});
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const doctor = useMemo(
    () => (ticket ? DOCTORS.find((item) => item.name === ticket.doctorName) : null),
    [ticket]
  );
  const dates = useMemo(() => (doctor ? availableDates(doctor) : []), [doctor]);
  const activeDate = dates.includes(date) ? date : dates[0] || "";

  const seats = useMemo(() => {
    if (!doctor || !activeDate) return [];
    return slotWindows(doctor, activeDate).map((window) => ({
      ...window,
      sisa: Math.max(0, SLOT_CAPACITY - (taken[`${doctor.slug}|${window.start}`] || 0)),
    }));
  }, [doctor, activeDate, taken]);

  const activeSlot = seats.find((item) => item.start === slot && item.sisa > 0) || null;

  const lookup = useCallback(async () => {
    setError("");
    setNotice("");
    setTicket(null);
    setSlot("");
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
      const found = await findTicket(code, phone);
      if (found.status !== "menunggu") {
        setTicket(found);
        setError("Tiket ini tidak dapat diubah (status sudah jalan/selesai/batal). Hubungi loket pendaftaran.");
        return;
      }
      setTicket(found);
    } catch (failure) {
      setError(
        failure.message === "TIDAK_DITEMUKAN"
          ? "Tiket tidak ditemukan. Periksa kode tiket dan nomor HP pendaftar."
          : `Tiket belum bisa dibuka: ${failure.message}`
      );
    } finally {
      setBusy(false);
    }
  }, [code, phone]);

  useEffect(() => {
    let alive = true;
    if (!activeDate || !doctor) {
      setTaken({});
      return undefined;
    }
    loadTaken(activeDate)
      .then((map) => alive && setTaken(map))
      .catch(() => alive && setTaken({}));
    return () => {
      alive = false;
    };
  }, [activeDate, doctor]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!ticket) return;
    setError("");
    setNotice("");
    if (!activeDate) {
      setError("Pilih tanggal baru untuk kunjungan Anda.");
      return;
    }
    if (!activeSlot) {
      setError("Pilih jam praktik yang masih ada kuotanya.");
      return;
    }
    setBusy(true);
    try {
      const moved = await rescheduleTicket({
        code: ticket.code,
        phone,
        date: activeDate,
        start: activeSlot.start,
        end: activeSlot.end,
      });
      setTicket(moved);
      setSlot("");
      setNotice(`Jadwal diubah ke ${formatDate(moved.date)} pukul ${moved.start}–${moved.end} (nomor antrean ${moved.queue}).`);
    } catch (failure) {
      if (failure.message === "SLOT_PENUH") {
        setError("Slot yang Anda pilih baru saja penuh. Silakan pilih jam lain.");
      } else if (failure.message === "TIKET_TIDAK_DAPAT_UBAH") {
        setError("Tiket ini tidak dapat diubah lagi. Hubungi loket pendaftaran.");
      } else if (failure.message === "TIDAK_DITEMUKAN") {
        setError("Tiket tidak ditemukan. Periksa kode tiket dan nomor HP pendaftar.");
      } else if (failure.message === "JADWAL_TIDAK_VALID") {
        setError("Jadwal ini sudah berubah atau tidak tersedia. Pilih tanggal dan jam lain.");
      } else {
        setError(`Jadwal belum diubah: ${failure.message}`);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <p className="kicker">RESCHEDULE</p>
          <h1>Ubah jadwal kunjungan</h1>
          <p className="lead">
            Masukkan kode tiket dan nomor HP pendaftar, lalu pilih tanggal dan jam praktik baru di dokter yang sama.
            Hanya berlaku untuk tiket berstatus menunggu.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container narrow">
          <DatabaseNotice status={backend} />
          <form className="form-card" onSubmit={(event) => event.preventDefault()} noValidate>
            <div className="field-row">
              <div className="field">
                <label htmlFor="rs-code">Kode tiket</label>
                <input
                  id="rs-code"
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
                <label htmlFor="rs-phone">Nomor HP pendaftar</label>
                <input
                  id="rs-phone"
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
            <div className="form-actions">
              <button type="button" className="btn btn-gold" onClick={lookup} disabled={busy}>
                {busy ? "Mencari…" : "Cari tiket"}
              </button>
            </div>
          </form>

          {ticket && (
            <>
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
                <p className="badge badge-info">{STATUS_LABEL[ticket.status] || ticket.status}</p>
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
                </dl>
              </div>

              {ticket.status === "menunggu" && doctor && (
                <form className="form-card" onSubmit={handleSubmit} noValidate>
                  <fieldset>
                    <legend>Jadwal baru — {doctor.name}</legend>
                    <div className="field">
                      <label htmlFor="rs-date">Tanggal baru</label>
                      <select id="rs-date" value={activeDate} onChange={(event) => setDate(event.target.value)}>
                        {dates.map((item) => (
                          <option key={item} value={item}>
                            {formatDate(item)}
                          </option>
                        ))}
                      </select>
                      {dates.length === 0 && <p className="muted small">Tidak ada jadwal praktik dokter ini.</p>}
                    </div>
                    <div className="field">
                      <span className="field-label" id="rs-slot">
                        Jam praktik baru · kuota {SLOT_CAPACITY} pasien per slot
                      </span>
                      <div className="slot-chips" role="radiogroup" aria-labelledby="rs-slot">
                        {seats.length === 0 && <p className="muted small">Tidak ada slot pada tanggal ini.</p>}
                        {seats.map((item) => (
                          <button
                            key={item.start}
                            type="button"
                            role="radio"
                            aria-checked={activeSlot?.start === item.start}
                            className={`slot-chip ${activeSlot?.start === item.start ? "is-active" : ""}`}
                            disabled={item.sisa === 0}
                            onClick={() => setSlot(item.start)}
                          >
                            {item.start}
                            <small>{item.sisa === 0 ? "penuh" : `sisa ${item.sisa}`}</small>
                          </button>
                        ))}
                      </div>
                    </div>
                  </fieldset>

                  {error && (
                    <p className="field-error" role="alert">
                      {error}
                    </p>
                  )}
                  {notice && (
                    <div className="module-result" role="status">
                      <p>{notice}</p>
                    </div>
                  )}

                  <div className="form-actions">
                    <button type="submit" className="btn btn-gold" disabled={busy || !activeSlot}>
                      {busy ? "Menyimpan…" : "Simpan jadwal baru"}
                    </button>
                  </div>
                </form>
              )}

              {ticket.status !== "menunggu" && notice === "" && (
                <p className="muted small">
                  Tiket tidak dapat diubah. <a href="/kontak">Hubungi loket pendaftaran</a> bila perlu bantuan.
                </p>
              )}
            </>
          )}

          {!ticket && error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}

          <p className="muted small">
            Kode dan nomor HP sama seperti yang dipakai saat pendaftaran. Cek status tiket di{" "}
            <a href="/tiket">/tiket</a>; riwayat tiket Anda di <a href="/riwayat">/riwayat</a>.
          </p>
        </div>
      </section>
    </>
  );
}
