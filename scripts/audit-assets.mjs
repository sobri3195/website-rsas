/**
 * Audit kelengkapan salinan situs PHP.
 *
 * Memastikan setiap gambar, font, PDF, dan tautan internal pada 84 halaman
 * hasil salinan benar-benar dapat dilayani aplikasi Vite.
 *
 * Pakai: node scripts/audit-assets.mjs
 */

import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser } from "linkedom";
import { applyScheduleOverrides } from "../src/lib/schedule-overrides.js";

globalThis.DOMParser = DOMParser;

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const content = JSON.parse(readFileSync(join(root, "src/data/site-content.json"), "utf8"));
const publicDir = join(root, "public");

const routes = new Set(Object.keys(content.pages));

/** Rute PHP yang di aplikasi React dialihkan/diunduh di sisi klien. */
const LEGACY = [
  /^\/promo\/[^/]+\/klik$/,
  /^\/promo\/[^/]+\/bagikan\/[a-z]+$/,
  /^\/unduhan\/leaflet-zip$/,
  /^\/mutu$/,
];

/** Endpoint formulir (POST) — sengaja belum ada tanpa backend. */
const FORM_ENDPOINTS = new Set(["/daftar", "/pengaduan", "/newsletter", "/newsletter/berhenti", "/tiket/cari", "/reschedule"]);

function urls(html) {
  const found = new Set();
  const attrRe = /\b(?:href|src|action|poster)="([^"]+)"/g;
  const srcsetRe = /\bsrcset="([^"]+)"/g;
  let m;
  while ((m = attrRe.exec(html))) found.add(m[1]);
  while ((m = srcsetRe.exec(html))) {
    for (const part of m[1].split(",")) {
      const url = part.trim().split(/\s+/)[0];
      if (url) found.add(url);
    }
  }
  return found;
}

const isLocal = (u) => u.startsWith("/") && !u.startsWith("//");
const bare = (u) => decodeURI(u.split("#")[0].split("?")[0]);

function fileExists(path) {
  const full = join(publicDir, path);
  return existsSync(full) && statSync(full).isFile();
}

const missingFiles = new Map();
const gaps = new Map();
const forms = new Set();

const note = (map, key, where) => {
  if (!map.has(key)) map.set(key, new Set());
  map.get(key).add(where);
};

const pages = [
  ["layout:header", content.layout.header],
  ["layout:footer", content.layout.footer],
  // Halaman diperiksa setelah override lapisan React, sama seperti yang tampil.
  ...Object.entries(content.pages).map(([path, page]) => [path, applyScheduleOverrides(page.html, path)]),
];

for (const [where, html] of pages) {
  for (const raw of urls(html)) {
    if (!isLocal(raw)) continue;
    const path = bare(raw) || "/";

    if (path === "/" || routes.has(path.replace(/\/+$/, ""))) continue;
    if (FORM_ENDPOINTS.has(path)) { forms.add(path); continue; }
    if (LEGACY.some((re) => re.test(path))) continue;
    if (path.startsWith("/api/")) continue;

    // Berkas nyata (PDF, ZIP, gambar) — kehadirannya yang diperiksa.
    if (path.startsWith("/assets/") || extname(path)) {
      if (!fileExists(path)) note(missingFiles, path, where);
      continue;
    }

    note(gaps, path, where);
  }
}

/* url() di dalam CSS (font & gambar latar). */
const cssPath = join(publicDir, "assets/css/style.min.css");
if (existsSync(cssPath)) {
  const re = /url\(\s*['"]?([^'")]+)['"]?\s*\)/g;
  let m;
  const css = readFileSync(cssPath, "utf8");
  while ((m = re.exec(css))) {
    const ref = m[1];
    if (/^(data:|https?:)/.test(ref)) continue;
    const abs = ref.startsWith("/") ? ref : "/assets/css/" + ref.replace(/^\.\//, "");
    if (!fileExists(decodeURI(abs))) note(missingFiles, decodeURI(abs), "css:style.min.css");
  }
}

const report = (label, map) => {
  console.log(`${label}: ${map.size}`);
  for (const [key, where] of [...map].sort()) {
    console.log(`  ✗ ${key}  ← ${[...where].slice(0, 3).join(", ")}`);
  }
};

console.log(`Halaman terdaftar : ${routes.size}`);
report("Berkas hilang", missingFiles);
report("Tautan tanpa rute", gaps);
console.log(`Endpoint formulir (butuh backend): ${[...forms].sort().join(", ") || "-"}`);

if (missingFiles.size || gaps.length) process.exitCode = 1;
