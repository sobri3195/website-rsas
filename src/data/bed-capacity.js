/**
 * Kapasitas tempat tidur rawat inap — satu-satunya sumber angka dan rincian
 * kelas untuk beranda, /profil, dan /kontak.
 *
 * Cukup ubah BED_CLASSES: total, teks ringkas "TT" maupun panjang "tempat
 * tidur", kartu KAPASITAS di beranda, dan kalimat kapasitas di /profil serta
 * /kontak ikut menyesuaikan. Jangan menulis angka kapasitas di berkas lain.
 */

export const BED_CLASSES = [
  { label: "Kelas 2 · Lt 5", beds: 32 },
  { label: "Kelas 1 · Lt 6", beds: 16 },
  { label: "Kelas 1 · Lt 7", beds: 11 },
  { label: "Kelas 1 · Lt 8", beds: 14 },
  { label: "VIP", beds: 4 },
  { label: "ICU", beds: 12 },
  { label: "NICU", beds: 3 },
  { label: "PICU", beds: 3 },
  { label: "Isolasi / HLIU", beds: 6 },
];

export const BED_TOTAL = BED_CLASSES.reduce((sum, item) => sum + item.beds, 0);

/** Bentuk teks yang dipakai kalimat naratif dan kartu statistik. */
export const BED_TOTAL_TEXT = `${BED_TOTAL} tempat tidur`;
export const BED_TOTAL_SHORT = `${BED_TOTAL} TT`;

/** Teks jumlah satu kelas, mis. 32 → "32 TT". */
export const bedClassText = (beds) => `${beds} TT`;

/**
 * Selaraskan kalimat kapasitas pada salinan HTML situs PHP.
 *
 * Angka lama sengaja tidak ditulis di sini: pola menangkap angka berapa pun,
 * sehingga ekspor ulang konten PHP tetap mengikuti BED_CLASSES. Hanya kalimat
 * kapasitas total yang disentuh; rincian per kelas tidak ikut berubah.
 */
export function replaceBedCapacityText(text) {
  if (!text) return text;
  return text
    // Tag markup (mis. <strong>) boleh berada di antara frasa dan angka.
    .replace(
      /(kapasitas awal\s+)((?:<[^>]*>\s*)*)\d+(\s+tempat tidur)/gi,
      `$1$2${BED_TOTAL}$3`
    )
    .replace(/(\d+)(\s+tempat tidur rawat inap)/gi, `${BED_TOTAL}$2`)
    .replace(/(kapasitas(?:\s+awal)?\s+)\d+(\s*TT)\b/gi, `$1${BED_TOTAL}$2`);
}

/** Versi HTML dari replaceBedCapacityText, dipakai /profil dan /kontak. */
export function applyBedCapacity(html) {
  return replaceBedCapacityText(html);
}
