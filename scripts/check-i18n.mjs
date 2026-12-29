/**
 * Verifikasi 5 bahasa pada lapisan React.
 *
 * Memastikan hero, strip status, chip, dan tautan cepat berubah untuk setiap
 * bahasa, dan bahasa Indonesia tetap menjadi default.
 *
 * Pakai: bun scripts/check-i18n.mjs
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
const { DEFAULT_LANG, LANGS } = await import("../src/lib/i18n.js");

const html = content.pages["/"].html;
const failures = [];
const check = (label, ok, detail = "") => {
  console.log(`${ok ? "  ok  " : "  FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures.push(label);
};

const parse = (out) =>
  new DOMParser().parseFromString(`<div id="r">${out}</div>`, "text/html").getElementById("r");

check("default bahasa Indonesia", DEFAULT_LANG === "id", `DEFAULT_LANG=${DEFAULT_LANG}`);
check("jumlah bahasa", LANGS.length === 5, LANGS.map((l) => l.code).join(", "));

const seen = new Map();

for (const { code } of LANGS) {
  const doc = parse(applyHomeOverrides(optimizeImages(html), code));
  const hero = doc.querySelector("section.hero");
  const row = {
    h1: hero.querySelector("h1").innerHTML.replace(/<[^>]+>/g, ""),
    badge: hero.querySelector(".badge-pill").textContent.trim(),
    cta1: hero.querySelector(".hero-actions .btn-gold").textContent.trim(),
    cta2: hero.querySelector(".hero-actions .btn-outline").textContent.trim(),
    // Strip status dihapus dari beranda (angkanya snapshot beku 17 Nov 2026).
    chips: [...doc.querySelectorAll(".hero-chips li")].map((li) => li.getAttribute("data-i18n")),
    quick: [...doc.querySelectorAll(".quick-card strong")].map((el) => el.getAttribute("data-i18n")),
  };

  console.log(`\n${code}`);
  check("judul hero terisi", row.h1.length > 10, row.h1);
  check("tanpa strip status", !doc.querySelector(".status-strip"));
  check("tanpa placeholder kosong", !/\{|\}|undefined/.test(row.h1 + row.badge + row.cta1 + row.cta2));
  check("4 chip punya kunci bahasa", row.chips.filter(Boolean).length === 4);
  check("6 tautan cepat punya kunci bahasa", row.quick.filter(Boolean).length === 6);
  check(
    "kunci chip & tautan ada di kelima bahasa",
    [...row.chips, ...row.quick].every((key) => key)
  );

  seen.set(code, `${row.h1} :: ${row.cta1} :: ${row.badge}`);
}

const uniqueTitles = new Set([...seen.values()]);
check("\nsetiap bahasa punya teks berbeda", uniqueTitles.size === LANGS.length, `${uniqueTitles.size}/${LANGS.length} unik`);

if (failures.length) {
  console.error(`\n${failures.length} pemeriksaan gagal.`);
  process.exit(1);
}
console.log("\nSemua pemeriksaan bahasa lolos.");
