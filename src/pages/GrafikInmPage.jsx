import ModuleTabs from "../components/ModuleTabs";
import { INM_INDICATORS, INM_MONTHS } from "../data/inm-2026";

const chart = { left: 36, right: 466, top: 16, bottom: 112 };
const xFor = (index) => chart.left + (index / (INM_MONTHS.length - 1)) * (chart.right - chart.left);
const yFor = (value) => chart.bottom - (value / 100) * (chart.bottom - chart.top);

function statusFor(indicator) {
  const latest = indicator.values.filter((value) => value !== null).at(-1);
  if (latest === undefined) return "N/A";
  return indicator.target === 0
    ? latest === 0 ? "Tercapai" : "Belum tercapai"
    : latest >= indicator.target ? "Tercapai" : "Belum tercapai";
}

function IndicatorChart({ indicator }) {
  const segments = [];
  indicator.values.forEach((value, index) => {
    if (value === null) {
      if (segments.at(-1)?.length) segments.push([]);
      return;
    }
    if (!segments.length) segments.push([]);
    segments.at(-1).push({ x: xFor(index), y: yFor(value), value, index });
  });

  const latest = indicator.values.filter((value) => value !== null).at(-1);
  const status = statusFor(indicator);
  const statusClass = status === "Tercapai" ? "is-achieved" : status === "N/A" ? "is-empty" : "is-below";

  return (
    <article className="inm-card">
      <div className="inm-card-head">
        <div className="inm-name-wrap">
          <span className="inm-number">{String(indicator.id).padStart(2, "0")}</span>
          <h2>{indicator.name}</h2>
        </div>
        <span className={`inm-status ${statusClass}`}>{status}</span>
      </div>
      <div className="inm-chart-meta">
        <span>Standar <strong>{indicator.targetLabel}</strong></span>
        <span>{latest === undefined ? "Capaian —" : `Terbaru ${latest}%`}</span>
      </div>
      <div className="inm-chart-scroll">
        <svg className="inm-chart" viewBox="0 0 480 148" role="img" aria-label={`Grafik ${indicator.name}, standar ${indicator.targetLabel}`}>
          {[0, 50, 100].map((value) => (
            <g key={value}>
              <line x1={chart.left} x2={chart.right} y1={yFor(value)} y2={yFor(value)} className="inm-gridline" />
              <text x="27" y={yFor(value) + 4} textAnchor="end" className="inm-axis-label">{value}%</text>
            </g>
          ))}
          <line x1={chart.left} x2={chart.right} y1={yFor(indicator.target)} y2={yFor(indicator.target)} className="inm-target-line" />
          {segments.filter((segment) => segment.length > 1).map((segment) => (
            <polyline key={segment[0].index} points={segment.map((point) => `${point.x},${point.y}`).join(" ")} className="inm-series-line" />
          ))}
          {segments.flat().map((point) => (
            <g key={point.index}>
              <circle cx={point.x} cy={point.y} r="4.5" className="inm-point" />
              <text x={point.x} y={Math.max(12, point.y - 10)} textAnchor="middle" className="inm-value-label">{point.value}%</text>
            </g>
          ))}
          {INM_MONTHS.map((month, index) => (
            <g key={month}>
              <text x={xFor(index)} y="137" textAnchor="middle" className="inm-month-label">{month}</text>
              {indicator.values[index] === null && <text x={xFor(index)} y="128" textAnchor="middle" className="inm-na-label">—</text>}
            </g>
          ))}
        </svg>
      </div>
    </article>
  );
}

export default function GrafikInmPage() {
  return (
    <>
      <section className="page-hero">
        <div className="container">
          <ModuleTabs path="/grafik-inm" />
          <p className="kicker">INDIKATOR NASIONAL MUTU · 2026</p>
          <h1>Tabel dan grafik INM</h1>
          <p className="lead">Capaian 13 indikator mutu RS Prof. dr. Abdulrachman Saleh, Juli–November 2026.</p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="inm-table-scroll" role="region" aria-label="Tabel Indikator Nasional Mutu Juli sampai November 2026" tabIndex="0">
            <table className="inm-table">
              <caption>Indikator Nasional Mutu RSAU Prof. dr. Abdulrachman Saleh · 2026</caption>
              <thead>
                <tr>
                  <th scope="col">No</th>
                  <th scope="col">Indikator</th>
                  <th scope="col">Standar</th>
                  {INM_MONTHS.map((month) => <th key={month} scope="col">{month}</th>)}
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {INM_INDICATORS.map((indicator) => {
                  const status = statusFor(indicator);
                  return (
                    <tr key={indicator.id}>
                      <th scope="row">{indicator.id}</th>
                      <td className="inm-indicator-name">{indicator.name}</td>
                      <td className="inm-numeric">{indicator.targetLabel}</td>
                      {indicator.values.map((value, index) => (
                        <td className="inm-numeric" key={`${indicator.id}-${INM_MONTHS[index]}`}>
                          {value === null ? "N/A" : `${value}%`}
                        </td>
                      ))}
                      <td>
                        <span className={`inm-status ${status === "Tercapai" ? "is-achieved" : status === "N/A" ? "is-empty" : "is-below"}`}>
                          {status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="inm-note"><strong>Catatan:</strong> N/A menandakan data belum tersedia pada periode tersebut.</p>

          <div className="inm-section-heading inm-trends-heading">
            <div>
              <p className="kicker">GRAFIK CAPAIAN</p>
              <h2>Tren setiap indikator</h2>
            </div>
            <p><span className="inm-legend-line" /> Garis putus-putus menunjukkan standar</p>
          </div>
          <div className="inm-grid">
            {INM_INDICATORS.map((indicator) => <IndicatorChart key={indicator.id} indicator={indicator} />)}
          </div>
        </div>
      </section>
    </>
  );
}
