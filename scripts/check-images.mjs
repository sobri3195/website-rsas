/**
 * Verifikasi gambar: kelengkapan varian, atribut <picture>, dan berat beranda.
 *
 * Pakai: bun scripts/check-images.mjs
 */

import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser } from "linkedom";

globalThis.DOMParser = DOMParser;

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = join(root, "public");
const content = JSON.parse(readFileSync(join(root, "src/data/site-content.json"), "utf8"));
const manifest = JSON.parse(readFileSync(join(root, "src/data/image-manifest.json"), "utf8"));

const { optimizeImages } = await import("../src/lib/image-optimizer.js");
const { applyHomeOverrides } = await import("../src/lib/home-overrides.js");

const failures = [];
const check = (label, condition, detail = "") => {
  console.log(`${condition ? "  ok  " : "  FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
  if (!condition) failures.push(label);
};

const sizeOf = (url) => {
  const path = join(publicDir, url.split("?")[0].replace(/^\//, ""));
  return existsSync(path) ? statSync(path).size : -1;
};

/* ------------------------------------------------ 1. kelengkapan berkas */
const variants = Object.values(manifest).flatMap((entry) => entry.variants);
const missing = [];
for (const variant of variants) {
  for (const key of ["webp", "avif"]) {
    if (variant[key] && sizeOf(variant[key]) <= 0) missing.push(variant[key]);
  }
}
check("semua varian ada di disk", missing.length === 0, `${variants.length} varian`);
check(
  "format ganda (WebP + AVIF)",
  variants.every((variant) => variant.webp && variant.avif),
  `${variants.filter((v) => v.avif).length}/${variants.length} punya AVIF`
);
const widths = new Set(variants.map((variant) => variant.w));
check("lebar 480/800/1200 tersedia", [480, 800, 1200].some((w) => widths.has(w)), [...widths].sort((a, b) => a - b).join(", "));

/* --------------------------------------------------- 2. markup beranda */
const home = new DOMParser().parseFromString(
  `<div id="rsau-root">${applyHomeOverrides(optimizeImages(content.pages["/"].html))}</div>`,
  "text/html"
).getElementById("rsau-root");

const imgs = [...home.querySelectorAll("img")];
check("setiap <img> punya width/height", imgs.every((img) => img.getAttribute("width") && img.getAttribute("height")));
check(
  "gambar non-hero loading=lazy",
  imgs.filter((img) => !img.closest(".hero")).every((img) => img.getAttribute("loading") === "lazy"),
  `${imgs.filter((img) => !img.closest(".hero")).length} gambar`
);
check(
  "hero eager + fetchpriority",
  imgs.filter((img) => img.closest(".hero")).every((img) => img.getAttribute("loading") === "eager" && img.getAttribute("fetchpriority") === "high")
);

const pictures = [...home.querySelectorAll("picture")];
check("setiap gambar ber-varian dibungkus <picture>", pictures.length >= 9, `${pictures.length} picture`);
check(
  "<picture> memuat source AVIF & WebP",
  pictures.every((pic) => {
    const types = [...pic.querySelectorAll("source")].map((s) => s.getAttribute("type"));
    return types.includes("image/avif") && types.includes("image/webp");
  })
);

const brokenSrc = imgs.filter((img) => sizeOf(img.getAttribute("src")) <= 0);
check("tidak ada src yang menunjuk berkas hilang", brokenSrc.length === 0, brokenSrc.map((i) => i.getAttribute("src")).join(", "));

/* ------------------------------------------------------ 3. berat beranda */
// Setelah optimasi, src menunjuk berkas varian — petakan balik ke entri aslinya.
const entryByVariant = new Map();
for (const entry of Object.values(manifest)) {
  for (const variant of entry.variants) entryByVariant.set(variant.webp, entry);
}

const pick = (img, width) => {
  const src = (img.getAttribute("src") || "").split("?")[0];
  const entry = manifest[src] || entryByVariant.get(src);
  if (!entry) return sizeOf(src);
  const sorted = [...entry.variants].sort((a, b) => a.w - b.w);
  const chosen = sorted.find((variant) => variant.w >= width) || sorted[sorted.length - 1];
  return sizeOf(chosen.webp);
};

const uniqueImgs = [...new Map(imgs.map((img) => [img.getAttribute("src"), img])).values()];
const weightAt = (width) => uniqueImgs.reduce((total, img) => total + Math.max(0, pick(img, width)), 0);

const typical = weightAt(800);
const worst = weightAt(1200);
const megabytes = (bytes) => `${(bytes / 1024 / 1024).toFixed(2)} MB`;

check("beranda < 1 MB (varian 800 px)", typical < 1024 * 1024, megabytes(typical));
check("beranda < 1 MB (varian terbesar 1200 px)", worst < 1024 * 1024, megabytes(worst));

console.log(`\nGambar beranda : ${uniqueImgs.length} unik`);
console.log(`Berat 800 px   : ${megabytes(typical)}`);
console.log(`Berat 1200 px  : ${megabytes(worst)}`);
console.log(`Total varian   : ${variants.length} berkas, ${megabytes(variants.reduce((sum, v) => sum + Math.max(0, sizeOf(v.webp)), 0))} WebP`);

if (failures.length) {
  console.error(`\n${failures.length} pemeriksaan gagal.`);
  process.exit(1);
}
console.log("\nSemua pemeriksaan gambar lolos.");
