/**
 * Ekspor konten situs PHP (RSAU — /public) menjadi bundel JSON untuk aplikasi React.
 *
 * Skrip ini HANYA untuk menyegarkan snapshot konten dari sumber PHP-nya; situs
 * React tidak bergantung pada server PHP saat runtime. Butuh root proyek yang
 * memuat `dev-server.php` + folder `public/` situs PHP; tanpa itu skrip tidak
 * bisa dijalankan dan `src/data/site-content.json` tetap dipakai apa adanya.
 *
 * Snapshot terakhir: 17 Nov 2026 (lihat `generatedAt` di site-content.json).
 *
 * Skrip mengambil HTML hasil render tiap halaman publik, memisahkan <main> dari
 * header/footer, membuang skrip inline ke daftar terpisah (agar bisa dieksekusi
 * ulang setelah navigasi klien), dan menghapus origin absolut supaya aset/tautan
 * menjadi root-relative. Cuplikan /api/* tidak lagi dikumpulkan (front-end tidak
 * memanggilnya).
 *
 * Pakai:
 *   php -d max_input_vars=20000 -S 127.0.0.1:8099 dev-server.php   # dari root proyek
 *   node website-rsas-v2/scripts/export-content.mjs http://127.0.0.1:8099
 */

import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ORIGIN = (process.argv[2] || "http://127.0.0.1:8099").replace(/\/+$/, "");
const ABSOLUTE_HOST = "https://rsau-abdulrachman.id";

const STATIC_ROUTES = [
  "/",
  "/profil",
  "/layanan",
  "/status-layanan",
  "/dokter",
  "/jadwal-dokter",
  "/tarif",
  "/estimasi-biaya",
  "/berita",
  "/galeri",
  "/edukasi",
  "/estimasi-biaya",
  "/mutu",
  "/mutu/informasi",
  "/karier",
  "/unduhan",
  "/newsletter/berhenti",
  "/kontak",
  "/daftar",
  "/tiket",
  "/reschedule",
  "/riwayat",
  "/promo",
  "/pengaduan",
  "/edukasi",
  "/cari",
];

const DETAIL_PREFIXES = ["/layanan/", "/dokter/", "/berita/", "/promo/", "/edukasi/"];

const ENTITY = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
};

const decode = (s) =>
  String(s).replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (m) => ENTITY[m] ?? m);

const stripOrigin = (html) =>
  html.split(ABSOLUTE_HOST).join("").split(ORIGIN).join("");

function extract(html, tag) {
  const re = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i");
  const m = html.match(re);
  return m ? m[1] : null;
}

/** Elemen lengkap termasuk tag pembuka/penutup — dipakai untuk header & footer. */
function extractOuter(html, tag) {
  const re = new RegExp(`<${tag}\\b[^>]*>[\\s\\S]*?<\\/${tag}>`, "i");
  const m = html.match(re);
  return m ? m[0] : "";
}

function extractAttr(html, tag, attr) {
  const re = new RegExp(`<${tag}\\b[^>]*\\b${attr}="([^"]*)"`, "i");
  const m = html.match(re);
  return m ? m[1] : "";
}

/** Nilai <meta name="description"> — bukan meta pertama (viewport). */
function metaDescription(html) {
  const m = html.match(/<meta\s+name="description"\s+content="([^"]*)"/i);
  return m ? decode(m[1]).trim() : "";
}

/** Pisahkan <script> inline dari markup, karena innerHTML tidak mengeksekusinya. */
function splitScripts(html) {
  const scripts = [];
  const clean = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi, (_, attrs, code) => {
    const src = /src="([^"]+)"/i.exec(attrs);
    if (src) {
      scripts.push({ src: src[1] });
    } else if (code.trim()) {
      scripts.push({ code: code.trim() });
    }
    return "";
  });
  return { html: clean, scripts };
}

async function get(path) {
  const res = await fetch(ORIGIN + path, { redirect: "follow" });
  return { status: res.status, html: await res.text() };
}

function collectLinks(html, prefix) {
  const out = new Set();
  const re = /href="([^"#?]+)"/g;
  let m;
  while ((m = re.exec(html))) {
    const href = m[1].replace(ABSOLUTE_HOST, "").replace(ORIGIN, "");
    if (!href.startsWith(prefix)) continue;
    const rest = href.slice(prefix.length);
    if (!rest || rest.includes("/")) continue;
    out.add(href);
  }
  return out;
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outFile = resolve(root, "src/data/site-content.json");

const pages = {};
const layout = {};
const failures = [];

async function capture(path) {
  const { status, html } = await get(path);
  if (status >= 400) {
    failures.push({ path, status });
    return null;
  }

  const rawMain = extract(html, "main");
  if (!rawMain) {
    failures.push({ path, status, reason: "no <main>" });
    return null;
  }

  const { html: mainHtml, scripts } = splitScripts(stripOrigin(rawMain));

  return {
    path,
    title: decode(extract(html, "title") || "").trim(),
    description: metaDescription(html),
    html: mainHtml.replace(/<input[^>]*name="_csrf"[^>]*>/gi, "").trim(),
    scripts,
    bodyClass: extractAttr(html, "body", "class"),
  };
}

console.log(`Mengekspor dari ${ORIGIN} …`);

// Header & footer diambil sekali dari beranda; markup-nya konstan di semua halaman.
const home = await get("/");
layout.header = stripOrigin(extractOuter(home.html, "header")).trim();
layout.footer = stripOrigin(extractOuter(home.html, "footer")).replace(
  /<input[^>]*name="_csrf"[^>]*>/gi,
  ""
).trim();
layout.description = metaDescription(home.html);

const seen = new Set();
const queue = [...STATIC_ROUTES];

while (queue.length) {
  const path = queue.shift();
  if (seen.has(path)) continue;
  seen.add(path);

  const page = await capture(path);
  if (!page) continue;
  pages[path] = page;
  process.stdout.write(`  ok ${path}\n`);

  for (const prefix of DETAIL_PREFIXES) {
    if (path === prefix.slice(0, -1)) {
      for (const link of collectLinks(page.html, prefix)) {
        if (!seen.has(link)) queue.push(link);
      }
    }
  }
}

// Cuplikan /api/* TIDAK lagi dikumpulkan: endpoint live warisan PHP
// (status-layanan, antrian, slot) melayani data beku 17 Nov 2026 dan sudah
// dihapus dari front-end.
await mkdir(dirname(outFile), { recursive: true });
await writeFile(
  outFile,
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      source: ABSOLUTE_HOST,
      layout,
      pages,
    },
    null,
    0
  )
);

console.log(`\n${Object.keys(pages).length} halaman → ${outFile}`);
if (failures.length) {
  console.log("Gagal:");
  for (const f of failures) console.log("  ", JSON.stringify(f));
}
