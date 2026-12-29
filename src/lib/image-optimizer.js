/**
 * Lapisan optimasi gambar.
 *
 * Konten berasal dari situs PHP (foto JPEG hingga 1,8 MB). Manifest hasil
 * `scripts/optimize_images.py` menyimpan varian 480/800/1200 px dalam WebP
 * dan AVIF. Fungsi ini mengubah setiap <img> menjadi <picture> dengan dua
 * <source> (AVIF lebih dulu, lalu WebP), menambahkan width/height agar tidak
 * ada layout shift, serta loading="lazy" untuk semua gambar kecuali hero.
 */

import manifest from "../data/image-manifest.json";

const CARD_SIZES = "(max-width: 700px) 92vw, (max-width: 1100px) 46vw, 420px";
const HERO_SIZES = "100vw";

function srcset(variants, key) {
  return variants
    .filter((variant) => variant[key])
    .map((variant) => `${variant[key]} ${variant.w}w`)
    .join(", ");
}

function buildSources(doc, entry, sizes) {
  const sources = [];
  for (const [type, key] of [
    ["image/avif", "avif"],
    ["image/webp", "webp"],
  ]) {
    const set = srcset(entry.variants, key);
    if (!set) continue;
    const source = doc.createElement("source");
    source.setAttribute("type", type);
    source.setAttribute("srcset", set);
    source.setAttribute("sizes", sizes);
    sources.push(source);
  }
  return sources;
}

export function optimizeImages(html) {
  if (typeof DOMParser === "undefined" || !html) return html;

  const doc = new DOMParser().parseFromString(`<div id="rsau-root">${html}</div>`, "text/html");
  const root = doc.getElementById("rsau-root");
  if (!root) return html;

  root.querySelectorAll("img").forEach((img) => {
    const src = (img.getAttribute("src") || "").split("?")[0];
    const entry = manifest[src];
    const inHero = Boolean(img.closest(".hero"));

    // Kebijakan pemuatan berlaku untuk semua gambar, termasuk yang tidak
    // punya varian (mis. logo kecil).
    if (inHero) {
      img.setAttribute("loading", "eager");
      img.setAttribute("fetchpriority", "high");
    } else {
      img.setAttribute("loading", "lazy");
      img.removeAttribute("fetchpriority");
    }
    img.setAttribute("decoding", "async");

    if (!entry || !entry.variants.length) return;

    const sizes = inHero ? HERO_SIZES : CARD_SIZES;
    const largest = entry.variants[entry.variants.length - 1];
    const sources = buildSources(doc, entry, sizes);

    const existing = img.closest("picture");
    if (existing) {
      existing.querySelectorAll("source").forEach((source) => source.remove());
      // prepend(...) mempertahankan urutan: AVIF dulu, lalu WebP.
      existing.prepend(...sources);
    } else {
      const picture = doc.createElement("picture");
      img.replaceWith(picture);
      picture.append(...sources, img);
    }

    // Fallback untuk browser tanpa <picture>.
    img.setAttribute("src", largest.webp);
    img.setAttribute("srcset", srcset(entry.variants, "webp"));
    img.setAttribute("sizes", sizes);
    img.setAttribute("width", entry.width);
    img.setAttribute("height", entry.height);
  });

  return root.innerHTML;
}
