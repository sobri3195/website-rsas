import { useEffect, useMemo, useState } from "react";
import ModuleTabs from "../components/ModuleTabs";
import {
  MUTU_INDICATORS,
  PERIODS,
  UNITS,
  indicatorSeries,
} from "../data/quality-seed";
import { loadPublicSkmStats } from "../lib/modules-store";
import { useBackendStatus } from "../lib/use-backend";
import DatabaseNotice from "../components/DatabaseNotice";

/** Kunci bulan untuk label PERIODS (Jun–Nov 2026), agar deret IKM DB sejajar. */
const MONTH_INDEX = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, Mei: 5, Jun: 6, Jul: 7, Agu: 8, Sep: 9, Okt: 10, Nov: 11, Des: 12 };
const PERIOD_MONTHS = PERIODS.map((label) => `2026-${String(MONTH_INDEX[label] || 1).padStart(2, "0")}`);

const format = (value, indicator) =>
  value === null || value === undefined
    ? "—"
    : indicator.decimals
      ? value.toFixed(2)
      : indicator.unit === "%"
        ? `${value.toFixed(1)}%`
        : value.toFixed(1);

function StatusBadge({ ok }) {
  if (ok === null) return <span className="badge badge-info">Belum ada data</span>;
  return <span className={`badge ${ok ? "badge-ok" : "badge-menunggu"}`}>{ok ? "Tercapai" : "Di bawah target"}</span>;
}

export default function MutuPage() {
  const [unit, setUnit] = useState("semua");
  const [skmStats, setSkmStats] = useState([]);
  const [loading, setLoading] = useState(true);
  const backend = useBackendStatus();

  // Hanya agregat SKM yang dibuka ke halaman publik; jawaban mentah dan IKP
  // mengandung data internal dan tidak dibaca dari rute publik ini.
  useEffect(() => {
    let alive = true;
    loadPublicSkmStats().then((stats) => {
      if (!alive) return;
      setSkmStats(stats);
      setLoading(false);
    }).catch(() => { if (alive) setLoading(false); });
    return () => {
      alive = false;
    };
  }, []);

  const ikmByMonth = useMemo(
    () => Object.fromEntries(skmStats.map((month) => [month.month, Number(month.ikm)])),
    [skmStats]
  );
  const skmRespondents = skmStats.reduce((sum, month) => sum + Number(month.respondents || 0), 0);

  const rows = useMemo(
    () =>
      MUTU_INDICATORS.map((indicator) => {
        // IKM dari jawaban tersimpan; bulan tanpa jawaban bernilai null (bukan 0).
        const series =
          indicator.id === "ikm"
            ? PERIOD_MONTHS.map((key) => ikmByMonth[key] ?? null)
            : indicatorSeries(indicator, unit);
        const filled = series.filter((value) => value !== null);
        const latest = filled.length ? filled[filled.length - 1] : null;
        const reached =
          latest === null
            ? null
            : indicator.better === "high"
              ? latest >= indicator.target
              : latest <= indicator.target;
        return { ...indicator, series, latest, reached };
      }),
    [unit, ikmByMonth]
  );

  const scored = rows.filter((row) => row.latest !== null);
  const achieved = scored.filter((row) => row.reached).length;
  const average = scored.length
    ? scored.reduce((total, row) => total + (row.latest / row.target) * 100, 0) / scored.length
    : 0;
  const ikm = rows.find((row) => row.id === "ikm");
  // "Menunggu review" = laporan DB berstatus review saja (bukan total),
  // tanpa data contoh — sama dengan hitungan /ikp dan /manajerial.

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <ModuleTabs path="/mutu" />
          <p className="kicker">MUTU &amp; KESELAMATAN PASIEN</p>
          <h1>Indikator mutu rumah sakit</h1>
          <p className="lead">
            Capaian indikator nasional dan indikator prioritas rumah sakit, dibandingkan target yang ditetapkan
            Komite Mutu untuk periode {PERIODS[0]}–{PERIODS[PERIODS.length - 1]} 2026.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <DatabaseNotice status={backend} loading={loading} />
          <div className="module-toolbar">
            <div className="field">
              <label htmlFor="mutu-unit">Unit</label>
              <select id="mutu-unit" value={unit} onChange={(event) => setUnit(event.target.value)}>
                {UNITS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>
            <p className="muted small">
              Periode: {PERIODS[0]}–{PERIODS[PERIODS.length - 1]} 2026 · {rows.length} indikator
            </p>
          </div>

          <div className="kpi-grid">
            <article className="kpi-card">
              <p className="kpi-label">Indikator tercapai</p>
              <p className="kpi-value">
                {achieved}
                <span className="kpi-unit">/{rows.length}</span>
              </p>
              <p className="kpi-note">
                {Math.round((achieved / (scored.length || 1)) * 100)}% dari {scored.length} indikator berdata
              </p>
            </article>
            <article className="kpi-card">
              <p className="kpi-label">Rata-rata capaian</p>
              <p className="kpi-value">{average.toFixed(1)}%</p>
              <p className="kpi-note">Terhadap target masing-masing indikator</p>
            </article>
            <article className="kpi-card">
              <p className="kpi-label">Kepuasan pasien</p>
              <p className="kpi-value">{ikm && ikm.latest !== null ? ikm.latest.toFixed(2) : "—"}</p>
              <p className="kpi-note">
                IKM · target {ikm ? ikm.target : "—"} · {skmRespondents} jawaban agregat
              </p>
            </article>
            <article className="kpi-card">
              <p className="kpi-label">Pelaporan insiden</p>
              <p className="kpi-value">Internal</p>
              <p className="kpi-note">
                Login pegawai diperlukan · <a href="/masuk?next=%2Fikp">Buka modul IKP</a>
              </p>
            </article>
          </div>

          <ul className="indicator-list">
            {rows.map((row) => {
              const fill = row.latest === null ? 0 : Math.min(100, row.latest);
              const targetLeft = Math.min(100, row.target);
              const max = Math.max(1, ...row.series.filter((value) => value !== null));
              return (
                <li key={row.id} className="indicator">
                  <div className="indicator-head">
                    <h2>{row.name}</h2>
                    <StatusBadge ok={row.reached} />
                  </div>
                  <div className="indicator-values">
                    <strong>{format(row.latest, row)}</strong>
                    <span className="muted">
                      target {format(row.target, row)} · {row.better === "high" ? "minimal" : "maksimal"}
                    </span>
                  </div>
                  <div
                    className={`indicator-bar ${row.reached ? "is-ok" : "is-warn"}`}
                    role="img"
                    aria-label={`Capaian ${format(row.latest, row)} dari target ${format(row.target, row)}`}
                  >
                    <span className="indicator-fill" style={{ width: `${fill}%` }} />
                    <span className="indicator-target" style={{ left: `${targetLeft}%` }} aria-hidden="true" />
                  </div>
                  <div className="spark" aria-hidden="true">
                    {row.series.map((value, index) => (
                      <span
                        key={PERIODS[index]}
                        style={{ height: value === null ? "8%" : `${Math.max(8, (value / max) * 100)}%` }}
                      />
                    ))}
                  </div>
                  <p className="spark-labels">
                    {PERIODS.map((period) => (
                      <span key={period}>{period}</span>
                    ))}
                  </p>
                </li>
              );
            })}
          </ul>

          <p className="muted small module-footnote">
            Angka IKM berasal dari agregat bulanan Neon (bulan dengan kurang dari lima jawaban disembunyikan).
            Indikator mutu lainnya masih data contoh untuk mengisi
            tampilan modul. Halaman informasi mutu publik tetap tersedia di{" "}
            <a href="/mutu/informasi">/mutu/informasi</a>.
          </p>
        </div>
      </section>
    </>
  );
}
