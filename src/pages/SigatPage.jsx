import { useEffect, useMemo, useState } from "react";
import ModuleTabs from "../components/ModuleTabs";
import { LATE_TOLERANCE_MIN, LOCATION, REQUEST_TYPES, SHIFTS, isLate, shiftForDate } from "../data/sigat-seed";
import {
  addRequest,
  loadAttendance,
  loadRequests,
  loadStaffProfile,
  nextRequestId,
  saveAttendance,
} from "../lib/modules-store";
import { useSession } from "../lib/use-session";
import { useBackendStatus } from "../lib/use-backend";
import DatabaseNotice from "../components/DatabaseNotice";

const pad = (value) => String(value).padStart(2, "0");
const isoDate = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const clockTime = (date) => `${pad(date.getHours())}:${pad(date.getMinutes())}`;
const longDate = (value) =>
  new Date(`${value}T00:00:00`).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long" });

const STATUS = {
  tepat: { label: "Tepat waktu", className: "badge-ok" },
  terlambat: { label: "Terlambat", className: "badge-menunggu" },
  libur: { label: "Libur", className: "badge-info" },
  izin: { label: "Izin / cuti", className: "badge-info" },
  alpa: { label: "Tanpa keterangan", className: "badge grade-merah" },
};

const VIEWS = [
  { id: "presensi", label: "Presensi" },
  { id: "jadwal", label: "Jadwal" },
  { id: "pengajuan", label: "Pengajuan" },
];

export default function SigatPage() {
  const account = useSession();
  // Identitas presensi mengikuti akun yang masuk. NRP TIDAK boleh jatuh ke
  // nilai contoh bersama: semua pegawai tanpa metadata akan berbagi satu
  // bucket presensi dan saling menimpa catatan per tanggal.
  // NRP/unit berasal dari profil staf (`staff_profiles`, diisi admin) atau
  // metadata akun bila ada. Tanpa NRP, absen diblokir (lihat clockIn/
  // clockOut) dan riwayat dibaca tanpa filter employee (dibatasi RLS).
  const [profile, setProfile] = useState(null);
  useEffect(() => {
    if (!account?.user?.id) return;
    let alive = true;
    loadStaffProfile().then((p) => {
      if (alive) setProfile(p);
    });
    return () => {
      alive = false;
    };
  }, [account?.user?.id]);
  const staff = {
    name: profile?.display_name || account?.user?.name || "Pegawai",
    nrp: profile?.nrp || account?.user?.nrp || "",
    unit: profile?.unit || account?.user?.unit || "Belum terisi",
  };
  const [view, setView] = useState("presensi");
  const [now, setNow] = useState(() => new Date());
  const [attendance, setAttendance] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const backend = useBackendStatus();
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState({ type: "izin", from: isoDate(new Date()), to: isoDate(new Date()), reason: "", file: "" });
  const [errors, setErrors] = useState({});
  const [savedRequest, setSavedRequest] = useState(null);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    let alive = true;
    Promise.all([loadAttendance(staff.nrp), loadRequests()]).then(([days, items]) => {
      if (!alive) return;
      setAttendance(days);
      setRequests(items);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [staff.nrp]);

  const today = isoDate(now);
  const shiftKey = shiftForDate(now);
  const shift = SHIFTS[shiftKey];

  // Riwayat presensi HANYA dari database. Sebelumnya baris contoh dicampur
  // di sini dan tampil seolah catatan pegawai sungguhan.
  const records = useMemo(() => [...attendance].sort((a, b) => (a.date < b.date ? 1 : -1)), [attendance]);

  const todayRecord = records.find((record) => record.date === today);

  const recap = useMemo(() => {
    const month = today.slice(0, 7);
    const inMonth = records.filter((record) => record.date.startsWith(month));
    return {
      present: inMonth.filter((record) => record.in).length,
      late: inMonth.filter((record) => record.status === "terlambat").length,
      off: inMonth.filter((record) => record.status === "libur").length,
      // Hanya izin DISETUJUI yang masa berlakunya menyinggung bulan ini,
      // dari DB saja. Sebelumnya: seed disetujui bulan ini + SEMUA pengajuan
      // (segala status & bulan) → angka rekap salah.
      leave: requests.filter(
        (request) => request.status === "disetujui" && request.from <= `${month}-31` && request.to >= `${month}-01`
      ).length,
    };
  }, [records, today, requests]);

  const clockIn = async () => {
    if (!staff.nrp) {
      setNotice("NRP belum terisi pada akun Anda. Minta admin IT mengisi NRP di Neon Auth sebelum absen — presensi tidak disimpan agar tidak tercampur dengan pegawai lain.");
      return;
    }
    if (shiftKey === "libur") {
      setNotice("Hari ini dijadwalkan libur, presensi tidak diperlukan.");
      return;
    }
    if (todayRecord?.in) {
      setNotice("Presensi masuk hari ini sudah tercatat.");
      return;
    }
    const time = clockTime(new Date());
    const record = { date: today, shift: shiftKey, in: time, out: "", status: isLate(time, shiftKey) ? "terlambat" : "tepat" };
    const result = await saveAttendance(record, staff.nrp);
    if (!result.ok) {
      setNotice(`Presensi belum tersimpan: ${result.error || "database menolak akses"}. Coba lagi.`);
      return;
    }
    setAttendance(result.list);
    setNotice(`Presensi masuk tercatat pukul ${time} (${STATUS[record.status].label}).`);
  };

  const clockOut = async () => {
    if (!staff.nrp) {
      setNotice("NRP belum terisi pada akun Anda. Minta admin IT mengisi NRP di Neon Auth sebelum absen — presensi tidak disimpan agar tidak tercampur dengan pegawai lain.");
      return;
    }
    if (!todayRecord?.in) {
      setNotice("Belum ada presensi masuk hari ini.");
      return;
    }
    if (todayRecord.out) {
      setNotice("Presensi pulang hari ini sudah tercatat.");
      return;
    }
    const record = { ...todayRecord, out: clockTime(new Date()) };
    const result = await saveAttendance(record, staff.nrp);
    if (!result.ok) {
      setNotice(`Presensi belum tersimpan: ${result.error || "database menolak akses"}. Coba lagi.`);
      return;
    }
    setAttendance(result.list);
    setNotice(`Presensi pulang tercatat pukul ${record.out}.`);
  };

  const submitRequest = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    if (!form.from) nextErrors.from = "Tanggal mulai wajib diisi.";
    if (!form.to) nextErrors.to = "Tanggal selesai wajib diisi.";
    if (form.from && form.to && form.to < form.from) nextErrors.to = "Tanggal selesai tidak boleh sebelum tanggal mulai.";
    if (!form.reason.trim() || form.reason.trim().length < 10) nextErrors.reason = "Tuliskan alasan minimal 10 karakter.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;

    const request = {
      id: nextRequestId(requests),
      type: form.type,
      from: form.from,
      to: form.to,
      reason: form.reason.trim(),
      file: form.file.trim(),
      status: "menunggu",
      created: today,
    };
    setSavedRequest(null);
    setSaveError("");
    const result = await addRequest(request, staff);
    if (!result.ok) {
      // Formulir dibiarkan terisi supaya pengguna bisa mengirim ulang.
      setSaveError(result.error || "Pengajuan belum tersimpan.");
      return;
    }
    setRequests(result.list);
    setSavedRequest(result.request || request);
    setForm({ type: "izin", from: today, to: today, reason: "", file: "" });
  };

  const weekDays = useMemo(() => {
    const base = new Date(now);
    const mondayOffset = (base.getDay() + 6) % 7;
    base.setDate(base.getDate() - mondayOffset);
    return Array.from({ length: 7 }, (_, index) => {
      const day = new Date(base);
      day.setDate(base.getDate() + index);
      return { date: isoDate(day), day, shiftKey: shiftForDate(day) };
    });
  }, [today]);

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <ModuleTabs path="/sigat" />
          <p className="kicker">SISTEM INFORMASI KEHADIRAN</p>
          <h1>Presensi pegawai (SIGAT)</h1>
          <p className="lead">
            Absen masuk dan pulang, lihat jadwal shift minggu ini, serta ajukan izin atau dinas luar.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <DatabaseNotice status={backend} loading={loading} />

          <div className="seg-tabs" role="tablist" aria-label="Bagian SIGAT">
            {VIEWS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={view === item.id}
                className={view === item.id ? "is-active" : ""}
                onClick={() => {
                  setView(item.id);
                  setNotice("");
                  setSaveError("");
                }}
              >
                {item.label}
              </button>
            ))}
          </div>

          {notice && (
            <p className="module-result" role="status">
              {notice}
            </p>
          )}

          {view === "presensi" && (
            <>
              <div className="module-result module-error" role="alert">
                <p><strong>Mode uji — bukan presensi resmi.</strong></p>
                <p className="muted small">
                  Jadwal masih contoh, waktu berasal dari perangkat, dan lokasi belum diverifikasi. Tombol absen
                  dinonaktifkan agar catatan ini tidak dipakai sebagai bukti kehadiran. Riwayat lama tetap ditampilkan
                  sebagai catatan yang belum terverifikasi.
                </p>
              </div>
              <div className="kpi-grid">
                <article className="kpi-card">
                  <p className="kpi-label">Shift hari ini</p>
                  <p className="kpi-value">{shift.label}</p>
                  <p className="kpi-note">{shift.start ? `${shift.start}–${shift.end}` : "Tidak ada jadwal"}</p>
                </article>
                <article className="kpi-card">
                  <p className="kpi-label">Presensi masuk</p>
                  <p className="kpi-value">{todayRecord?.in || "—"}</p>
                  <p className="kpi-note">{todayRecord ? STATUS[todayRecord.status]?.label : "Belum tercatat"}</p>
                </article>
                <article className="kpi-card">
                  <p className="kpi-label">Presensi pulang</p>
                  <p className="kpi-value">{todayRecord?.out || "—"}</p>
                  <p className="kpi-note">Toleransi terlambat {LATE_TOLERANCE_MIN} menit</p>
                </article>
                <article className="kpi-card">
                  <p className="kpi-label">Hadir bulan ini</p>
                  <p className="kpi-value">{recap.present}</p>
                  <p className="kpi-note">
                    {recap.late} terlambat · {recap.leave} izin/cuti · {recap.off} libur
                  </p>
                </article>
              </div>

              <div className="module-split">
                <div className="card sigat-clock-card">
                  <p className="kicker">{longDate(today)}</p>
                  <p className="sigat-clock" aria-live="off">
                    {pad(now.getHours())}:{pad(now.getMinutes())}
                    <span className="sigat-seconds">:{pad(now.getSeconds())}</span>
                  </p>
                  <p className="muted small">
                    {staff.name} · NRP {staff.nrp} · {staff.unit}
                  </p>

                  <div className="sigat-actions">
                    <button type="button" className="btn btn-gold" onClick={clockIn} disabled>
                      Absen masuk · belum tersedia
                    </button>
                    <button type="button" className="btn btn-outline-dark" onClick={clockOut} disabled>
                      Absen pulang · belum tersedia
                    </button>
                  </div>

                  <dl className="sigat-meta">
                    <div>
                      <dt>Lokasi</dt>
                      <dd>{LOCATION.label}</dd>
                    </div>
                    <div>
                      <dt>Radius absensi</dt>
                      <dd>{LOCATION.radius} m dari titik kantor</dd>
                    </div>
                    <div>
                      <dt>Verifikasi</dt>
                      <dd>GPS + selfie (tidak tersedia pada versi statis ini)</dd>
                    </div>
                  </dl>
                  <p className="muted small">Catatan yang tersimpan sebelumnya tidak diverifikasi oleh server.</p>
                </div>

                <div className="card">
                  <div className="module-toolbar">
                    <h2>Riwayat kehadiran</h2>
                    <span className="muted small">{records.length} catatan</span>
                  </div>
                  {records.length === 0 && (
                    <p className="muted small">Belum ada catatan presensi pada akun ini.</p>
                  )}
                  <ul className="sigat-history">
                    {records.map((record) => (
                      <li key={record.date}>
                        <div>
                          <strong>{longDate(record.date)}</strong>
                          <p className="muted small">
                            {SHIFTS[record.shift]?.label}
                            {SHIFTS[record.shift]?.start ? ` · ${SHIFTS[record.shift].start}–${SHIFTS[record.shift].end}` : ""}
                          </p>
                        </div>
                        <div className="sigat-history-right">
                          <span className={`badge ${STATUS[record.status]?.className || "badge-info"}`}>
                            {STATUS[record.status]?.label || record.status}
                          </span>
                          <p className="muted small">
                            {record.in || "—"} → {record.out || "—"}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </>
          )}

          {view === "jadwal" && (
            <div className="card">
              <div className="module-toolbar">
                <h2>Jadwal minggu ini</h2>
                <span className="muted small">{staff.unit} · rotasi Pagi / Siang / Libur</span>
              </div>
              <div className="sigat-week">
                {weekDays.map(({ date, shiftKey: key }) => (
                  <article key={date} className={`sigat-day ${date === today ? "is-today" : ""} ${key === "libur" ? "is-off" : ""}`}>
                    <p className="kpi-label">{longDate(date).split(", ")[0]}</p>
                    <p className="sigat-day-date">{longDate(date).split(", ")[1]}</p>
                    <p className="sigat-day-shift">{SHIFTS[key].label}</p>
                    <p className="muted small">{SHIFTS[key].start ? `${SHIFTS[key].start}–${SHIFTS[key].end}` : "—"}</p>
                    {date === today && <span className="badge badge-ok">Hari ini</span>}
                  </article>
                ))}
              </div>
              <p className="muted small module-footnote">
                Jadwal pada versi statis ini mengikuti pola rotasi contoh; jadwal sungguhan berasal dari penugasan
                unit di server SIGAT.
              </p>
            </div>
          )}

          {view === "pengajuan" && (
            <div className="module-split">
              <form className="form-card" onSubmit={submitRequest} noValidate>
                <fieldset>
                  <legend>Pengajuan baru</legend>
                  <div className="field">
                    <label htmlFor="sigat-type">Jenis pengajuan</label>
                    <select id="sigat-type" value={form.type} onChange={(event) => setForm((prev) => ({ ...prev, type: event.target.value }))}>
                      {REQUEST_TYPES.map((type) => (
                        <option key={type.id} value={type.id}>
                          {type.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field-row">
                    <div className="field">
                      <label htmlFor="sigat-from">Dari tanggal</label>
                      <input id="sigat-from" type="date" value={form.from} onChange={(event) => setForm((prev) => ({ ...prev, from: event.target.value }))} />
                      {errors.from && <p className="field-error" role="alert">{errors.from}</p>}
                    </div>
                    <div className="field">
                      <label htmlFor="sigat-to">Sampai tanggal</label>
                      <input id="sigat-to" type="date" value={form.to} onChange={(event) => setForm((prev) => ({ ...prev, to: event.target.value }))} />
                      {errors.to && <p className="field-error" role="alert">{errors.to}</p>}
                    </div>
                  </div>
                  <div className="field">
                    <label htmlFor="sigat-reason">Alasan</label>
                    <textarea
                      id="sigat-reason"
                      rows={3}
                      maxLength={300}
                      value={form.reason}
                      onChange={(event) => setForm((prev) => ({ ...prev, reason: event.target.value }))}
                      placeholder="Jelaskan keperluan pengajuan."
                    />
                    {errors.reason && <p className="field-error" role="alert">{errors.reason}</p>}
                  </div>
                  <div className="field">
                    <span className="field-label">Lampiran</span>
                    <p className="muted small">
                      Unggah berkas belum didukung. Nama berkas tidak akan tersimpan sebagai lampiran.
                    </p>
                  </div>
                </fieldset>
                <div className="form-actions">
                  <button type="submit" className="btn btn-gold">
                    Kirim pengajuan
                  </button>
                </div>
                {saveError && (
                  <div className="module-result module-error" role="alert">
                    <p>
                      <strong>Pengajuan belum tersimpan.</strong> {saveError}
                    </p>
                    <p className="muted small">
                      Isian masih ada di formulir ini. Periksa koneksi dan akun Anda, lalu kirim ulang.
                    </p>
                  </div>
                )}

                {savedRequest && (
                  <div className="module-result" role="status">
                    <p>
                      Pengajuan <strong>{savedRequest.id}</strong> tersimpan dan menunggu verifikasi SDM.
                    </p>
                  </div>
                )}
              </form>

              <div className="card">
                <h2>Riwayat pengajuan</h2>
                {requests.length === 0 && (
                  <p className="muted small">Belum ada pengajuan. Riwayat di sini hanya memuat pengajuan yang tersimpan di database.</p>
                )}
                <ul className="sigat-requests">
                  {requests.map((request) => (
                    <li key={request.id} className="report-item">
                      <div className="report-head">
                        <strong>{request.id}</strong>
                        <span className={`badge ${request.status === "disetujui" ? "badge-ok" : request.status === "ditolak" ? "badge grade-merah" : "badge-menunggu"}`}>
                          {request.status === "disetujui" ? "Disetujui" : request.status === "ditolak" ? "Ditolak" : "Menunggu verifikasi"}
                        </span>
                      </div>
                      <p className="report-meta muted small">
                        {REQUEST_TYPES.find((type) => type.id === request.type)?.label || request.type} · {request.from} s.d. {request.to}
                      </p>
                      <p>{request.reason}</p>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
