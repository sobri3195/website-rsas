/**
 * Sumber konten aplikasi React.
 *
 * `site-content.json` dihasilkan oleh `scripts/export-content.mjs` dari situs PHP
 * (app/Views + data MySQL/SQLite). Setiap entri menyimpan HTML <main> halaman
 * apa adanya, sehingga seluruh isi situs PHP — teks, gambar, tabel, formulir —
 * tampil sama di sini.
 */

/**
 * Konten tidak lagi ikut bundel utama. `?url` membuat Vite mengirim
 * site-content.json sebagai aset terpisah, lalu `loadContent()` mengambilnya
 * sekali saat boot. Skrip prerender tidak melewati modul ini (JSON dibaca
 * langsung dari disk), jadi impor `?url` — yang hanya dikenal Vite — aman.
 */
import contentUrl from "../data/site-content.json?url";
let payload = { pages: {}, layout: {}, api: {} };
let index = null;

/** Layout dipakai App pada setiap render; objeknya stabil, isinya diisi saat konten siap. */
export const layout = { header: "", footer: "", description: "" };

function adopt(data) {
  payload = data || payload;
  const { header = "", footer = "", description = "" } = payload.layout || {};
  Object.assign(layout, { header, footer, description });
  index = null;
  return payload;
}

export function getContent() {
  return payload;
}

let ready = null;

/**
 * Simulasi kegagalan hanya untuk pengembangan: set
 * `sessionStorage.rsau_force_content_error = "1"` lalu muat ulang halaman.
 * Jangan pernah aktif di produksi (dibatasi `import.meta.env.DEV`).
 */
function forcedFailure() {
  if (!import.meta.env.DEV) return false;
  try {
    return sessionStorage.getItem("rsau_force_content_error") === "1";
  } catch {
    return false;
  }
}

/** Muat konten sekali; pemanggil berikutnya memakai promise yang sama. */
export function loadContent() {
  if (!ready) {
    // JSON dikirim apa adanya (bukan chunk JS) dan diurai dengan JSON.parse
    // bawaan browser: tidak ada 475 kB objek literal yang harus dievaluasi.
    const request = forcedFailure()
      ? Promise.reject(new Error("Konten situs: kegagalan disengaja (uji pengembangan)"))
      : fetch(contentUrl)
          .then((response) => {
            if (!response.ok) throw new Error(`Konten situs: HTTP ${response.status}`);
            return response.json();
          })
          .then(adopt);

    ready = request.catch((error) => {
      ready = null;
      throw error;
    });
  }
  return ready;
}

export function normalizePath(pathname) {
  let path = pathname || "/";
  try {
    path = decodeURI(path);
  } catch {
    /* path rusak — biarkan apa adanya */
  }
  path = path.replace(/\/+$/, "");
  return path === "" ? "/" : path;
}

export function findPage(pathname) {
  return payload.pages[normalizePath(pathname)] ?? null;
}

export function pageMeta(page) {
  return {
    title: page?.title || "RSAU Prof. dr. Abdulrachman Saleh",
    description: page?.description || layout.description || "",
  };
}

/* ---------------------------------------------------------------- pencarian */

const SECTION = [
  ["/layanan/", "Layanan"],
  ["/dokter/", "Dokter"],
  ["/berita/", "Berita"],
  ["/promo/", "Promo"],
];

function sectionOf(path) {
  for (const [prefix, label] of SECTION) {
    if (path.startsWith(prefix)) return label;
  }
  return "Halaman";
}

function plain(html) {
  return String(html)
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&[a-z#0-9]+;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function buildIndex() {
  const rows = Object.entries(payload.pages).map(([path, page]) => ({
    path,
    // Judul halaman berbentuk "Judul — RSAU…"; bagian kiri lebih berguna di hasil.
    title: plain(page.title).split(" — ")[0],
    section: sectionOf(path),
    // Seluruh teks halaman diindeks — potongan 4000 karakter pertama membuat
    // konten di bagian akhir halaman tidak pernah ditemukan pencarian.
    text: plain(page.html),
  }));
  // Jangan singgah indeks kosong bila konten belum siap; pencarian berikutnya
  // akan membangunnya lagi dari halaman yang sudah termuat.
  if (rows.length) index = rows;
  return rows;
}

/**
 * Pencarian sisi klien dengan bentuk respons yang sama seperti /api/cari PHP,
 * supaya overlay pencarian di header (main.js) tetap berfungsi.
 */
export function searchSite(query, limit = 8) {
  const q = String(query || "").trim().toLowerCase();
  if (q.length < 2) {
    return { ok: true, ready: true, q, total: 0, groups: [] };
  }

  const terms = q.split(/\s+/).filter(Boolean);
  const rows = (index || buildIndex())
    .map((row) => {
      const title = row.title.toLowerCase();
      let score = 0;
      for (const term of terms) {
        if (title.includes(term)) score += 10;
        else if (row.text.toLowerCase().includes(term)) score += 1;
        else return null;
      }
      return { ...row, score };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));

  const groups = [];
  for (const [key, label] of SECTION.concat([["", "Halaman"]])) {
    const items = rows
      .filter((r) => (key === "" ? r.section === "Halaman" : r.section === label))
      .slice(0, limit)
      .map((r) => ({ url: r.path, title: r.title, meta: r.section }));
    if (items.length) groups.push({ key: key.replace(/\//g, "") || "halaman", label, count: items.length, items });
  }

  return { ok: true, ready: true, q, total: rows.length, groups };
}

/**
 * main.js memanggil /api/cari untuk saran dan hasil cepat. Endpoint itu milik
 * backend PHP yang tidak ikut berjalan di aplikasi React ini, jadi permintaan
 * ke sana dilayani indeks lokal.
 */
export function installSearchShim() {
  if (typeof window === "undefined" || window.__rsauSearchShim) return;
  window.__rsauSearchShim = true;

  const original = window.fetch;
  window.fetch = function (input, init) {
    const url = typeof input === "string" ? input : input?.url || "";
    if (url.startsWith("/api/cari")) {
      const q = new URL(url, window.location.origin).searchParams.get("q") || "";
      // main.js dapat memanggil endpoint ini sebelum konten selesai dimuat.
      return loadContent().then(() => {
        const body = JSON.stringify(searchSite(q, 4));
        return new Response(body, { status: 200, headers: { "Content-Type": "application/json" } });
      });
    }
    return original.call(this, input, init);
  };
}
