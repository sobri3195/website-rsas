import { useEffect, useMemo, useState } from "react";
import ModuleTabs from "../components/ModuleTabs";
import { IKP_GRADES } from "../data/quality-seed";
import { REQUEST_TYPES } from "../data/sigat-seed";
import { GRADE_ORDER, currentMonth, ikpTrends, monthKey, monthLabel, shiftMonth, skmRecap, toCsv } from "../lib/manajerial";
import { downloadBlob, tablePdf } from "../lib/pdf";
import { decideRequest, loadReports, loadRequests, loadResponses } from "../lib/modules-store";
import { useBackendStatus } from "../lib/use-backend";
import { useSession } from "../lib/use-session";
import DatabaseNotice from "../components/DatabaseNotice";

const VIEWS = [
  { id: "ikp", label: "Tren IKP" },
  { id: "skm", label: "Rekap SKM" },
  { id: "sigat", label: "Verifikasi SIGAT" },
];

const GRADE_COLOR = { merah: "g-merah", kuning: "g-kuning", hijau: "g-hijau", biru: "g-biru" };

const REQUEST_LABEL = Object.fromEntries(REQUEST_TYPES.map((type) => [type.id, type.label]));

const STATUS_BADGE = {
  menunggu: { label: "Menunggu verifikasi", className: "badge-menunggu" },
  disetujui: { label: "Disetujui", className: "badge-ok" },
  ditolak: { label: "Ditolak", className: "grade-merah badge" },
};

const IKP_MONTH_OPTIONS = [
  { value: "6", label: "6 bulan" },
  { value: "12", label: "12 bulan" },
  { value: "semua", label: "Semua data" },
];

const number = (value) => Number(value || 0).toLocaleString("id-ID");

const percent = (value) => `${Number(value || 0).toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;

function EmptyNote({ children }) {
  return <p className="mgr-empty">{children}</p>;
}

export default function ManajerialPage() {
  const account = useSession();
  const role = account?.user?.role || "";
  const canVerify = ["admin", "sdm"].includes(role);

  const [view, setView] = useState("ikp");
  const [reports, setReports] = useState([]);
  const [responses, setResponses] = useState([]);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  // Reaktif via useSyncExternalStore (ganti bacaan sekali backendStatus()).
  const backend = useBackendStatus();

  const [ikpMonths, setIkpMonths] = useState("6");
  const [ikpUnit, setIkpUnit] = useState("semua");

  const [skmUnit, setSkmUnit] = useState("semua");
  const [skmFrom, setSkmFrom] = useState(() => shiftMonth(currentMonth(), -5));
  const [skmTo, setSkmTo] = useState(() => currentMonth());

  const [notes, setNotes] = useState({});
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let alive = true;
    Promise.all([loadReports(), loadResponses(), loadRequests()]).then(([ikp, skm, sigat]) => {
      if (!alive) return;
      setReports(ikp);
      setResponses(skm);
      setRequests(sigat);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  /* ------------------------------------------------------------- IKP */

  const ikpRange = useMemo(() => {
    const to = currentMonth();
    if (ikpMonths === "semua") {
      const dates = reports.map((report) => report.date).filter(Boolean).sort();
      return { from: dates.length ? monthKey(dates[0]) : shiftMonth(to, -5), to };
    }
    return { from: shiftMonth(to, -(Number(ikpMonths) - 1)), to };
  }, [reports, ikpMonths]);

  const ikpUnits = useMemo(
    () => [...new Set(reports.map((report) => report.unit))].sort((a, b) => a.localeCompare(b, "id")),
    [reports]
  );

  const trends = useMemo(
    () => ikpTrends(reports, { from: ikpRange.from, to: ikpRange.to, unit: ikpUnit }),
    [reports, ikpRange, ikpUnit]
  );

  const chartMax = Math.max(1, ...trends.series.map((month) => month.total));

  /* ------------------------------------------------------------- SKM */

  const skmMonthOptions = useMemo(() => {
    const keys = new Set();
    for (let index = -11; index <= 0; index += 1) keys.add(shiftMonth(currentMonth(), index));
    responses.forEach((response) => {
      const key = monthKey(response.date);
      if (key) keys.add(key);
    });
    return [...keys].sort().reverse();
  }, [responses]);

  const skm = useMemo(
    () => skmRecap(responses, { from: skmFrom, to: skmTo, unit: skmUnit }),
    [responses, skmFrom, skmTo, skmUnit]
  );

  const skmUnits = useMemo(
    () => [...new Set(responses.map((response) => response.unit))].sort((a, b) => a.localeCompare(b, "id")),
    [responses]
  );

  const exportRows = useMemo(() => {
    const rows = [];
    skm.byUnit.forEach((item) => {
      rows.push({
        sector: "Per unit",
        name: item.label,
        respondents: item.respondents,
        value: item.ikm.toFixed(2),
        grade: `${item.quality.code} - ${item.quality.label}`,
      });
    });
    rows.push({
      sector: "Total",
              name: skmUnit === "semua" ? "Seluruh unit" : skm.byUnit.find((item) => item.unit === skmUnit)?.label || skmUnit,
      respondents: skm.respondents,
      value: skm.ikm.toFixed(2),
      grade: `${skm.quality.code} - ${skm.quality.label}`,
    });
    skm.byQuestion.forEach((item) => {
      rows.push({
        sector: "Unsur SKM",
        name: `Unsur ${item.id.toUpperCase()}`,
        respondents: item.answered,
        value: item.average.toFixed(2),
        grade: item.score.toFixed(2),
      });
    });
    skm.byMonth.forEach((item) => {
      rows.push({
        sector: "Per bulan",
        name: item.label,
        respondents: item.respondents,
        value: item.ikm.toFixed(2),
        grade: `${item.quality.code} - ${item.quality.label}`,
      });
    });
    return rows;
  }, [skm, skmUnit, skmUnits]);

  const exportBase = `rekap-skm-${skmUnit}-${skmFrom}_${skmTo}`;

  const exportCsv = () => {
    const csv = toCsv(
      [
        { label: "Bagian", key: "sector" },
        { label: "Unit / unsur / bulan", key: "name" },
        { label: "Responden", key: "respondents" },
        { label: "Nilai", key: "value" },
        { label: "Mutu", key: "grade" },
      ],
      exportRows
    );
    downloadBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), `${exportBase}.csv`);
    setNotice(`CSV ${exportRows.length} baris diunduh (${skmFrom} s.d. ${skmTo}).`);
  };

  const exportPdf = () => {
    const blob = tablePdf({
      title: "Rekap Survei Kepuasan Masyarakat (SKM)",
      subtitle: "RSAU Prof. dr. Abdulrachman Saleh - 9 unsur PermenPANRB 14/2017",
      meta: [
        `Periode ${monthLabel(skmFrom)} - ${monthLabel(skmTo)}`,
        `Unit ${skmUnit === "semua" ? "seluruh unit" : skmUnit}`,
        `${skm.respondents} responden`,
        `IKM ${skm.ikm.toFixed(2)} (mutu ${skm.quality.code})`,
      ],
      columns: [
        { label: "Bagian", width: 0.9 },
        { label: "Unit / unsur / bulan", width: 3.1 },
        { label: "Responden", width: 0.9 },
        { label: "Nilai", width: 0.8 },
        { label: "Mutu", width: 1.4 },
      ],
      rows: exportRows.map((row) => [row.sector, row.name, row.respondents, row.value, row.grade]),
      footer: "Dicetak dari aplikasi RSAU - data SKM tersimpan di Neon.",
    });
    downloadBlob(blob, `${exportBase}.pdf`);
    setNotice(`PDF ${exportRows.length} baris diunduh (${skmFrom} s.d. ${skmTo}).`);
  };

  /* ----------------------------------------------------------- SIGAT */

  const pending = requests.filter((request) => request.status === "menunggu");
  const decided = requests
    .filter((request) => request.status !== "menunggu")
    .sort((a, b) => String(b.reviewed || b.created).localeCompare(String(a.reviewed || a.created)));

  const decide = async (id, status) => {
    setBusy(`${id}:${status}`);
    try {
      const result = await decideRequest(id, status, notes[id] || "");
      if (!result.ok) {
        // Keputusan tidak tersimpan — daftar tidak diubah.
        setNotice(`Keputusan untuk ${id} belum tersimpan: ${result.error || "database menolak akses"}.`);
        return;
      }
      setRequests(result.list);
      setNotes((prev) => ({ ...prev, [id]: "" }));
      setNotice(`Pengajuan ${id} ditandai ${status === "disetujui" ? "disetujui" : "ditolak"}.`);
    } finally {
      setBusy("");
    }
  };

  const statusOf = (request) => STATUS_BADGE[request.status] || { label: request.status, className: "badge" };

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <ModuleTabs path="/manajerial" />
          <p className="kicker">LAPISAN MANAJERIAL</p>
          <h1>Rekap &amp; verifikasi</h1>
          <p className="lead">
            Data yang sudah masuk ke database rumah sakit dirangkum di sini: tren insiden per unit, rekap kepuasan
            per unit dan periode (ekspor CSV/PDF), serta verifikasi pengajuan SIGAT untuk SDM.
          </p>
          {!loading && (
            <p className="muted small">
              {backend.mode === "neon"
                ? "Sumber data: Neon."
                : "Sumber data: belum tersedia — Neon belum terhubung atau menolak akses."}{" "}
              {role ? `Peran akun: ${role}.` : "Belum masuk sebagai pegawai."}
            </p>
          )}
        </div>
      </section>

      <section className="section">
        <div className="container">
          <DatabaseNotice status={backend} loading={loading} />
          <div className="seg-tabs" role="tablist" aria-label="Bagian manajerial">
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

          {/* --------------------------------------------------- Tren IKP */}
          {view === "ikp" && (
            <>
              <div className="mgr-filters">
                <label className="mgr-filter">
                  <span>Periode</span>
                  <select value={ikpMonths} onChange={(event) => setIkpMonths(event.target.value)}>
                    {IKP_MONTH_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="mgr-filter">
                  <span>Unit</span>
                  <select value={ikpUnit} onChange={(event) => setIkpUnit(event.target.value)}>
                    <option value="semua">Seluruh unit</option>
                    {ikpUnits.map((unit) => (
                      <option key={unit} value={unit}>
                        {unit}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="muted small mgr-filter-note">
                  {monthLabel(ikpRange.from)} – {monthLabel(ikpRange.to)}
                </p>
              </div>

              {loading ? (
                <EmptyNote>Memuat data…</EmptyNote>
              ) : reports.length === 0 ? (
                <EmptyNote>
                  Belum ada laporan IKP di database. Laporan yang dikirim lewat halaman IKP akan muncul di sini
                  setelah tersimpan.
                </EmptyNote>
              ) : (
                <>
                  <div className="kpi-grid">
                    <article className="kpi-card">
                      <p className="kpi-label">Laporan periode ini</p>
                      <p className="kpi-value">{number(trends.total)}</p>
                      <p className="kpi-note">
                        {number(trends.review)} menunggu review · {number(trends.done)} selesai
                      </p>
                    </article>
                    <article className="kpi-card">
                      <p className="kpi-label">Prioritas merah / kuning</p>
                      <p className="kpi-value">{number(trends.priority)}</p>
                      <p className="kpi-note">
                        {trends.total ? percent((trends.priority / trends.total) * 100) : "0%"} dari laporan
                      </p>
                    </article>
                    <article className="kpi-card">
                      <p className="kpi-label">Unit terbanyak</p>
                      <p className="kpi-value">{trends.busiest ? trends.busiest.unit : "—"}</p>
                      <p className="kpi-note">
                        {trends.busiest ? `${number(trends.busiest.total)} laporan` : "Belum ada data"}
                      </p>
                    </article>
                    <article className="kpi-card">
                      <p className="kpi-label">Jenis insiden tercatat</p>
                      <p className="kpi-value">{number(trends.byType.length)}</p>
                      <p className="kpi-note">KTD, KNC, KTC, KPC, sentinel</p>
                    </article>
                  </div>

                  <div className="card mgr-card">
                    <div className="module-toolbar">
                      <h2>Tren laporan per bulan</h2>
                      <ul className="mgr-legend">
                        {GRADE_ORDER.map((grade) => (
                          <li key={grade}>
                            <span className={`mgr-dot ${GRADE_COLOR[grade]}`} /> {IKP_GRADES[grade].label}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="mgr-chart" role="img" aria-label={`Tren laporan IKP ${trends.series.length} bulan terakhir`}>
                      {trends.series.map((month) => (
                        <div key={month.key} className="mgr-month">
                          <span className="mgr-month-total">{month.total}</span>
                          <div
                            className="mgr-bar-stack"
                            title={`${month.label}: ${month.total} laporan (${GRADE_ORDER.filter((grade) => month.byGrade[grade] > 0)
                              .map((grade) => `${IKP_GRADES[grade].label} ${month.byGrade[grade]}`)
                              .join(", ") || "tidak ada"})`}
                          >
                            {month.total === 0 ? (
                              <span className="mgr-bar-empty" />
                            ) : (
                              GRADE_ORDER.filter((grade) => month.byGrade[grade] > 0).map((grade) => (
                                <span
                                  key={grade}
                                  className={`mgr-bar ${GRADE_COLOR[grade]}`}
                                  style={{ flexGrow: month.byGrade[grade] / chartMax * trends.series.length * 0.9 }}
                                />
                              ))
                            )}
                          </div>
                          <span className="mgr-month-label">{month.label.split(" ")[0]}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="mgr-grid">
                    <div className="card mgr-card">
                      <h2>Per unit</h2>
                      <div className="mgr-table-wrap">
                        <table className="mgr-table">
                          <thead>
                            <tr>
                              <th scope="col">Unit</th>
                              <th scope="col" className="num">Total</th>
                              <th scope="col" className="num">Merah</th>
                              <th scope="col" className="num">Kuning</th>
                              <th scope="col" className="num">Selesai</th>
                              <th scope="col" className="num">% merah</th>
                            </tr>
                          </thead>
                          <tbody>
                            {trends.byUnit.map((unit) => (
                              <tr key={unit.unit}>
                                <th scope="row">{unit.unit}</th>
                                <td className="num">{number(unit.total)}</td>
                                <td className="num">{number(unit.merah)}</td>
                                <td className="num">{number(unit.kuning)}</td>
                                <td className="num">{number(unit.done)}</td>
                                <td className="num">{percent(unit.redShare)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className="card mgr-card">
                      <h2>Per jenis &amp; grading</h2>
                      <ul className="mgr-bars">
                        {trends.byType.map((type) => (
                          <li key={type.id}>
                            <div className="bar-head">
                              <span>{type.full}</span>
                              <strong>{number(type.total)}</strong>
                            </div>
                            <div className="bar-track">
                              <span
                                className="bar-fill"
                                style={{ width: `${(type.total / Math.max(1, trends.total)) * 100}%` }}
                              />
                            </div>
                          </li>
                        ))}
                      </ul>
                      <ul className="mgr-bars mgr-grade-bars">
                        {trends.byGrade.map((grade) => (
                          <li key={grade.grade}>
                            <div className="bar-head">
                              <span>{grade.label}</span>
                              <strong>{number(grade.total)}</strong>
                            </div>
                            <div className="bar-track">
                              <span
                                className={`bar-fill ${GRADE_COLOR[grade.grade]}`}
                                style={{ width: `${(grade.total / Math.max(1, trends.total)) * 100}%` }}
                              />
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </>
              )}
            </>
          )}

          {/* --------------------------------------------------- Rekap SKM */}
          {view === "skm" && (
            <>
              <div className="mgr-filters">
                <label className="mgr-filter">
                  <span>Dari bulan</span>
                  <select value={skmFrom} onChange={(event) => setSkmFrom(event.target.value)}>
                    {skmMonthOptions.map((key) => (
                      <option key={key} value={key}>
                        {monthLabel(key)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="mgr-filter">
                  <span>Sampai bulan</span>
                  <select value={skmTo} onChange={(event) => setSkmTo(event.target.value)}>
                    {skmMonthOptions.map((key) => (
                      <option key={key} value={key}>
                        {monthLabel(key)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="mgr-filter">
                  <span>Unit</span>
                  <select value={skmUnit} onChange={(event) => setSkmUnit(event.target.value)}>
                    <option value="semua">Seluruh unit</option>
                    {skmUnits.map((unit) => (
                      <option key={unit} value={unit}>
                        {skm.byUnit.find((item) => item.unit === unit)?.label || unit}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="mgr-export">
                  <button type="button" className="btn btn-outline-dark" onClick={exportCsv} disabled={!skm.respondents}>
                    Ekspor CSV
                  </button>
                  <button type="button" className="btn btn-gold" onClick={exportPdf} disabled={!skm.respondents}>
                    Ekspor PDF
                  </button>
                </div>
              </div>

              {loading ? (
                <EmptyNote>Memuat data…</EmptyNote>
              ) : skm.respondents === 0 ? (
                <EmptyNote>
                  Belum ada jawaban SKM pada periode/unit ini. Jawaban yang dikirim lewat halaman Kepuasan akan
                  langsung masuk rekap.
                </EmptyNote>
              ) : (
                <>
                  <div className="kpi-grid">
                    <article className="kpi-card">
                      <p className="kpi-label">Responden</p>
                      <p className="kpi-value">{number(skm.respondents)}</p>
                      <p className="kpi-note">
                        {monthLabel(skmFrom)} – {monthLabel(skmTo)}
                      </p>
                    </article>
                    <article className="kpi-card">
                      <p className="kpi-label">IKM</p>
                      <p className="kpi-value">
                        {skm.ikm.toFixed(2)}
                        <span className="kpi-unit">/100</span>
                      </p>
                      <p className="kpi-note">Rata-rata unsur × 25</p>
                    </article>
                    <article className="kpi-card">
                      <p className="kpi-label">Mutu layanan</p>
                      <p className="kpi-value">{skm.quality.code}</p>
                      <p className="kpi-note">{skm.quality.label}</p>
                    </article>
                    <article className="kpi-card">
                      <p className="kpi-label">Komentar masuk</p>
                      <p className="kpi-value">{number(skm.comments.length)}</p>
                      <p className="kpi-note">Terbaru pada periode ini</p>
                    </article>
                  </div>

                  <div className="mgr-grid">
                    <div className="card mgr-card">
                      <h2>Rekap per unit</h2>
                      <div className="mgr-table-wrap">
                        <table className="mgr-table">
                          <thead>
                            <tr>
                              <th scope="col">Unit</th>
                              <th scope="col" className="num">Responden</th>
                              <th scope="col" className="num">IKM</th>
                              <th scope="col">Mutu</th>
                            </tr>
                          </thead>
                          <tbody>
                            {skm.byUnit.map((unit) => (
                              <tr key={unit.unit}>
                                <th scope="row">{unit.label}</th>
                                <td className="num">{number(unit.respondents)}</td>
                                <td className="num">{unit.ikm.toFixed(2)}</td>
                                <td>
                                  <span className={`badge ${unit.quality.code === "A" || unit.quality.code === "B" ? "badge-ok" : "badge-menunggu"}`}>
                                    {unit.quality.code} · {unit.quality.label}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className="card mgr-card">
                      <h2>Rata-rata per unsur</h2>
                      <ul className="mgr-bars">
                        {skm.byQuestion.map((question) => (
                          <li key={question.id}>
                            <div className="bar-head">
                              <span>Unsur {question.id.toUpperCase()}</span>
                              <strong>
                                {question.average.toFixed(2)} · {question.score.toFixed(1)}
                              </strong>
                            </div>
                            <div className="bar-track">
                              <span className="bar-fill" style={{ width: `${(question.average / 4) * 100}%` }} />
                            </div>
                          </li>
                        ))}
                      </ul>
                      <p className="muted small">Kiri: rata-rata skala 1–4. Kanan: nilai unsur (× 25).</p>
                    </div>
                  </div>

                  <div className="mgr-grid">
                    <div className="card mgr-card">
                      <h2>Tren IKM per bulan</h2>
                      <div className="mgr-table-wrap">
                        <table className="mgr-table">
                          <thead>
                            <tr>
                              <th scope="col">Bulan</th>
                              <th scope="col" className="num">Responden</th>
                              <th scope="col" className="num">IKM</th>
                              <th scope="col">Mutu</th>
                            </tr>
                          </thead>
                          <tbody>
                            {skm.byMonth.map((month) => (
                              <tr key={month.key}>
                                <th scope="row">{month.label}</th>
                                <td className="num">{number(month.respondents)}</td>
                                <td className="num">{month.ikm.toFixed(2)}</td>
                                <td>{month.quality.code}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div className="card mgr-card">
                      <h2>Komentar terbaru</h2>
                      <ul className="comment-list">
                        {skm.comments.length === 0 && <li className="muted small">Belum ada komentar tertulis.</li>}
                        {skm.comments.map((comment, index) => (
                          <li key={index}>
                            <p>“{comment.text}”</p>
                            <p className="muted small">
                              {comment.unit} · {comment.date}
                            </p>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </>
              )}
            </>
          )}

          {/* ------------------------------------------- Verifikasi SIGAT */}
          {view === "sigat" && (
            <>
              {!canVerify && (
                <p className="module-result" role="status">
                  Verifikasi pengajuan hanya untuk akun dengan peran <strong>sdm</strong> atau <strong>admin</strong>.
                  Anda tetap dapat melihat pengajuan milik sendiri.
                </p>
              )}

              {loading ? (
                <EmptyNote>Memuat pengajuan…</EmptyNote>
              ) : (
                <>
                  <div className="card mgr-card">
                    <div className="module-toolbar">
                      <h2>Menunggu verifikasi</h2>
                      <span className="muted small">{number(pending.length)} pengajuan</span>
                    </div>
                    {pending.length === 0 ? (
                      <EmptyNote>Tidak ada pengajuan yang menunggu verifikasi.</EmptyNote>
                    ) : (
                      <ul className="mgr-requests">
                        {pending.map((request) => (
                          <li key={request.id} className="mgr-request">
                            <div className="mgr-request-head">
                              <div>
                                <strong>{request.id}</strong>
                                <p className="muted small">
                                  {request.employee || "Pegawai tanpa nama"} · NRP {request.nrp || "—"} ·{" "}
                                  {request.unit || "Unit belum diisi"}
                                </p>
                              </div>
                              <span className="badge badge-menunggu">{statusOf(request).label}</span>
                            </div>
                            <p className="mgr-request-meta">
                              {REQUEST_LABEL[request.type] || request.type} · {request.from} s.d. {request.to}
                              {request.created ? ` · diajukan ${request.created}` : ""}
                            </p>
                            <p>{request.reason}</p>
                            {request.file && <p className="muted small">Lampiran: {request.file}</p>}
                            <div className="mgr-decision">
                              <label className="mgr-note">
                                <span>Catatan verifikasi (opsional)</span>
                                <input
                                  type="text"
                                  value={notes[request.id] || ""}
                                  maxLength={200}
                                  onChange={(event) =>
                                    setNotes((prev) => ({ ...prev, [request.id]: event.target.value }))
                                  }
                                  placeholder="mis. surat dokter lengkap"
                                />
                              </label>
                              <div className="mgr-decision-actions">
                                <button
                                  type="button"
                                  className="btn btn-gold"
                                  disabled={!canVerify || busy === `${request.id}:disetujui`}
                                  onClick={() => decide(request.id, "disetujui")}
                                >
                                  Setujui
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-outline-dark"
                                  disabled={!canVerify || busy === `${request.id}:ditolak`}
                                  onClick={() => decide(request.id, "ditolak")}
                                >
                                  Tolak
                                </button>
                              </div>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="card mgr-card">
                    <div className="module-toolbar">
                      <h2>Riwayat keputusan</h2>
                      <span className="muted small">{number(decided.length)} pengajuan</span>
                    </div>
                    {decided.length === 0 ? (
                      <EmptyNote>Belum ada pengajuan yang diputuskan.</EmptyNote>
                    ) : (
                      <ul className="mgr-requests">
                        {decided.map((request) => (
                          <li key={request.id} className="mgr-request">
                            <div className="mgr-request-head">
                              <div>
                                <strong>{request.id}</strong>
                                <p className="muted small">
                                  {request.employee || "Pegawai tanpa nama"} · NRP {request.nrp || "—"} ·{" "}
                                  {request.unit || "Unit belum diisi"}
                                </p>
                              </div>
                              <span className={`badge ${statusOf(request).className}`}>{statusOf(request).label}</span>
                            </div>
                            <p className="mgr-request-meta">
                              {REQUEST_LABEL[request.type] || request.type} · {request.from} s.d. {request.to}
                              {request.reviewed ? ` · diputuskan ${request.reviewed}` : ""}
                            </p>
                            <p>{request.reason}</p>
                            {request.note && <p className="muted small">Catatan: {request.note}</p>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </section>
    </>
  );
}
