/**
 * Agregasi data manajerial dari tabel Neon (IKP, SKM, SIGAT).
 *
 * Fungsi di sini murni (tanpa akses jaringan) supaya mudah diuji dan dipakai
 * ulang oleh layar /manajerial serta ekspor CSV/PDF.
 */

import { IKP_GRADES, IKP_TYPES, qualityClass } from "../data/quality-seed.js";
import { localDate } from "./local-date.js";

export const GRADE_ORDER = ["merah", "kuning", "hijau", "biru"];

export const monthKey = (value) => String(value || "").slice(0, 7);

/**
 * Bulan berjalan menurut kalender lokal (WIB di perangkat RS).
 * `toISOString()` memakai UTC: pada tanggal 1 pukul 00:00–06:59 WIB nilainya
 * masih bulan sebelumnya, sehingga jendela IKM/SKM dan periode IKP bergeser
 * satu bulan. `monthKey` cukup memotong string tanggal dan tidak terpengaruh.
 */
export const currentMonth = (date = new Date()) => localDate(date).slice(0, 7);

/**
 * Geser kunci bulan "2026-11" sebanyak delta bulan (boleh negatif).
 *
 * Aritmetika bilangan bulat, tanpa `Date`/`toISOString`: kunci bulan sudah
 * bebas zona waktu, jadi tidak perlu (dan tidak boleh) melewati UTC. Dengan
 * `Date.UTC` + `toISOString` hasilnya kebetulan sama, tetapi menyisakan satu
 * jalur UTC yang mudah dipakai ulang secara keliru untuk tanggal berjalan.
 */
export function shiftMonth(key, delta) {
  const [year, month] = String(key || currentMonth())
    .split("-")
    .map(Number);
  const index = year * 12 + (month || 1) - 1 + Number(delta || 0);
  const shiftedYear = Math.floor(index / 12);
  const shiftedMonth = (((index % 12) + 12) % 12) + 1;
  return `${shiftedYear}-${String(shiftedMonth).padStart(2, "0")}`;
}

/** Daftar kunci bulan inklusif dari `from` sampai `to`. */
export function monthList(from, to) {
  if (!from || !to) return [];
  const list = [];
  let cursor = from;
  for (let guard = 0; guard < 60 && cursor <= to; guard += 1) {
    list.push(cursor);
    cursor = shiftMonth(cursor, 1);
  }
  return list;
}

export function monthLabel(key) {
  if (!key) return "";
  const date = new Date(`${key}-01T00:00:00Z`);
  return date.toLocaleDateString("id-ID", { month: "short", year: "numeric", timeZone: "UTC" });
}

const inMonths = (date, from, to) => {
  const key = monthKey(date);
  return Boolean(key) && (!from || key >= from) && (!to || key <= to);
};

const mean = (values) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0);

const round = (value, digits = 1) => Number(Number(value || 0).toFixed(digits));

/* ---------------------------------------------------------------- IKP */

/**
 * Tren IKP: deret per bulan (ditumpuk per grading), rekap per unit, per jenis,
 * dan distribusi grading pada rentang periode terpilih.
 */
export function ikpTrends(reports = [], { from = "", to = "", unit = "semua" } = {}) {
  const rows = reports.filter(
    (report) => inMonths(report.date, from, to) && (unit === "semua" || report.unit === unit)
  );

  const months = monthList(from, to);
  const series = months.map((key) => {
    const group = rows.filter((report) => monthKey(report.date) === key);
    const byGrade = Object.fromEntries(
      GRADE_ORDER.map((grade) => [grade, group.filter((report) => report.grade === grade).length])
    );
    return { key, label: monthLabel(key), total: group.length, byGrade };
  });

  const units = [...new Set(rows.map((report) => report.unit))].sort((a, b) => a.localeCompare(b, "id"));
  const byUnit = units.map((name) => {
    const group = rows.filter((report) => report.unit === name);
    const counts = Object.fromEntries(
      GRADE_ORDER.map((grade) => [grade, group.filter((report) => report.grade === grade).length])
    );
    const done = group.filter((report) => report.status === "selesai").length;
    return {
      unit: name,
      total: group.length,
      ...counts,
      priority: counts.merah + counts.kuning,
      done,
      redShare: group.length ? round((counts.merah / group.length) * 100) : 0,
    };
  });

  const typeCounts = IKP_TYPES.map((type) => ({
    id: type.id,
    label: type.label.split(" — ")[0],
    full: type.label,
    total: rows.filter((report) => report.type === type.id).length,
  }))
    .filter((type) => type.total > 0)
    .sort((a, b) => b.total - a.total);

  const byGrade = GRADE_ORDER.map((grade) => ({
    grade,
    label: IKP_GRADES[grade].label,
    total: rows.filter((report) => report.grade === grade).length,
  }));

  const busiest = [...byUnit].sort((a, b) => b.total - a.total)[0] || null;

  return {
    total: rows.length,
    series,
    byUnit,
    byType: typeCounts,
    byGrade,
    review: rows.filter((report) => report.status === "review").length,
    done: rows.filter((report) => report.status === "selesai").length,
    priority: rows.filter((report) => report.grade === "merah" || report.grade === "kuning").length,
    busiest,
  };
}

/* ---------------------------------------------------------------- SKM */

/**
 * Rekap SKM per unit dan periode: jumlah responden, IKM (0–100), kelas mutu,
 * rata-rata 9 unsur, tren bulanan, dan komentar terbaru.
 */
export function skmRecap(responses = [], { from = "", to = "", unit = "semua" } = {}) {
  const rows = responses.filter(
    (response) =>
      inMonths(response.date, from, to) && (unit === "semua" || response.unit === unit)
  );

  const unitNames = [...new Set(rows.map((response) => response.unit))].sort((a, b) => a.localeCompare(b, "id"));
  const byUnit = unitNames.map((id) => {
    const group = rows.filter((response) => response.unit === id);
    const ikm = round(mean(group.map((response) => Number(response.ikm) || 0)), 2);
    return {
      unit: id,
      label: group[0]?.unitLabel || id,
      respondents: group.length,
      ikm,
      quality: qualityClass(ikm),
    };
  });

  const ikm = round(mean(rows.map((response) => Number(response.ikm) || 0)), 2);

  const months = [...new Set(rows.map((response) => monthKey(response.date)))].sort();
  const byMonth = months.map((key) => {
    const group = rows.filter((response) => monthKey(response.date) === key);
    const value = round(mean(group.map((response) => Number(response.ikm) || 0)), 2);
    return { key, label: monthLabel(key), respondents: group.length, ikm: value, quality: qualityClass(value) };
  });

  const questionIds = [...new Set(rows.flatMap((response) => Object.keys(response.answers || {})))];
  const byQuestion = questionIds
    .map((id) => {
      const values = rows
        .map((response) => Number(response.answers?.[id]))
        .filter((value) => value >= 1 && value <= 4);
      const average = round(mean(values), 2);
      return { id, average, score: round(average * 25, 2), answered: values.length };
    })
    .sort((a, b) => a.id.localeCompare(b.id, "id"));

  const comments = rows
    .filter((response) => response.comment)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .slice(0, 8)
    .map((response) => ({ date: response.date, unit: response.unitLabel || response.unit, text: response.comment }));

  return {
    respondents: rows.length,
    ikm,
    quality: qualityClass(ikm),
    byUnit,
    byMonth,
    byQuestion,
    comments,
    units: [...new Set(responses.map((response) => response.unit))].sort(),
  };
}

/* ---------------------------------------------------------------- ekspor */

const csvCell = (value) => {
  const text = String(value ?? "");
  return /[";\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/** CSV dengan BOM + pemisah titik koma agar langsung rapi di Excel id-ID. */
export function toCsv(columns, rows) {
  const head = columns.map((column) => csvCell(column.label)).join(";");
  const body = rows.map((row) =>
    columns.map((column) => csvCell(typeof column.value === "function" ? column.value(row) : row[column.key])).join(";")
  );
  return `\ufeff${[head, ...body].join("\r\n")}\r\n`;
}
