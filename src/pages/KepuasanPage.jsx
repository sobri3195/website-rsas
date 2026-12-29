import { useEffect, useMemo, useState } from "react";
import ModuleTabs from "../components/ModuleTabs";
import { SKM_QUESTIONS, SKM_SCALE, UNITS } from "../data/quality-seed";
import { addResponse, ikmFromAnswers, loadPublicSkmStats, qualityClass } from "../lib/modules-store";
import { currentMonth, shiftMonth, monthLabel } from "../lib/manajerial";
import { localDate } from "../lib/local-date";
import { useBackendStatus } from "../lib/use-backend";
import DatabaseNotice from "../components/DatabaseNotice";

const emptyAnswers = () => Object.fromEntries(SKM_QUESTIONS.map((question) => [question.id, ""]));

export default function KepuasanPage() {
  const [answers, setAnswers] = useState(emptyAnswers);
  const [unit, setUnit] = useState("poliklinik");
  const [comment, setComment] = useState("");
  const [name, setName] = useState("");
  const [errors, setErrors] = useState({});
  const [monthlyStats, setMonthlyStats] = useState([]);
  const [loading, setLoading] = useState(true);
  const backend = useBackendStatus();
  const [saved, setSaved] = useState(null);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    let alive = true;
    loadPublicSkmStats().then((list) => {
      if (!alive) return;
      setMonthlyStats(list);
      setLoading(false);
    }).catch(() => { if (alive) setLoading(false); });
    return () => {
      alive = false;
    };
  }, []);

  // Pengunjung hanya menerima agregat bulanan dari server. Nama dan komentar
  // tidak ikut dikirimkan ke halaman survei.
  const recap = useMemo(() => {
    const from = shiftMonth(currentMonth(), -5);
    const to = currentMonth();
    const months = monthlyStats.filter((row) => row.month >= from && row.month <= to);
    const total = months.reduce((sum, row) => sum + Number(row.respondents || 0), 0);
    const ikm = total
      ? months.reduce((sum, row) => sum + Number(row.ikm || 0) * Number(row.respondents || 0), 0) / total
      : 0;
    const byQuestion = SKM_QUESTIONS.map((question) => {
      const answered = months.reduce((sum, row) => sum + Number(row.respondents || 0), 0);
      const score = months.reduce(
        (sum, row) => sum + Number(row[question.id] || 0) * Number(row.respondents || 0),
        0
      );
      return { id: question.id, answered, average: answered ? score / answered : 0 };
    });
    return {
      respondents: total,
      ikm,
      quality: qualityClass(ikm),
      byQuestion,
      byMonth: months.map((row) => ({
        key: row.month,
        label: monthLabel(row.month),
        ikm: Number(row.ikm || 0),
      })),
    };
  }, [monthlyStats]);

  const total = recap.respondents;
  const ikm = recap.ikm;
  const grade = recap.quality;
  const questionStats = useMemo(
    () => Object.fromEntries(recap.byQuestion.map((item) => [item.id, item])),
    [recap]
  );

  const handleSubmit = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    for (const question of SKM_QUESTIONS) {
      if (!answers[question.id]) nextErrors[question.id] = "Pilih salah satu nilai.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      document.getElementById(`skm-${SKM_QUESTIONS.find((q) => nextErrors[q.id]).id}`)?.focus();
      return;
    }

    const entry = {
      id: `skm-${Date.now()}`,
      date: localDate(),
      unit,
      unitLabel: UNITS.find((item) => item.id === unit)?.label || unit,
      name: name.trim(),
      comment: comment.trim(),
      answers: { ...answers },
      ikm: ikmFromAnswers(answers, SKM_QUESTIONS),
    };

    setSaved(null);
    setSaveError("");
    const result = await addResponse(entry);
    if (!result.ok) {
      // Formulir dibiarkan terisi: jawaban belum tersimpan di mana pun.
      setSaveError(result.error || "Jawaban belum tersimpan.");
      return;
    }
    setSaved(result.response || entry);
    setAnswers(emptyAnswers());
    setComment("");
    setName("");
    setErrors({});
  };

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <ModuleTabs path="/kepuasan" />
          <p className="kicker">SURVEI KEPUASAN MASYARAKAT</p>
          <h1>Nilai layanan yang Anda terima</h1>
          <p className="lead">
            Sembilan unsur Survei Kepuasan Masyarakat (PermenPANRB 14/2017). Jawaban Anda menjadi dasar perbaikan
            mutu layanan; identitas bersifat opsional.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <DatabaseNotice status={backend} loading={loading} />
          <div className="module-split">
          <form className="form-card" onSubmit={handleSubmit} noValidate>
            <fieldset>
              <legend>Profil responden</legend>
              <p className="muted small">
                Modul ini hanya untuk pegawai yang sudah masuk; jawaban terikat pada akun Anda.
              </p>
              <div className="field-row">
                <div className="field">
                  <label htmlFor="skm-unit">Unit layanan</label>
                  <select id="skm-unit" value={unit} onChange={(event) => setUnit(event.target.value)}>
                    {UNITS.filter((item) => item.id !== "semua").map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="skm-name">Nama (opsional)</label>
                  <input
                    id="skm-name"
                    type="text"
                    value={name}
                    autoComplete="name"
                    maxLength={60}
                    placeholder="Boleh dikosongkan"
                    onChange={(event) => setName(event.target.value)}
                  />
                </div>
              </div>
            </fieldset>

            <fieldset>
              <legend>Penilaian layanan</legend>
              <ol className="scale-list">
                {SKM_QUESTIONS.map((question) => (
                  <li key={question.id} className="scale-item">
                    <p className="scale-question" id={`skm-${question.id}`}>
                      {question.label}
                      <span className="muted small"> — {question.hint}</span>
                    </p>
                    <div className="scale-options" role="radiogroup" aria-labelledby={`skm-${question.id}`}>
                      {SKM_SCALE.map((option) => (
                        <label key={option.value} className={`scale-option ${answers[question.id] === option.value ? "is-checked" : ""}`}>
                          <input
                            type="radio"
                            name={question.id}
                            value={option.value}
                            checked={answers[question.id] === option.value}
                            onChange={() => {
                              setAnswers((prev) => ({ ...prev, [question.id]: option.value }));
                              setErrors((prev) => ({ ...prev, [question.id]: undefined }));
                            }}
                          />
                          <span>{option.label}</span>
                        </label>
                      ))}
                    </div>
                    {errors[question.id] && (
                      <p className="field-error" role="alert">
                        {errors[question.id]}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            </fieldset>

            <fieldset>
              <legend>Saran</legend>
              <div className="field">
                <label htmlFor="skm-comment">Masukan untuk rumah sakit (opsional)</label>
                <textarea
                  id="skm-comment"
                  rows={4}
                  maxLength={400}
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                  placeholder="Bagian mana yang perlu diperbaiki?"
                />
              </div>
            </fieldset>

            <div className="form-actions">
              <button type="submit" className="btn btn-gold">
                Kirim penilaian
              </button>
            </div>

            {saveError && (
              <div className="module-result module-error" role="alert">
                <p>
                  <strong>Jawaban belum tersimpan.</strong> {saveError}
                </p>
                <p className="muted small">
                  Isian masih ada di formulir ini. Periksa koneksi dan akun Anda, lalu kirim ulang.
                </p>
              </div>
            )}

            {saved && (
              <div className="module-result" role="status">
                <p>
                  Terima kasih. IKM jawaban Anda <strong>{saved.ikm.toFixed(2)}</strong> (
                  {qualityClass(saved.ikm).label}).
                </p>
                <p className="muted small">Tersimpan di Neon. Komentar hanya dapat dibaca oleh Tim Mutu.</p>
              </div>
            )}
          </form>

          <aside className="module-recap" aria-label="Rekap kepuasan">
            <div className="card">
              <p className="kpi-label">IKM 6 bulan terakhir</p>
              <p className="kpi-value">
                {total ? ikm.toFixed(2) : "—"}
                <span className="kpi-unit">/100</span>
              </p>
              {total > 0 && (
                <p className={`badge ${grade.code === "A" || grade.code === "B" ? "badge-ok" : "badge-menunggu"}`}>
                  Mutu {grade.code} · {grade.label}
                </p>
              )}
              {total > 0 && (
                <p className="muted small">
                {total} jawaban dalam agregat aman; bulan dengan kurang dari lima jawaban disembunyikan.
                </p>
              )}
              {total === 0 && (
                <p className="muted small">Belum ada jawaban tersimpan pada enam bulan terakhir.</p>
              )}

              {/* Tanpa jawaban, grafik per unsur tidak digambar: deretan 0,00
                  akan terbaca seolah responden menilai nol, bukan "belum ada data". */}
              {total > 0 && (
                <ul className="bar-list">
                  {SKM_QUESTIONS.map((question) => {
                    const stats = questionStats[question.id];
                    const value = stats && stats.answered > 0 ? stats.average : null;
                    return (
                      <li key={question.id}>
                        <div className="bar-head">
                          <span>{question.label}</span>
                          <strong>{value === null ? "—" : value.toFixed(2)}</strong>
                        </div>
                        <div className="bar-track">
                          <span
                            className="bar-fill"
                            style={{ width: value === null ? "0%" : `${(value / 4) * 100}%` }}
                          />
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              <p className="muted small">
                Skala 1–4. IKM = rata-rata unsur × 25. Mutu A ≥ 88,31 · B ≥ 76,61 · C ≥ 65,00.
              </p>
            </div>

            {recap.byMonth.length > 0 && (
              <div className="card">
                <p className="kpi-label">Tren IKM per bulan</p>
                <div className="spark spark-lg" aria-hidden="true">
                  {recap.byMonth.map((month) => (
                    <span key={month.key} style={{ height: `${Math.max(10, ((month.ikm - 60) / 40) * 100)}%` }} />
                  ))}
                </div>
                <p className="spark-labels">
                  {recap.byMonth.map((month) => (
                    <span key={month.key}>{month.label}</span>
                  ))}
                </p>
              </div>
            )}

            <div className="card">
              <p className="kpi-label">Privasi jawaban</p>
              <p className="muted small">
                Nama dan komentar tidak ditampilkan pada rekap. Jawaban mentah hanya dapat dibaca Tim Mutu.
              </p>
            </div>
          </aside>
          </div>
        </div>
      </section>
    </>
  );
}
