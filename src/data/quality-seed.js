/**
 * Data acuan modul Mutu, IKP, dan Kepuasan.
 *
 * Sebagian angka di sini masih data contoh deterministik (mis. deret indikator
 * mutu). Jawaban SKM, laporan IKP, dan pengajuan SIGAT dibaca dari database
 * Neon; rekap SKM sengaja tidak lagi memakai angka contoh supaya angka
 * responden dan IKM sama dengan /manajerial.
 */

export const PERIODS = ["Jun", "Jul", "Agu", "Sep", "Okt", "Nov"];

/**
 * Satu-satunya daftar unit untuk modul Mutu, IKP, dan Kepuasan.
 * `label` adalah teks yang disimpan di database (unit laporan IKP dan
 * unitLabel jawaban SKM), jadi jangan mengubah label tanpa migrasi data.
 */
export const UNITS = [
  { id: "semua", label: "Seluruh unit" },
  { id: "igd", label: "IGD" },
  { id: "ranap", label: "Rawat Inap" },
  { id: "poliklinik", label: "Poliklinik" },
  { id: "radiologi", label: "Radiologi" },
  { id: "laboratorium", label: "Laboratorium" },
  { id: "farmasi", label: "Farmasi" },
  { id: "kamar-operasi", label: "Kamar Operasi" },
  { id: "lainnya", label: "Lainnya" },
];

/** Unit yang bisa dipilih untuk data baru (tanpa opsi agregat "semua"). */
export const UNIT_LABELS = UNITS.filter((item) => item.id !== "semua").map((item) => item.label);

/** Selisih kecil per unit supaya filter unit terasa nyata (data contoh). */
const UNIT_OFFSET = {
  semua: 0,
  igd: -2.4,
  ranap: 1.8,
  poliklinik: 0.9,
  radiologi: 0.4,
  laboratorium: -0.8,
  farmasi: 1.2,
  "kamar-operasi": -1.6,
  lainnya: 0,
};

export const MUTU_INDICATORS = [
  {
    id: "hand-hygiene",
    name: "Kepatuhan kebersihan tangan",
    target: 85,
    unit: "%",
    better: "high",
    series: [83.1, 84.6, 86.2, 85.4, 87.9, 88.6],
  },
  {
    id: "apd",
    name: "Kepatuhan penggunaan APD",
    target: 80,
    unit: "%",
    better: "high",
    series: [78.4, 80.2, 81.5, 79.8, 82.4, 83.1],
  },
  {
    id: "identifikasi",
    name: "Kepatuhan identifikasi pasien",
    target: 100,
    unit: "%",
    better: "high",
    series: [96.2, 97.1, 98.4, 97.6, 99.1, 99.4],
  },
  {
    id: "sc-tanggap",
    name: "Tanggap operasi SC emergensi ≤ 30 menit",
    target: 80,
    unit: "%",
    better: "high",
    series: [74.5, 76.8, 79.2, 81.4, 82.6, 84.2],
  },
  {
    id: "operasi-tertunda",
    name: "Penundaan operasi elektif",
    target: 5,
    unit: "%",
    better: "low",
    series: [7.2, 6.4, 5.8, 5.1, 4.6, 4.2],
  },
  {
    id: "lapor-insiden",
    name: "Kepatuhan pelaporan insiden ≤ 2×24 jam",
    target: 100,
    unit: "%",
    better: "high",
    series: [88.4, 90.6, 92.1, 94.8, 95.6, 97.2],
  },
  {
    id: "clinical-pathway",
    name: "Kepatuhan clinical pathway",
    target: 80,
    unit: "%",
    better: "high",
    series: [76.1, 77.4, 78.8, 80.2, 81.6, 82.4],
  },
  {
    id: "ikm",
    name: "Kepuasan pasien (IKM)",
    target: 76.61,
    unit: "",
    better: "high",
    decimals: 2,
    series: [78.4, 79.1, 80.6, 81.2, 82.4, 83.1],
  },
];

/** Capaian indikator untuk unit terpilih (offset tetap, bukan acak). */
export function indicatorSeries(indicator, unitId = "semua") {
  const offset = UNIT_OFFSET[unitId] ?? 0;
  const sign = indicator.better === "high" ? 1 : -1;
  return indicator.series.map((value) => {
    const adjusted = value + offset * sign * (indicator.unit === "" ? 1 : 0.6);
    const clamped = indicator.better === "high" ? Math.min(adjusted, 100) : Math.max(adjusted, 0);
    return indicator.decimals ? Number(clamped.toFixed(2)) : Number(clamped.toFixed(1));
  });
}

/** 9 unsur Survei Kepuasan Masyarakat (PermenPANRB 14/2017). */
export const SKM_QUESTIONS = [
  { id: "u1", label: "Persyaratan pelayanan", hint: "Kejelasan syarat administrasi yang diminta." },
  { id: "u2", label: "Prosedur pelayanan", hint: "Kemudahan alur dan antrean pendaftaran." },
  { id: "u3", label: "Waktu penyelesaian", hint: "Kecepatan layanan sesuai janji waktu." },
  { id: "u4", label: "Biaya / tarif", hint: "Kesesuaian biaya dengan tarif yang diumumkan." },
  { id: "u5", label: "Produk layanan", hint: "Mutu hasil pemeriksaan dan pengobatan." },
  { id: "u6", label: "Kompetensi petugas", hint: "Kemampuan dokter, perawat, dan petugas." },
  { id: "u7", label: "Perilaku petugas", hint: "Keramahan, kesopanan, dan responsivitas." },
  { id: "u8", label: "Penanganan pengaduan", hint: "Respon terhadap keluhan dan saran." },
  { id: "u9", label: "Sarana dan prasarana", hint: "Kebersihan, kenyamanan, dan fasilitas." },
];

export const SKM_SCALE = [
  { value: 4, label: "Sangat baik" },
  { value: 3, label: "Baik" },
  { value: 2, label: "Kurang baik" },
  { value: 1, label: "Tidak baik" },
];

/** Tingkat keparahan untuk matriks risiko IKP (dampak × probabilitas). */
export const IKP_TYPES = [
  { id: "ktd", label: "KTD — Kejadian Tidak Diharapkan" },
  { id: "knc", label: "KNC — Kejadian Nyaris Cedera" },
  { id: "ktc", label: "KTC — Kejadian Tidak Cedera" },
  { id: "kpc", label: "KPC — Kejadian Potensial Cedera" },
  { id: "sentinel", label: "Kejadian sentinel" },
];

export const IKP_IMPACT = [
  { value: 1, label: "1 — Tidak ada cedera" },
  { value: 2, label: "2 — Cedera ringan" },
  { value: 3, label: "3 — Cedera sedang" },
  { value: 4, label: "4 — Cedera berat" },
  { value: 5, label: "5 — Kematian" },
];

export const IKP_PROBABILITY = [
  { value: 1, label: "1 — Jarang" },
  { value: 2, label: "2 — Kadang" },
  { value: 3, label: "3 — Mungkin" },
  { value: 4, label: "4 — Sering" },
  { value: 5, label: "5 — Hampir pasti" },
];

export const IKP_GRADES = {
  merah: { label: "Merah", note: "Risiko tinggi — investigasi RCA dan tindak lanjut segera." },
  kuning: { label: "Kuning", note: "Risiko sedang — analisis akar masalah dalam 2 minggu." },
  hijau: { label: "Hijau", note: "Risiko rendah — perbaikan prosedur unit." },
  biru: { label: "Biru", note: "Risiko minimal — catat dan pantau tren." },
};

/** Kelas mutu pelayanan menurut PermenPANRB 14/2017 (IKM 0–100). */
export function qualityClass(ikm) {
  if (ikm >= 88.31) return { code: "A", label: "Sangat baik" };
  if (ikm >= 76.61) return { code: "B", label: "Baik" };
  if (ikm >= 65) return { code: "C", label: "Cukup" };
  return { code: "D", label: "Kurang" };
}

/** Grading dari matriks 5×5: skor = dampak × probabilitas. */
export function gradeFor(impact, probability) {
  const score = Number(impact) * Number(probability);
  if (score >= 15) return "merah";
  if (score >= 8) return "kuning";
  if (score >= 4) return "hijau";
  return "biru";
}

