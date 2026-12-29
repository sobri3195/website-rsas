import { useEffect, useMemo, useState } from "react";
import DatabaseNotice from "../components/DatabaseNotice";
import { POLI_LIST, dayLabel } from "../data/jadwal-dokter.js";
import {
  SLOT_CAPACITY,
  availableDates,
  doctorsOfPoli,
  formatDate,
  loadTaken,
  register,
  slotWindows,
} from "../lib/appointments";
import { useBackendStatus } from "../lib/use-backend";
import { rememberTicketPhone } from "../lib/appointment-phone";

const PAYMENTS = [
  { id: "umum", label: "Umum / pribadi" },
  { id: "bpjs", label: "BPJS Kesehatan" },
  { id: "asuransi", label: "Asuransi / perusahaan" },
];

const emptyPatient = () => ({ name: "", phone: "", payment: "umum", complaint: "" });

export default function DaftarPage() {
  // Status reaktif (useSyncExternalStore atas subscribeStatus Neon): label
  // koneksi ikut berubah saat RPC gagal/berhasil, tidak basi di memori.
  const backend = useBackendStatus();
  const [poli, setPoli] = useState(POLI_LIST[0]);
  const [slug, setSlug] = useState("");
  const [date, setDate] = useState("");
  const [slot, setSlot] = useState("");
  const [patient, setPatient] = useState(emptyPatient);
  const [errors, setErrors] = useState({});
  const [taken, setTaken] = useState({});
  const [busy, setBusy] = useState(false);
  const [ticket, setTicket] = useState(null);
  const [notice, setNotice] = useState("");

  const doctors = doctorsOfPoli(poli);
  const doctor = doctors.find((item) => item.slug === slug) || doctors[0];
  const dates = useMemo(() => (doctor ? availableDates(doctor) : []), [doctor]);
  const activeDate = dates.includes(date) ? date : dates[0] || "";

  const seats = useMemo(() => {
    if (!doctor || !activeDate) return [];
    return slotWindows(doctor, activeDate).map((window) => ({
      ...window,
      sisa: Math.max(0, SLOT_CAPACITY - (taken[`${doctor.slug}|${window.start}`] || 0)),
    }));
  }, [doctor, activeDate, taken]);

  const activeSlot = seats.find((item) => item.start === slot && item.sisa > 0) || seats.find((item) => item.sisa > 0) || null;

  useEffect(() => {
    let alive = true;
    if (!activeDate) {
      setTaken({});
      return undefined;
    }
    setNotice("");
    loadTaken(activeDate)
      .then((map) => alive && setTaken(map))
      .catch((error) => {
        if (!alive) return;
        setTaken({});
        setNotice(`Kuota slot belum bisa dimuat: ${error.message}. Ganti tanggal atau coba lagi — pendaftaran tidak akan tersimpan lokal.`);
      });
    return () => {
      alive = false;
    };
  }, [activeDate]);

  const update = (key) => (event) => {
    setPatient((prev) => ({ ...prev, [key]: event.target.value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const next = {};
    if (!doctor) next.poli = "Pilih poliklinik dan dokter.";
    else if (!activeDate) next.date = "Belum ada tanggal praktik yang tersedia.";
    else if (!activeSlot) next.slot = "Pilih jam praktik yang masih ada kuotanya.";
    if (patient.name.trim().length < 3) next.name = "Nama lengkap minimal 3 karakter.";
    if (patient.phone.replace(/\D/g, "").length < 9) next.phone = "Nomor HP minimal 9 digit (mis. 0812…).";

    setErrors(next);
    if (Object.keys(next).length) {
      document.getElementById(`daftar-${Object.keys(next)[0]}`)?.focus();
      return;
    }

    setBusy(true);
    setNotice("");
    try {
      const result = await register({
        doctor,
        date: activeDate,
        start: activeSlot.start,
        end: activeSlot.end,
        name: patient.name.trim(),
        phone: patient.phone,
        payment: patient.payment,
        complaint: patient.complaint.trim(),
      });
      setTicket(result);
      // Nomor HP disimpan untuk sesi tab ini supaya /tiket tidak perlu
      // mengetik ulang; nomor TIDAK ditaruh di URL.
      rememberTicketPhone(patient.phone);
      setTaken((prev) => ({
        ...prev,
        [`${doctor.slug}|${activeSlot.start}`]: (prev[`${doctor.slug}|${activeSlot.start}`] || 0) + 1,
      }));
      setPatient(emptyPatient());
      setErrors({});
    } catch (error) {
      if (error.message === "SLOT_PENUH") {
        setTaken(await loadTaken(activeDate).catch(() => ({})));
        setNotice("Slot yang Anda pilih baru saja penuh. Silakan pilih jam lain.");
      } else if (error.message === "BATAS_NOMOR") {
        setNotice(
          "Nomor HP ini sudah punya 2 tiket pada tanggal tersebut. Batasnya 2 tiket per nomor per tanggal — pilih tanggal lain atau gunakan nomor pendaftar lain."
        );
      } else if (error.message === "RATE_LIMIT") {
        setNotice("Terlalu banyak percobaan pendaftaran dari nomor ini. Coba lagi 10 menit lagi.");
      } else if (error.message === "NOMOR_TIDAK_VALID") {
        setNotice("Nomor HP tidak valid: gunakan 9–15 digit angka.");
      } else if (error.message === "JADWAL_TIDAK_VALID") {
        setNotice("Jadwal ini sudah berubah atau tidak tersedia. Muat ulang pilihan tanggal dan jam.");
      } else if (error.message === "DATA_TIDAK_VALID") {
        setNotice("Periksa kembali nama, metode pembayaran, dan keterangan pendaftaran.");
      } else {
        setNotice(`Pendaftaran belum bisa diproses: ${error.message}`);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <p className="kicker">PENDAFTARAN ONLINE</p>
          <h1>Daftar antrean rawat jalan</h1>
          <p className="lead">
            Pilih poliklinik dan dokter, tentukan jam praktik yang masih tersedia, lalu terima nomor antrean dan
            tiket yang bisa dicek kapan saja.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <DatabaseNotice status={backend} />
        </div>
        <div className="container module-split">
          <form className="form-card" onSubmit={handleSubmit} noValidate>
            <fieldset>
              <legend>Langkah 1 — Poliklinik &amp; dokter</legend>
              <div className="field">
                <label htmlFor="daftar-poli">Poliklinik</label>
                <select
                  id="daftar-poli"
                  value={poli}
                  onChange={(event) => {
                    setPoli(event.target.value);
                    setSlug("");
                    setDate("");
                    setSlot("");
                  }}
                >
                  {POLI_LIST.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="daftar-doctor">Dokter</label>
                <select
                  id="daftar-doctor"
                  value={doctor?.slug || ""}
                  onChange={(event) => {
                    setSlug(event.target.value);
                    setDate("");
                    setSlot("");
                  }}
                >
                  {doctors.map((item) => (
                    <option key={item.slug} value={item.slug}>
                      {item.name} · {dayLabel(item)}
                    </option>
                  ))}
                </select>
              </div>
            </fieldset>

            <fieldset>
              <legend>Langkah 2 — Jadwal praktik</legend>
              <div className="field">
                <label htmlFor="daftar-date">Tanggal kunjungan</label>
                <select
                  id="daftar-date"
                  value={activeDate}
                  onChange={(event) => {
                    setDate(event.target.value);
                    setSlot("");
                  }}
                >
                  {dates.length === 0 && <option value="">Belum ada jadwal</option>}
                  {dates.map((item) => (
                    <option key={item} value={item}>
                      {formatDate(item)}
                    </option>
                  ))}
                </select>
                {errors.date && (
                  <p className="field-error" role="alert">
                    {errors.date}
                  </p>
                )}
              </div>

              <div className="field">
                <span className="field-label" id="daftar-slot">
                  Jam praktik · kuota {SLOT_CAPACITY} pasien per slot
                </span>
                <div className="slot-chips" role="radiogroup" aria-labelledby="daftar-slot">
                  {seats.length === 0 && <p className="muted small">Tidak ada slot pada tanggal ini.</p>}
                  {seats.map((item) => (
                    <button
                      key={item.start}
                      type="button"
                      role="radio"
                      aria-checked={activeSlot?.start === item.start}
                      className={`slot-chip ${activeSlot?.start === item.start ? "is-active" : ""}`}
                      disabled={item.sisa === 0}
                      onClick={() => {
                        setSlot(item.start);
                        setErrors((prev) => ({ ...prev, slot: undefined }));
                      }}
                    >
                      {item.start}
                      <small>{item.sisa === 0 ? "penuh" : `sisa ${item.sisa}`}</small>
                    </button>
                  ))}
                </div>
                {errors.slot && (
                  <p className="field-error" role="alert">
                    {errors.slot}
                  </p>
                )}
              </div>
            </fieldset>

            <fieldset>
              <legend>Langkah 3 — Data pasien</legend>
              <div className="field-row">
                <div className="field">
                  <label htmlFor="daftar-name">
                    Nama lengkap <span className="req">*</span>
                  </label>
                  <input
                    id="daftar-name"
                    type="text"
                    value={patient.name}
                    autoComplete="name"
                    maxLength={80}
                    onChange={update("name")}
                  />
                  {errors.name && (
                    <p className="field-error" role="alert">
                      {errors.name}
                    </p>
                  )}
                </div>
                <div className="field">
                  <label htmlFor="daftar-phone">
                    Nomor HP <span className="req">*</span>
                  </label>
                  <input
                    id="daftar-phone"
                    type="tel"
                    value={patient.phone}
                    autoComplete="tel"
                    maxLength={20}
                    placeholder="08xxxxxxxxxx"
                    onChange={update("phone")}
                  />
                  {errors.phone && (
                    <p className="field-error" role="alert">
                      {errors.phone}
                    </p>
                  )}
                </div>
              </div>
              <div className="field">
                <label htmlFor="daftar-payment">Penjamin</label>
                <select id="daftar-payment" value={patient.payment} onChange={update("payment")}>
                  {PAYMENTS.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="daftar-complaint">Keluhan singkat (opsional)</label>
                <textarea
                  id="daftar-complaint"
                  rows={2}
                  maxLength={200}
                  value={patient.complaint}
                  placeholder="mis. kontrol tekanan darah"
                  onChange={update("complaint")}
                />
              </div>
            </fieldset>

            <div className="form-actions">
              <button type="submit" className="btn btn-gold" disabled={busy || !activeSlot}>
                {busy ? "Memproses…" : "Daftar & ambil tiket"}
              </button>
            </div>

            {notice && (
              <p className="module-result" role="status">
                {notice}
              </p>
            )}
          </form>

          <aside className="module-recap" aria-label="Tiket dan panduan">
            {ticket ? (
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
                <p className="muted small">Tiket tersimpan di database rumah sakit. Simpan kodenya untuk cek tiket.</p>
                <div className="ticket-actions">
                  <a className="btn btn-gold" href={`/tiket?kode=${encodeURIComponent(ticket.code)}`}>
                    Cek tiket
                  </a>
                  <button type="button" className="btn btn-outline-dark" onClick={() => setTicket(null)}>
                    Daftar lagi
                  </button>
                </div>
              </div>
            ) : (
              <div className="card">
                <p className="kicker">SEBELUM BERANGKAT</p>
                <ul className="dash-list">
                  <li>Datang 15 menit sebelum jam praktik dengan KTP dan kartu BPJS/asuransi.</li>
                  <li>Nomor antrean berlaku untuk dokter dan tanggal yang tertera di tiket.</li>
                  <li>Tiket bisa dicek ulang di halaman Cek Tiket dengan nomor HP pendaftar.</li>
                  <li>Bila kuota slot penuh, pilih jam lain atau dokter lain pada hari yang sama.</li>
                </ul>
                <p className="muted small">
                  Jadwal bersumber dari kalender praktik dokter. Perubahan jadwal mendadak diumumkan di halaman{" "}
                  <a href="/jadwal-dokter">jadwal dokter</a>.
                </p>
              </div>
            )}
          </aside>
        </div>
      </section>
    </>
  );
}
