import { useEffect, useMemo, useState } from "react";
import ModuleTabs from "../components/ModuleTabs";
import {
  IKP_GRADES,
  IKP_IMPACT,
  IKP_PROBABILITY,
  IKP_TYPES,
  UNIT_LABELS,
  gradeFor,
} from "../data/quality-seed";
import { addReport, loadReports, nextReportId } from "../lib/modules-store";
import { localDate } from "../lib/local-date";
import { useSession } from "../lib/use-session";
import { useBackendStatus } from "../lib/use-backend";
import DatabaseNotice from "../components/DatabaseNotice";

const STATUS_LABEL = { review: "Menunggu review", selesai: "Tindak lanjut selesai" };

const emptyForm = (reporter = "") => ({
  date: localDate(),
  time: new Date().toTimeString().slice(0, 5),
  unit: "IGD",
  type: "knc",
  impact: "3",
  probability: "3",
  summary: "",
  action: "",
  reporter,
  contact: "",
});

export default function IkpPage() {
  const account = useSession();
  const reporterName = account?.user?.name || "";
  const [form, setForm] = useState(() => emptyForm(reporterName));
  const [errors, setErrors] = useState({});
  const [mine, setMine] = useState([]);
  const [loading, setLoading] = useState(true);
  const backend = useBackendStatus();
  const [saved, setSaved] = useState(null);
  const [saveError, setSaveError] = useState("");
  const [gradeFilter, setGradeFilter] = useState("semua");

  useEffect(() => {
    let alive = true;
    loadReports().then((list) => {
      if (!alive) return;
      setMine(list);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  const grade = gradeFor(form.impact, form.probability);
  // Hanya laporan nyata dari Neon. Tidak ada data contoh yang dicampur ke
  // daftar/statistik supaya angka di halaman ini sama dengan /manajerial
  // (yang juga menghitung DB saja) — sebelumnya 5 laporan contoh selalu
  // tampil seolah data nyata dan menggelembungkan KPI.
  const reports = mine;
  const visible = reports.filter((report) => gradeFilter === "semua" || report.grade === gradeFilter);

  const stats = {
    total: reports.length,
    review: reports.filter((report) => report.status === "review").length,
    priority: reports.filter((report) => report.grade === "merah" || report.grade === "kuning").length,
    done: reports.filter((report) => report.status === "selesai").length,
  };

  const update = (key) => (event) => {
    setForm((prev) => ({ ...prev, [key]: event.target.value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    if (!form.date) nextErrors.date = "Tanggal kejadian wajib diisi.";
    if (!form.summary.trim() || form.summary.trim().length < 20) {
      nextErrors.summary = "Tuliskan kronologi minimal 20 karakter.";
    }
    if (!form.reporter.trim()) nextErrors.reporter = "Nama pelapor wajib diisi.";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      document.getElementById(`ikp-${Object.keys(nextErrors)[0]}`)?.focus();
      return;
    }

    const report = {
      id: nextReportId(reports),
      date: form.date,
      time: form.time,
      unit: form.unit,
      type: form.type,
      impact: Number(form.impact),
      probability: Number(form.probability),
      grade,
      status: "review",
      summary: form.summary.trim(),
      action: form.action.trim(),
      reporter: form.reporter.trim(),
      contact: form.contact.trim(),
    };

    setSaved(null);
    setSaveError("");
    const result = await addReport(report);
    if (!result.ok) {
      // Jangan bersihkan formulir: isian pengguna belum tersimpan di mana pun.
      setSaveError(result.error || "Laporan belum tersimpan.");
      return;
    }
    setMine(result.list);
    setSaved(result.report || report);
    setForm(emptyForm(reporterName));
    setErrors({});
  };

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <ModuleTabs path="/ikp" />
          <p className="kicker">KESELAMATAN PASIEN</p>
          <h1>Laporan insiden (IKP)</h1>
          <p className="lead">
            Catat kejadian tidak diharapkan, nyaris cedera, atau kondisi berpotensi cedera. Grading risiko dihitung
            otomatis dari matriks dampak × probabilitas.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <DatabaseNotice status={backend} loading={loading} />

          <div className="kpi-grid">
            <article className="kpi-card">
              <p className="kpi-label">Total laporan</p>
              <p className="kpi-value">{stats.total}</p>
              <p className="kpi-note">Tersimpan di Neon</p>
            </article>
            <article className="kpi-card">
              <p className="kpi-label">Menunggu review</p>
              <p className="kpi-value">{stats.review}</p>
              <p className="kpi-note">Belum ditindaklanjuti Tim KP</p>
            </article>
            <article className="kpi-card">
              <p className="kpi-label">Prioritas kuning / merah</p>
              <p className="kpi-value">{stats.priority}</p>
              <p className="kpi-note">Perlu analisis akar masalah</p>
            </article>
            <article className="kpi-card">
              <p className="kpi-label">Tindak lanjut selesai</p>
              <p className="kpi-value">{stats.done}</p>
              <p className="kpi-note">
                {stats.total ? Math.round((stats.done / stats.total) * 100) : 0}% dari seluruh laporan
              </p>
            </article>
          </div>

          <div className="module-split">
            <form className="form-card" onSubmit={handleSubmit} noValidate>
              <fieldset>
                <legend>Kejadian</legend>
                <div className="field-row">
                  <div className="field">
                    <label htmlFor="ikp-date">
                      Tanggal <span className="req">*</span>
                    </label>
                    <input id="ikp-date" type="date" value={form.date} max={localDate()} onChange={update("date")} />
                    {errors.date && <p className="field-error" role="alert">{errors.date}</p>}
                  </div>
                  <div className="field">
                    <label htmlFor="ikp-time">Waktu</label>
                    <input id="ikp-time" type="time" value={form.time} onChange={update("time")} />
                  </div>
                </div>
                <div className="field-row">
                  <div className="field">
                    <label htmlFor="ikp-unit">Unit pelapor</label>
                    <select id="ikp-unit" value={form.unit} onChange={update("unit")}>
                      {UNIT_LABELS.map((unit) => (
                        <option key={unit} value={unit}>
                          {unit}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="ikp-type">Jenis insiden</label>
                    <select id="ikp-type" value={form.type} onChange={update("type")}>
                      {IKP_TYPES.map((type) => (
                        <option key={type.id} value={type.id}>
                          {type.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </fieldset>

              <fieldset>
                <legend>Grading risiko</legend>
                <div className="field-row">
                  <div className="field">
                    <label htmlFor="ikp-impact">Dampak</label>
                    <select id="ikp-impact" value={form.impact} onChange={update("impact")}>
                      {IKP_IMPACT.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="ikp-probability">Probabilitas</label>
                    <select id="ikp-probability" value={form.probability} onChange={update("probability")}>
                      {IKP_PROBABILITY.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <p className={`grade-box grade-${grade}`} role="status">
                  <span className={`badge grade-badge grade-${grade}`}>{IKP_GRADES[grade].label}</span>
                  Skor {Number(form.impact) * Number(form.probability)} — {IKP_GRADES[grade].note}
                </p>
              </fieldset>

              <fieldset>
                <legend>Uraian</legend>
                <div className="field">
                  <label htmlFor="ikp-summary">
                    Kronologi kejadian <span className="req">*</span>
                  </label>
                  <textarea
                    id="ikp-summary"
                    rows={4}
                    maxLength={600}
                    value={form.summary}
                    onChange={update("summary")}
                    placeholder="Apa yang terjadi, siapa terlibat, dan bagaimana kejadian diketahui?"
                  />
                  {errors.summary && <p className="field-error" role="alert">{errors.summary}</p>}
                </div>
                <div className="field">
                  <label htmlFor="ikp-action">Tindakan segera</label>
                  <textarea
                    id="ikp-action"
                    rows={3}
                    maxLength={400}
                    value={form.action}
                    onChange={update("action")}
                    placeholder="Pertolongan atau koreksi yang sudah dilakukan."
                  />
                </div>
                <div className="field-row">
                  <div className="field">
                    <label htmlFor="ikp-reporter">
                      Nama pelapor <span className="req">*</span>
                    </label>
                    <input id="ikp-reporter" type="text" value={form.reporter} maxLength={60} onChange={update("reporter")} />
                    {errors.reporter && <p className="field-error" role="alert">{errors.reporter}</p>}
                  </div>
                  <div className="field">
                    <label htmlFor="ikp-contact">Kontak (opsional)</label>
                    <input id="ikp-contact" type="tel" value={form.contact} maxLength={30} onChange={update("contact")} />
                  </div>
                </div>
              </fieldset>

              <div className="form-actions">
                <button type="submit" className="btn btn-gold">
                  Kirim laporan
                </button>
              </div>

              {saveError && (
                <div className="module-result module-error" role="alert">
                  <p>
                    <strong>Laporan belum tersimpan.</strong> {saveError}
                  </p>
                  <p className="muted small">
                    Isian masih ada di formulir ini. Periksa koneksi dan akun Anda, lalu kirim ulang.
                  </p>
                </div>
              )}

              {saved && (
                <div className="module-result" role="status">
                  <p>
                    Laporan <strong>{saved.id}</strong> tersimpan dengan grading {IKP_GRADES[saved.grade].label}.
                  </p>
                  <p className="muted small">
                    Tersimpan di database rumah sakit (Neon) dan siap ditelaah Tim Keselamatan Pasien.
                  </p>
                </div>
              )}
            </form>

            <div className="card">
              <div className="module-toolbar">
                <h2>Laporan masuk</h2>
                <div className="field">
                  <label htmlFor="ikp-filter">Grading</label>
                  <select id="ikp-filter" value={gradeFilter} onChange={(event) => setGradeFilter(event.target.value)}>
                    <option value="semua">Semua</option>
                    {Object.entries(IKP_GRADES).map(([key, value]) => (
                      <option key={key} value={key}>
                        {value.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <ul className="report-list">
                {visible.length === 0 && <li className="muted">Tidak ada laporan pada grading ini.</li>}
                {visible.map((report) => (
                  <li key={report.id} className="report-item">
                    <div className="report-head">
                      <strong>{report.id}</strong>
                      <span className={`badge grade-badge grade-${report.grade}`}>{IKP_GRADES[report.grade].label}</span>
                    </div>
                    <p className="report-meta muted small">
                      {report.date} {report.time} · {report.unit} · {STATUS_LABEL[report.status] || report.status}
                    </p>
                    <p>{report.summary}</p>
                  </li>
                ))}
              </ul>

              <p className="muted small module-footnote">
                Laporan bersifat rahasia; hanya laporan yang tersimpan di Neon yang ditampilkan di sini.
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
