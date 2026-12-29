/**
 * Penyuntingan beranda di lapisan React (situs PHP tidak diubah).
 *
 * 1. Beranda PHP punya 14 section (≈21 layar). Enam di antaranya dipindahkan
 *    ke halaman yang memang sudah memuatnya, menyisakan 8 section.
 * 2. Hero diubah dari "nama rumah sakit" menjadi manfaat + satu CTA utama.
 * 3. Tidak ada strip status layanan: angkanya cuplikan PHP 17 Nov 2026.
 */

import {
  BED_CLASSES,
  BED_TOTAL_SHORT,
  bedClassText,
  replaceBedCapacityText,
} from "../data/bed-capacity";

import { DEFAULT_LANG, t } from "./i18n";
import { removeStaticStatusPills } from "./content-fixes";

/** Section yang dihapus, dicocokkan lewat judulnya. */
const MOVE_OUT = [
  "Disiplin militer bertemu kesehatan modern", // → /profil
  "Visi, Misi, Motto, dan Falsafah", // → /profil
  "Fasilitas dan area layanan rumah sakit", // → /galeri
  "Yang sedang berlaku", // → /promo
  "Kepercayaan yang kami jaga", // → testimoni di /layanan
  "Pertanyaan yang sering diajukan", // → /layanan
];

const normalize = (text) => (text || "").replace(/\s+/g, " ").trim();

/** Ganti kalimat kapasitas hanya pada text node, supaya markup tidak tersentuh. */
function replaceCapacityText(root) {
  const walker = root.ownerDocument.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (/tempat tidur|TT/.test(node.nodeValue)) {
      node.nodeValue = replaceBedCapacityText(node.nodeValue);
    }
  }
}

// Strip status layanan DIHAPUS dari beranda: angkanya berasal dari cuplikan
// situs PHP 17 Nov 2026 (10 layanan "operasional") dan tidak pernah diperbarui.
// Menampilkannya — walaupun bertanggal — tetap mengisyaratkan kesiapan layanan
// saat ini. Status snapshot tersedia di halaman /status-layanan, tanggalnya
// tercantum di halaman itu.

export function applyHomeOverrides(html, lang = DEFAULT_LANG) {
  if (typeof DOMParser === "undefined" || !html) return html;

  const doc = new DOMParser().parseFromString(`<div id="rsau-root">${html}</div>`, "text/html");
  const root = doc.getElementById("rsau-root");
  if (!root) return html;

  // `<link rel="preload">` bawaan hero ada di dalam body, bukan <head>. Hero
  // memakai varian /opt/ hasil image-optimizer, jadi preload ke berkas asli
  // hanya memicu peringatan "preloaded but not used" di konsol.
  root.querySelectorAll('link[rel="preload"]').forEach((link) => link.remove());

  /* --- 1. Pangkas section ------------------------------------------------ */
  const topSections = Array.from(root.children).filter(
    (node) => node.tagName === "SECTION"
  );
  topSections.forEach((section) => {
    const heading = normalize(section.querySelector("h1, h2")?.textContent);
    if (MOVE_OUT.some((title) => heading === title)) section.remove();
  });

  /* --- 2. Hero berbasis manfaat ------------------------------------------ */
  const hero = root.querySelector("section.hero");
  if (hero) {
    const badge = hero.querySelector(".badge-pill");
    if (badge) badge.textContent = t(lang, "hero.badge");

    const title = hero.querySelector("h1");
    if (title) {
      title.innerHTML =
        t(lang, "hero.titleLead") +
        `<em>${t(lang, "hero.titleEm")}</em>` +
        t(lang, "hero.titleTail");
    }

    const lead = hero.querySelector(".hero-lead");
    if (lead) lead.textContent = t(lang, "hero.lead");

    // Baris bahasa Inggris membuat hero ramai; informasinya sudah ada di lead.
    hero.querySelector(".hero-lead-en")?.remove();

    const actions = hero.querySelector(".hero-actions");
    if (actions) {
      // Satu CTA utama (emas) + satu CTA sekunder (outline) untuk IGD.
      actions.innerHTML =
        `<a class="btn btn-gold btn-lg" href="/daftar">${t(lang, "hero.ctaPrimary")}` +
        '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" ' +
        'stroke-width="2" stroke-linecap="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>' +
        `<a class="btn btn-outline btn-lg" href="tel:+6285286274337" aria-label="${t(lang, "hero.ctaCallAria")}">` +
        '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" ' +
        'stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' +
        '<path d="M5 4h3l2 5-2.5 1.5a12 12 0 0 0 6 6L15 14l5 2v3a1 1 0 0 1-1.1 1A16.5 16.5 0 0 1 4 5.1 1 1 0 0 1 5 4z"/>' +
        `</svg>${t(lang, "hero.ctaSecondary")}</a>`;
    }

    hero.querySelector(".hero-link")?.remove();

    // Status layanan dipindah ke strip di bawah hero (bukan chip di dalam hero).
    const heroChip = hero.querySelector(".chip-live");
    if (heroChip) heroChip.remove();
  }

  /* --- 3. Kapasitas tempat tidur: total + rincian kelas dari satu sumber --- */
  // Kartu KAPASITAS memakai <details>/<summary> supaya rincian bisa dibuka
  // tanpa JavaScript tambahan di HTML yang disisipkan lewat dangerouslySet.
  const bedStat = Array.from(root.querySelectorAll(".stat")).find((stat) =>
    /KAPASITAS/i.test(normalize(stat.querySelector(".kicker")?.textContent))
  );
  if (bedStat) {
    const rows = BED_CLASSES.map(
      (bed) => `<li><span>${bed.label}</span><strong>${bedClassText(bed.beds)}</strong></li>`
    ).join("");
    bedStat.innerHTML = `
      <p class="kicker">KAPASITAS</p>
      <details class="bed-details">
        <summary class="stat-value">${BED_TOTAL_SHORT}<span class="bed-hint">rincian</span></summary>
        <div class="bed-panel">
          <p class="bed-panel-title">Rincian tempat tidur</p>
          <ul class="bed-list">
            ${rows}
            <li class="bed-total"><span>Total</span><strong>${BED_TOTAL_SHORT}</strong></li>
          </ul>
        </div>
      </details>
      <p class="stat-sub">proses perizinan</p>`;
  }

  // Kalimat lain di beranda yang menyebut jumlah tempat tidur ikut diselaraskan.
  replaceCapacityText(root);

  /* --- 5. Tandai teks yang sudah punya padanan di kamus main.js ----------- */
  // Markup hasil ekspor PHP tidak membawa atribut data-i18n, sehingga kamus
  // 5 bahasa di main.js tidak pernah mengenai konten beranda. Elemen di bawah
  // ini kuncinya sudah tersedia di kelima bahasa, jadi cukup ditandai.
  const CHIP_KEYS = ["hero:chip1", "hero:chip2", "hero:chip3", "hero:chip4"];
  root.querySelectorAll(".hero-chips li").forEach((item, index) => {
    if (CHIP_KEYS[index]) item.setAttribute("data-i18n", CHIP_KEYS[index]);
  });

  const QUICK_KEYS = {
    "/kontak#igd": ["quick:igd", "quick:igd-sub"],
    "/jadwal-dokter": ["quick:schedule", "quick:schedule-sub"],
    "/daftar": ["quick:register", "quick:register-sub"],
    "/tarif": ["quick:tariff", "quick:tariff-sub"],
    "/berita": ["quick:news", "quick:news-sub"],
    "/pengaduan": ["quick:feedback", "quick:feedback-sub"],
  };

  root.querySelectorAll(".quick-card").forEach((card) => {
    const keys = QUICK_KEYS[card.getAttribute("href")];
    if (!keys) return;
    card.querySelector("strong")?.setAttribute("data-i18n", keys[0]);
    card.querySelector("small")?.setAttribute("data-i18n", keys[1]);
  });

  // Kartu layanan di beranda memakai pil "OPERASIONAL" dari cuplikan 17 Nov
  // 2026; buang agar tidak terbaca sebagai status live.
  return removeStaticStatusPills(root.innerHTML);
}
