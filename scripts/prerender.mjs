/**
 * Prerender statis per rute setelah `vite build`.
 *
 * Aplikasi ini SPA: tanpa langkah ini semua rute hanya punya satu index.html
 * kosong, sehingga mesin pencari (dan pratinjau tautan WhatsApp/Google) tidak
 * melihat judul, isi, maupun data terstruktur. Skrip ini menulis
 * dist/<rute>/index.html berisi header/footer + konten halaman, judul,
 * deskripsi, canonical, Open Graph, dan JSON-LD — lalu membuat sitemap.xml
 * dan robots.txt di akar dist.
 *
 * React tetap berjalan seperti biasa: saat dimuat, createRoot mengganti isi
 * #root dengan versi interaktifnya.
 *
 * Pakai: bun scripts/prerender.mjs   (butuh dist/index.html dari vite build)
 *       SITE_URL=https://domain-anda bun scripts/prerender.mjs
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { DOMParser } from "linkedom";

globalThis.DOMParser = DOMParser;

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const content = JSON.parse(readFileSync(join(root, "src/data/site-content.json"), "utf8"));

/**
 * Template dari vite build. Bila skrip ini dijalankan ulang di atas dist yang
 * sudah pernah diprerender, bersihkan dulu jejak sebelumnya supaya tag SEO
 * tidak menumpuk dan isi #root tidak ikut tersalin ke setiap halaman.
 */
function readTemplate() {
  let html = readFileSync(join(dist, "index.html"), "utf8")
    .replace(/[ \t]*<link rel="canonical"[^>]*>\r?\n?/g, "")
    .replace(/[ \t]*<meta property="og:[^"]*"[^>]*>\r?\n?/g, "")
    .replace(/[ \t]*<meta name="twitter:[^"]*"[^>]*>\r?\n?/g, "")
    .replace(/[ \t]*<meta name="robots" content="noindex, follow">\r?\n?/g, "")
    .replace(/[ \t]*<script type="application\/ld\+json">[\s\S]*?<\/script>\r?\n?/g, "");

  // #root adalah elemen terakhir di <body>; buang seluruh isi lamanya.
  const start = html.indexOf('<div id="root">');
  const bodyEnd = html.lastIndexOf('</body>');
  if (start !== -1 && bodyEnd > start) {
    html = `${html.slice(0, start)}<div id="root"></div>
  ${html.slice(bodyEnd)}`;
  }
  return html;
}

const template = readTemplate();

const { optimizeImages } = await import("../src/lib/image-optimizer.js");
const { applyHomeOverrides } = await import("../src/lib/home-overrides.js");
const { applyContentFixes, PAGE_DESCRIPTION_FIXES } = await import("../src/lib/content-fixes.js");
const { applyScheduleOverrides } = await import("../src/lib/schedule-overrides.js");
const { DOCTORS, DAY_NAMES } = await import("../src/data/jadwal-dokter.js");
const { MODULE_META, PUBLIC_MODULES, NOINDEX_ROUTES } = await import("../src/data/module-meta.js");

const SITE_URL = (process.env.SITE_URL || "https://rsau-abdulrachman.id").replace(/\/+$/, "");
const TODAY = new Date().toISOString().slice(0, 10);
const DEFAULT_OG_IMAGE = "/assets/img/gedung-hero-tanpa-teks.webp";

/* Rute internal: tetap dibuatkan HTML, tetapi noindex dan tidak masuk sitemap. */
const PRIVATE_ROUTES = new Set(NOINDEX_ROUTES);

const HOSPITAL = {
  "@type": "Hospital",
  name: "RSAU Prof. dr. Abdulrachman Saleh",
  alternateName: "Rumah Sakit TNI AU Pancoran",
  url: SITE_URL,
  telephone: "+62-852-8627-4337",
  address: {
    "@type": "PostalAddress",
    streetAddress: "Jl. Wisma Aldiron, Pancoran",
    addressLocality: "Jakarta Selatan",
    addressRegion: "DKI Jakarta",
    addressCountry: "ID",
  },
};

const ALIAS = { "dr-dedi-purnomo-sp-m": "dedi-purnomo" };

/* Halaman kembar: tetap dibuat, tetapi canonical & sitemap menunjuk halaman utama. */
const CANONICAL_ALIAS = { "/dokter/dr-dedi-purnomo-sp-m": "/dokter/dedi-purnomo" };
const DOCTOR_BY_SLUG = new Map(DOCTORS.map((doctor) => [doctor.slug, doctor]));

const esc = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const absolute = (path) => (path.startsWith("http") ? path : `${SITE_URL}${path.startsWith("/") ? "" : "/"}${path}`);

/** Ubah semua URL relatif di data terstruktur PHP menjadi absolut. */
function absolutize(value) {
  if (Array.isArray(value)) return value.map(absolutize);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, absolutize(item)]));
  }
  if (typeof value === "string" && value.startsWith("/") && !value.startsWith("//")) return absolute(value);
  return value;
}

function doctorForPath(path) {
  if (!path.startsWith("/dokter/")) return null;
  const slug = path.slice("/dokter/".length);
  return DOCTOR_BY_SLUG.get(ALIAS[slug] || slug) || null;
}

function physicianSchema(doctor, path) {
  return {
    "@context": "https://schema.org",
    "@type": "Physician",
    "@id": `${SITE_URL}${path}#physician`,
    name: doctor.name,
    medicalSpecialty: doctor.poli,
    url: `${SITE_URL}${path}`,
    image: absolute(doctor.photo || DEFAULT_OG_IMAGE),
    telephone: HOSPITAL.telephone,
    worksFor: HOSPITAL,
    availableService: { "@type": "MedicalTherapy", name: doctor.room },
    openingHoursSpecification: doctor.slots.map((slot) => ({
      "@type": "OpeningHoursSpecification",
      dayOfWeek: `https://schema.org/${DAY_NAMES[slot.day]}`,
      opens: slot.start,
      closes: slot.end,
    })),
  };
}

function breadcrumbSchema(items) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absolute(item.path),
    })),
  };
}

/** JSON-LD halaman: warisan PHP (dinormalisasi) + schema dokter/rumah sakit. */
function schemasFor(path, page, doctor) {
  const list = [];
  for (const script of page?.scripts || []) {
    if (!script.code) continue;
    try {
      const data = JSON.parse(script.code);
      // Halaman dokter: schema Physician/BreadcrumbList bawaan PHP memakai URL
      // relatif (dan tanpa jam praktik), jadi diganti versi di bawah.
      if (doctor && (JSON.stringify(data).includes('"Physician"') || JSON.stringify(data).includes('"BreadcrumbList"'))) continue;
      list.push(absolutize(data));
    } catch {
      /* bukan JSON-LD yang valid: lewati */
    }
  }

  if (doctor) {
    list.push(physicianSchema(doctor, path));
    list.push(
      breadcrumbSchema([
        { name: "Beranda", path: "/" },
        { name: "Dokter & Spesialis", path: "/dokter" },
        { name: doctor.name, path },
      ])
    );
  } else if (path === "/") {
    // Konten PHP biasanya sudah membawa schema Hospital; jangan gandakan.
    const hasHospital = list.some((schema) =>
      /("@type":"(Hospital|MedicalOrganization|LocalBusiness)")/.test(JSON.stringify(schema))
    );
    if (!hasHospital) list.push({ "@context": "https://schema.org", ...HOSPITAL });
  }

  return list;
}

function contentBody(path, page) {
  const optimized = optimizeImages(page.html);
  const base = path === "/" ? applyHomeOverrides(optimized, "id") : applyContentFixes(optimized, path);
  return applyScheduleOverrides(base, path);
}

/** Ringkasan untuk modul React (isinya baru ada setelah JavaScript jalan). */
function moduleBody(path) {
  const meta = MODULE_META[path];
  const heading = meta.title.split(" — ")[0];
  let extra = "";

  if (path === "/jadwal-dokter") {
    extra =
      '<ul class="dash-list">' +
      DOCTORS.map((doctor) => {
        const jam = doctor.slots.map((slot) => `${DAY_NAMES[slot.day]} ${slot.start}–${slot.end}`).join(", ");
        return `<li><a href="/dokter/${doctor.slug}">${esc(doctor.name)}</a> — ${esc(doctor.poli)}: ${esc(jam)}</li>`;
      }).join("") +
      "</ul>";
  }

  return (
    '<section class="page-hero"><div class="container">' +
    '<p class="kicker">RSAU PROF. DR. ABDULRACHMAN SALEH</p>' +
    `<h1>${esc(heading)}</h1>` +
    `<p class="lead">${esc(meta.description)}</p></div></section>` +
    '<section class="section"><div class="container">' +
    extra +
    '<p class="muted small">Tampilan interaktif halaman ini memerlukan JavaScript.</p>' +
    "</div></section>"
  );
}

function renderPage({ path, canonicalPath, title, description, body, indexable, schemas, image }) {
  const url = absolute(canonicalPath || path);
  const tags = [
    `<link rel="canonical" href="${url}">`,
    `<meta property="og:type" content="${path.startsWith("/dokter/") ? "profile" : "website"}">`,
    `<meta property="og:site_name" content="${esc(HOSPITAL.name)}">`,
    '<meta property="og:locale" content="id_ID">',
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(description)}">`,
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:image" content="${esc(image)}">`,
    '<meta name="twitter:card" content="summary_large_image">',
    indexable ? "" : '<meta name="robots" content="noindex, follow">',
    ...schemas.map((schema) => `<script type="application/ld+json">${JSON.stringify(schema)}</script>`),
  ]
    .filter(Boolean)
    .join("\n    ");

  return template
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`)
    .replace(/<meta\s+name="description"[\s\S]*?>/, `<meta name="description" content="${esc(description)}">`)
    .replace("</head>", `    ${tags}\n  </head>`)
    .replace(
      '<div id="root"></div>',
      `<div id="root"><div class="site-shell">${content.layout.header}</div>` +
        `<main id="main" tabindex="-1">${body}</main>` +
        `<div class="site-shell">${content.layout.footer}</div></div>`
    );
}

/* ------------------------------------------------------------------ rute */

const routes = new Map();
for (const [path, page] of Object.entries(content.pages)) {
  if (path.includes("?") || path.includes("#")) continue;
  routes.set(path, page);
}
for (const path of Object.keys(MODULE_META)) {
  if (!routes.has(path)) routes.set(path, null);
}

let written = 0;
const indexed = [];

for (const [path, page] of routes) {
  const isModule = Boolean(MODULE_META[path]);
  const doctor = doctorForPath(path);
  const indexable = !PRIVATE_ROUTES.has(path);

  const title = isModule ? MODULE_META[path].title : page.title || HOSPITAL.name;
  const description =
    (isModule ? MODULE_META[path].description : PAGE_DESCRIPTION_FIXES[path] || page.description) ||
    content.layout.description ||
    "";
  const body = isModule ? moduleBody(path) : contentBody(path, page);
  const image = absolute(doctor?.photo || DEFAULT_OG_IMAGE);

  const html = renderPage({
    path,
    canonicalPath: CANONICAL_ALIAS[path],
    title,
    description,
    body,
    indexable,
    schemas: isModule ? (path === "/" ? [] : []) : schemasFor(path, page, doctor),
    image,
  });

  const folder = path === "/" ? dist : join(dist, path.replace(/^\/+/, ""));
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, "index.html"), html);
  written += 1;

  if (indexable && (!isModule || PUBLIC_MODULES.has(path)) && !CANONICAL_ALIAS[path]) indexed.push(path);
}

/* --------------------------------------------------- sitemap & robots.txt */

const urls = [...new Set(indexed)].sort((a, b) => (a === "/" ? -1 : b === "/" ? 1 : a.localeCompare(b)));

const sitemap =
  '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  urls
    .map((path) => {
      const priority = path === "/" ? "1.0" : path.startsWith("/dokter") ? "0.8" : "0.6";
      return `  <url><loc>${esc(absolute(path))}</loc><lastmod>${TODAY}</lastmod><priority>${priority}</priority></url>`;
    })
    .join("\n") +
  "\n</urlset>\n";

writeFileSync(join(dist, "sitemap.xml"), sitemap);
writeFileSync(
  join(dist, "robots.txt"),
  [
    "User-agent: *",
    "Allow: /",
    "",
    ...NOINDEX_ROUTES.map((route) => `Disallow: ${route}`),
    "Disallow: /api/",
    "",
    `Sitemap: ${SITE_URL}/sitemap.xml`,
    "",
  ].join("\n")
);

console.log(`Prerender: ${written} halaman HTML, ${urls.length} URL di sitemap, robots.txt ditulis.`);
console.log(`Contoh: dist/dokter/dr-ardi-sp-jp/index.html · sitemap: ${SITE_URL}/sitemap.xml`);
