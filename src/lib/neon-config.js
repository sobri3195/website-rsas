/**
 * Konfigurasi Neon untuk pemesanan langsung dari browser.
 *
 * Ini SATU-SATUNYA sumber `neonConfigured`. Modul lain (neon.js) mengimpor
 * nilainya, tidak menghitung ulang — sebelumnya neon.js memakai `Boolean(KEY)`
 * sehingga KEY terisi + URL kosong dianggap tersambung dan fetch menuju
 * origin yang salah.
 *
 * - `VITE_NEON_URL`: base Data API, mis.
 *   `https://ep-xxx.apirest.<region>.aws.neon.tech/neondb`
 *   (aplikasi menambahkan `/rest/v1/...`). Lihat `neon data-api get`.
 * - Tidak ada kunci klien: Data API Neon Auth diautentikasi dengan JWT sesi
 *   (`Authorization: Bearer <jwt>`) dari Neon Auth. Tanpa URL Data API,
 *   aplikasi dianggap belum tersambung dan modul menampilkan status kosong.
 * - `NEON_AUTH_URL` diturunkan dari URL Data API (label host `.apirest.`
 *   → `.neonauth.`, akhiran `/auth`), atau `VITE_NEON_AUTH_URL` bila diisi.
 *   Catatan: jangan menamai variabel lokal `URL` — itu menutupi konstruktor
 *   global `URL` dan membuat penurunan alamat gagal.
 */

const DATA_API_URL = (import.meta.env.VITE_NEON_URL || "").trim().replace(/\/+$/, "");

function deriveAuthUrl(dataApiUrl) {
  const explicit = (import.meta.env.VITE_NEON_AUTH_URL || "").trim().replace(/\/+$/, "");
  if (explicit) return explicit;
  if (!dataApiUrl) return "";
  try {
    const parsed = new globalThis.URL(dataApiUrl);
    // Hanya turunkan bila host memang endpoint Data API Neon.
    if (!parsed.hostname.includes(".apirest.")) return "";
    parsed.hostname = parsed.hostname.replace(".apirest.", ".neonauth.");
    parsed.pathname = `${parsed.pathname.replace(/\/+$/, "")}/auth`;
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return "";
  }
}

export const NEON_URL = DATA_API_URL;
export const NEON_AUTH_URL = deriveAuthUrl(DATA_API_URL);

/** True hanya bila base URL Data API tersedia dan berbentuk http(s). */
export const neonConfigured = /^https?:\/\/\S+$/i.test(DATA_API_URL);

/**
 * True hanya bila base URL Neon Auth tersedia dan berbentuk http(s).
 * Bisa kosong walau `neonConfigured` true (mis. VITE_NEON_URL menunjuk ke
 * host tanpa label `.apirest.`) — pemanggil auth wajib memeriksa ini sebelum
 * fetch, supaya tidak memanggil path relatif ke origin aplikasi.
 */
export const neonAuthConfigured = /^https?:\/\/\S+$/i.test(NEON_AUTH_URL);
