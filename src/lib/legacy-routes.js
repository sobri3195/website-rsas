/**
 * Rute PHP yang tidak merender halaman, melainkan mengalihkan atau mengunduh.
 * Tanpa penanganan ini tautannya berakhir di halaman 404 aplikasi React.
 *
 *   /promo/{slug}/klik            → hitung klik lalu arahkan ke CTA promo
 *   /promo/{slug}/bagikan/{ch}     → arahkan ke platform berbagi
 *   /unduhan/leaflet-zip           → berkas ZIP semua leaflet
 *
 * `/mutu` tidak lagi dialihkan: rute itu kini halaman modul Mutu di React
 * (tautan ke informasi publik tetap ada di dalam halaman tersebut).
 *
 * Pencatatan metrik (klik/sebaran) tidak dilakukan karena itu milik backend
 * PHP; atribusi UTM tetap dibawa agar tujuan kampanye tidak hilang.
 */

import { findPage } from "./content";

const SHARE_CHANNELS = ["whatsapp", "facebook", "x", "telegram"];

function withUtm(url, source, medium, campaign) {
  const separator = url.includes("?") ? "&" : "?";
  const params = new URLSearchParams({ utm_source: source, utm_medium: medium, utm_campaign: campaign });
  return url + separator + params.toString();
}

function shareUrl(channel, promoUrl, text) {
  const url = encodeURIComponent(promoUrl);
  switch (channel) {
    case "whatsapp":
      return `https://wa.me/?text=${encodeURIComponent(`${text} ${promoUrl}`)}`;
    case "facebook":
      return `https://www.facebook.com/sharer/sharer.php?u=${url}`;
    case "x":
      return `https://twitter.com/intent/tweet?url=${url}&text=${encodeURIComponent(text)}`;
    case "telegram":
      return `https://t.me/share/url?url=${url}&text=${encodeURIComponent(text)}`;
    default:
      return promoUrl;
  }
}

/** @returns {string|null} URL tujuan, atau null bila bukan rute warisan. */
export function resolveLegacyRoute(pathname, search = "") {
  if (pathname === "/unduhan/leaflet-zip") return "/docs/leaflet-edukasi-rsas.zip";
  if (pathname === "/tiket/cari") return `/tiket${search || ""}`;

  const promo = pathname.match(/^\/promo\/([^/]+)\/(klik|bagikan\/([a-z]+))$/);
  if (!promo) return null;

  const [, slug, action, channel] = promo;
  const promoUrl = `${window.location.origin}/promo/${slug}`;

  if (action === "klik") {
    return withUtm("/daftar", "promo", "cta", slug);
  }

  if (!SHARE_CHANNELS.includes(channel)) return `/promo/${slug}`;

  // Teks diambil dari judul halaman promo yang diekspor, sama seperti PHP.
  const text = findPage(`/promo/${slug}`)?.title?.split(" — ")[0] || "Promo RSAU";
  return shareUrl(channel, withUtm(promoUrl, channel, "social", slug), text);
}
