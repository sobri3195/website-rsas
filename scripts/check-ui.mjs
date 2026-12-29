/**
 * Cek lapisan override tampilan tanpa membuka browser.
 *
 * Memastikan transform HTML berjalan sesuai tujuan:
 *   - beranda 8 section
 *   - hero berbasis manfaat + satu CTA utama
 *   - gambar memakai srcset WebP
 *   - kapasitas tempat tidur konsisten dengan satu sumber data (total kartu,
 *     rincian kelas, serta teks /profil dan /kontak)
 *
 * Pakai: bun scripts/check-ui.mjs
 */

import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser } from "linkedom";

globalThis.DOMParser = DOMParser;

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const content = JSON.parse(readFileSync(join(root, "src/data/site-content.json"), "utf8"));

const { optimizeImages } = await import("../src/lib/image-optimizer.js");
const { applyHomeOverrides } = await import("../src/lib/home-overrides.js");
const { applyContentFixes } = await import("../src/lib/content-fixes.js");
const { BED_CLASSES, BED_TOTAL, BED_TOTAL_TEXT, BED_TOTAL_SHORT } = await import(
  "../src/data/bed-capacity.js"
);

/** Parse potongan HTML dan kembalikan simpul pembungkusnya. */
const parse = (html) => {
  const doc = new DOMParser().parseFromString(`<div id="rsau-root">${html}</div>`, "text/html");
  return doc.getElementById("rsau-root");
};

const failures = [];
const check = (label, condition, detail = "") => {
  if (condition) {
    console.log(`  ok   ${label}${detail ? ` — ${detail}` : ""}`);
  } else {
    failures.push(label);
    console.log(`  FAIL ${label}${detail ? ` — ${detail}` : ""}`);
  }
};

/* ---------------------------------------------------------------- beranda */
const homeRaw = content.pages["/"].html;
const home = parse(applyHomeOverrides(optimizeImages(homeRaw)));

const sections = [...home.children].filter((node) => node.tagName === "SECTION");
const hero = home.querySelector("section.hero");

console.log("Beranda");
check("jumlah section", sections.length === 8, `${sections.length} section`);
check(
  "H1 berbasis manfaat",
  /IGD 24 jam/.test(hero?.querySelector("h1")?.textContent || ""),
  hero?.querySelector("h1")?.textContent?.replace(/\s+/g, " ").trim()
);
const btns = [...(hero?.querySelectorAll("a.btn") || [])];
check("dua CTA di hero", btns.length === 2, btns.map((b) => b.textContent.trim()).join(" + "));
check("CTA utama Daftar Online", btns[0]?.getAttribute("href") === "/daftar" && btns[0]?.classList.contains("btn-gold"));
check("CTA sekunder IGD", btns[1]?.getAttribute("href") === "tel:+6285286274337", btns[1]?.textContent.trim());
check("baris bahasa Inggris dihapus", !hero?.querySelector(".hero-lead-en"));

// Strip status dihapus dari beranda (angkanya snapshot beku 17 Nov 2026).
const strip = home.querySelector("aside.status-strip");
check("tidak ada strip status di beranda", !strip);
check("status tidak lagi di dalam hero", !hero?.querySelector(".chip-live"));

const manifest = JSON.parse(readFileSync(join(root, "src/data/image-manifest.json"), "utf8"));
const manifestNames = new Set(
  Object.keys(manifest).map((key) => key.split("/").pop().replace(/\.[a-z]+$/i, ""))
);
const hasVariants = (img) =>
  manifestNames.has((img.getAttribute("src") || "").split("/").pop().replace(/\.[a-z]+$/i, "").replace(/-\d+$/, ""));

const homeImgs = [...home.querySelectorAll("img")];
const withSrcset = homeImgs.filter((img) => (img.getAttribute("srcset") || "").includes("/opt/"));
const unoptimized = homeImgs.filter((img) => !(img.getAttribute("srcset") || "").includes("/opt/") && hasVariants(img));
check(
  "semua gambar bervarian memakai srcset",
  unoptimized.length === 0,
  `${withSrcset.length}/${homeImgs.length} (${unoptimized.map((img) => img.getAttribute("src")).join(", ") || "tidak ada yang terlewat"})`
);

const heroSource = home.querySelector('section.hero source[type="image/webp"]');
check("hero <source> ikut dioptimalkan", (heroSource?.getAttribute("srcset") || "").includes("/opt/"));

/* ------------------------------------------------ kapasitas tempat tidur */
// Tidak ada angka pembanding di sini: semua ekspektasi diturunkan dari
// src/data/bed-capacity.js, satu-satunya sumber kapasitas.
console.log("Kapasitas tempat tidur");

const classSum = BED_CLASSES.reduce((sum, item) => sum + item.beds, 0);
check(
  "BED_TOTAL = jumlah BED_CLASSES",
  BED_TOTAL === classSum,
  `${BED_TOTAL} TT dari ${classSum} TT`
);
const bedCard = [...home.querySelectorAll(".stat")].find((stat) =>
  /KAPASITAS/i.test(stat.querySelector(".kicker")?.textContent || "")
);
const bedSummary = bedCard?.querySelector(".bed-details summary");
const shownTotal = Number((bedSummary?.textContent || "").match(/(\d+)\s*TT/)?.[1]);
const bedRows = [...(bedCard?.querySelectorAll(".bed-list li") || [])].filter(
  (row) => !row.classList.contains("bed-total")
);
const detailRows = bedRows.map((row) => ({
  label: (row.querySelector("span")?.textContent || "").replace(/\s+/g, " ").trim(),
  beds: Number((row.querySelector("strong")?.textContent || "").match(/\d+/)?.[0] || 0),
}));
const detailSum = detailRows.reduce((sum, row) => sum + row.beds, 0);

check(
  "kartu KAPASITAS memuat rincian kelas",
  Boolean(bedCard && bedSummary) && bedRows.length > 0,
  `${bedRows.length} baris`
);
check(
  "rincian kartu sama dengan BED_CLASSES",
  detailRows.length === BED_CLASSES.length &&
    detailRows.every(
      (row, index) => row.label === BED_CLASSES[index].label && row.beds === BED_CLASSES[index].beds
    ),
  `${detailRows.length}/${BED_CLASSES.length} baris cocok`
);
check(
  `total kartu = ${BED_TOTAL} TT`,
  shownTotal === BED_TOTAL,
  `kartu ${Number.isFinite(shownTotal) ? shownTotal : "?"} TT, data ${BED_TOTAL} TT`
);
check(
  "ringkasan kartu memakai BED_TOTAL_SHORT",
  (bedSummary?.textContent || "").includes(BED_TOTAL_SHORT),
  bedSummary?.textContent?.replace(/\s+/g, " ").trim()
);
check(
  "total kartu = jumlah rincian kelas",
  Number.isFinite(shownTotal) && shownTotal === detailSum,
  `kartu ${Number.isFinite(shownTotal) ? shownTotal : "?"} TT, rincian ${detailSum} TT`
);

// Halaman diperiksa setelah lapisan override, sama seperti yang tampil di aplikasi.
const rendered = [
  ["/", home.innerHTML],
  ["layout:header", content.layout.header],
  ["layout:footer", content.layout.footer],
  ...Object.entries(content.pages)
    .filter(([path]) => path !== "/")
    .map(([path, page]) => [path, applyContentFixes(optimizeImages(page.html), path)]),
];
const staleBed = rendered
  .map(([path, html]) => [
    path,
    [...html.replace(/<[^>]+>/g, " ").matchAll(/(\d+)\s+tempat tidur/gi)].map((match) => Number(match[1])),
  ])
  .filter(([, totals]) => totals.some((total) => total !== BED_TOTAL));
check(
  "semua sebutan 'N tempat tidur' memakai total dari data bersama",
  staleBed.length === 0,
  staleBed.map(([path, totals]) => `${path}: ${[...new Set(totals)].join("/")}`).join(", ") || "tidak ditemukan"
);

for (const path of ["/profil", "/kontak"]) {
  const html = applyContentFixes(optimizeImages(content.pages[path].html), path);
  const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
  check(`${path} menyebut ${BED_TOTAL_TEXT}`, text.includes(BED_TOTAL_TEXT));
}

/* -------------------------------------------------------- halaman lain */
console.log("Halaman lain (/layanan)");
const layanan = parse(optimizeImages(content.pages["/layanan"].html));
const layananImgs = [...layanan.querySelectorAll("img")];
const layananOpt = layananImgs.filter((img) => (img.getAttribute("srcset") || "").includes("/opt/"));
check("gambar layanan pakai srcset", layananOpt.length >= 3, `${layananOpt.length}/${layananImgs.length}`);
check("loading dipasang", layananImgs.every((img) => img.getAttribute("loading") !== null));

console.log(`\nGambar beranda: ${homeImgs.length} total, ${withSrcset.length} punya varian WebP`);
console.log(
  `Section beranda: ${sections.length} (semula ${[...parse(homeRaw).children].filter((n) => n.tagName === "SECTION").length})`
);

if (failures.length) {
  console.error(`\n${failures.length} pemeriksaan gagal.`);
  process.exit(1);
}
console.log("\nSemua pemeriksaan lolos.");
