import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { findPage, installSearchShim, layout, normalizePath } from "./lib/content";
// Halaman modul dimuat malas (chunk terpisah): beranda & halaman konten
// tidak lagi menanggung seluruh JS modul (/mutu, /manajerial, dst.).
const SearchPage = lazy(() => import("./pages/SearchPage"));
const MutuPage = lazy(() => import("./pages/MutuPage"));
const GrafikInmPage = lazy(() => import("./pages/GrafikInmPage"));
const IkpPage = lazy(() => import("./pages/IkpPage"));
const KepuasanPage = lazy(() => import("./pages/KepuasanPage"));
const SigatPage = lazy(() => import("./pages/SigatPage"));
const JadwalDokterPage = lazy(() => import("./pages/JadwalDokterPage"));
const MasukPage = lazy(() => import("./pages/MasukPage"));
const LupaSandiPage = lazy(() => import("./pages/LupaSandiPage"));
const AturUlangSandiPage = lazy(() => import("./pages/AturUlangSandiPage"));
const DaftarPage = lazy(() => import("./pages/DaftarPage"));
const TiketPage = lazy(() => import("./pages/TiketPage"));
const RiwayatPage = lazy(() => import("./pages/RiwayatPage"));
const ReschedulePage = lazy(() => import("./pages/ReschedulePage"));
const ManajerialPage = lazy(() => import("./pages/ManajerialPage"));
import MobileTabBar from "./components/MobileTabBar";
import SessionBar from "./components/SessionBar";
import { useSession } from "./lib/use-session";
import { optimizeImages } from "./lib/image-optimizer";
import { applyHomeOverrides } from "./lib/home-overrides";
import { applyContentFixes, applyHeaderMenu, PAGE_DESCRIPTION_FIXES } from "./lib/content-fixes";
import { applyScheduleOverrides } from "./lib/schedule-overrides";
import { initReveal } from "./lib/reveal";
import { resolveLegacyRoute } from "./lib/legacy-routes";
import { submitPublicForm } from "./lib/public-forms";
import { getLang } from "./lib/i18n";
import { MODULE_META, PROTECTED_MODULES } from "./data/module-meta";
import "./App.css";

// Dipasang sebelum main.js dimuat: saran pencarian memakai indeks lokal.
// Endpoint "live" warisan PHP (/api/status-layanan, /api/antrian, /api/slot)
// tidak lagi dilayani: isinya cuplikan 17 Nov 2026 yang tidak pernah berubah,
// dan tidak ada pemanggil yang tersisa (pendaftaran memakai RPC nyata).
installSearchShim();

const DEFAULT_TITLE = "RSAU Prof. dr. Abdulrachman Saleh — Rumah Sakit TNI AU Pancoran";
const SEARCH_TITLE = "Pencarian — RSAU Prof. dr. Abdulrachman Saleh";

/* Modul yang dirender React (bukan hasil ekspor PHP). */
const MODULES = {
  "/mutu": {
    Page: MutuPage,
    ...MODULE_META["/mutu"],
  },
  "/grafik-inm": {
    Page: GrafikInmPage,
    ...MODULE_META["/grafik-inm"],
  },
  "/ikp": {
    Page: IkpPage,
    ...MODULE_META["/ikp"],
  },
  "/daftar": {
    Page: DaftarPage,
    ...MODULE_META["/daftar"],
  },
  "/tiket": {
    Page: TiketPage,
    ...MODULE_META["/tiket"],
  },
  "/riwayat": {
    Page: RiwayatPage,
    ...MODULE_META["/riwayat"],
  },
  "/reschedule": {
    Page: ReschedulePage,
    ...MODULE_META["/reschedule"],
  },
  "/sigat": {
    Page: SigatPage,
    ...MODULE_META["/sigat"],
  },
  "/manajerial": {
    Page: ManajerialPage,
    ...MODULE_META["/manajerial"],
  },
  "/jadwal-dokter": {
    Page: JadwalDokterPage,
    ...MODULE_META["/jadwal-dokter"],
  },
  "/masuk": {
    Page: MasukPage,
    ...MODULE_META["/masuk"],
  },
  "/kepuasan": {
    Page: KepuasanPage,
    ...MODULE_META["/kepuasan"],
  },
  "/lupa-sandi": {
    Page: LupaSandiPage,
    ...MODULE_META["/lupa-sandi"],
  },
  "/atur-ulang-sandi": {
    Page: AturUlangSandiPage,
    ...MODULE_META["/atur-ulang-sandi"],
  },
};

function ModuleLoading() {
  return (
    <section className="page-hero">
      <div className="container">
        <p className="kicker">MEMUAT</p>
        <h1>Memuat modul…</h1>
      </div>
    </section>
  );
}

const MODULE_LANGUAGE_NOTICE = {
  en: "This module is currently available in Indonesian only.",
  ms: "Modul ini buat masa ini tersedia dalam bahasa Indonesia sahaja.",
  ja: "このモジュールは現在インドネシア語のみで利用できます。",
  ar: "هذه الوحدة متاحة حاليًا باللغة الإندونيسية فقط.",
};

function ModuleLanguageNotice({ lang }) {
  if (lang === "id") return null;
  return (
    <p className="container muted small" role="status" style={{ paddingTop: "1rem" }}>
      {MODULE_LANGUAGE_NOTICE[lang] || MODULE_LANGUAGE_NOTICE.en}
    </p>
  );
}

/**
 * Pemberitahuan saat site-content.json gagal diunduh. Dipasang di atas isi
 * halaman supaya kegagalan tidak diam: pengguna tahu kenapa teks halaman
 * mungkin tidak lengkap, dan tetap punya jalan ke halaman modul yang tidak
 * bergantung pada konten situs.
 */
function ContentErrorNotice() {
  return (
    <section className="content-error" role="alert" aria-live="assertive">
      <div className="container content-error-inner">
        <p className="kicker">KONTEN BELUM TERMUAT</p>
        <h2>Sebagian isi halaman tidak dapat dimuat</h2>
        <p>
          Daftar isi situs gagal diunduh, jadi teks halaman dari arsip mungkin tampil tidak
          lengkap. Halaman modul tetap berfungsi: masuk pegawai, mutu, IKP, SIGAT, pendaftaran
          online, dan cek tiket.
        </p>
        <div className="content-error-actions">
          <button type="button" className="btn btn-gold" onClick={() => window.location.reload()}>
            Coba muat ulang
          </button>
          <a className="btn" href="/masuk">
            Masuk pegawai
          </a>
          <a className="btn" href="/mutu">
            Halaman mutu
          </a>
          <a className="btn" href="/">
            Beranda
          </a>
        </div>
      </div>
    </section>
  );
}

function NotFound() {
  return (
    <section className="page-hero">
      <div className="container">
        <p className="kicker">404</p>
        <h1>Halaman tidak ditemukan</h1>
        <p className="lead">
          Alamat ini belum tersedia di aplikasi React. Silakan mulai dari beranda atau gunakan pencarian.
        </p>
        <p>
          <a className="btn btn-gold" href="/">
            Kembali ke beranda
          </a>
        </p>
      </div>
    </section>
  );
}

export default function App({ contentError = null, prerendered = "" }) {
  const path = normalizePath(window.location.pathname);
  // Identitas objek halaman harus stabil: bila dibuat ulang tiap render,
  // pageHtml dan efek penerjemahan ikut berjalan tanpa henti.
  const page = useMemo(() => findPage(path), [path]);
  const isSearch = path === "/cari";
  const module_ = MODULES[path];
  const redirect = resolveLegacyRoute(path, window.location.search);
  const [toast, setToast] = useState("");
  const [lang, setLang] = useState(getLang);
  const session = useSession();
  const requiresLogin = PROTECTED_MODULES.has(path) && !session;

  /* main.js (situs PHP) menandai bahasa aktif pada atribut lang <html> saat
     pengguna memilih dari menu bahasa. Awasi perubahan itu agar teks buatan
     React ikut berganti tanpa perlu reload. */
  useEffect(() => {
    const observer = new MutationObserver(() =>
      setLang((prev) => {
        const next = getLang();
        return next === prev ? prev : next;
      })
    );
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["lang"],
    });
    return () => observer.disconnect();
  }, []);

  /* Teks halaman tetap dari PHP; di sini hanya gambar dioptimalkan dan
     beranda dipangkas/ditata ulang (lapisan override, bukan konten baru). */
  const pageHtml = useMemo(() => {
    if (!page) return null;
    const optimized = optimizeImages(page.html);
    const base =
      path === "/" ? applyHomeOverrides(optimized, lang) : applyContentFixes(optimized, path);
    return applyScheduleOverrides(base, path);
  }, [page, path, lang]);

  /* Judul, deskripsi, kelas <body>, dan data terstruktur mengikuti halaman PHP. */
  useEffect(() => {
    const title = module_?.title || (isSearch ? SEARCH_TITLE : page?.title || DEFAULT_TITLE);
    const description =
      module_?.description ||
      PAGE_DESCRIPTION_FIXES[path] ||
      page?.description ||
      layout.description ||
      "";

    document.title = title;

    let tag = document.querySelector('meta[name="description"]');
    if (!tag) {
      tag = document.createElement("meta");
      tag.setAttribute("name", "description");
      document.head.appendChild(tag);
    }
    if (description) tag.setAttribute("content", description);

    document.body.className = page?.bodyClass || "";

    document.querySelectorAll("script[data-page-ld]").forEach((el) => el.remove());
    for (const script of page?.scripts ?? []) {
      if (!script.code) continue;
      try {
        JSON.parse(script.code);
      } catch {
        continue; // bukan JSON-LD — skrip halaman tidak dijalankan ulang
      }
      const el = document.createElement("script");
      el.type = "application/ld+json";
      el.dataset.pageLd = "1";
      el.textContent = script.code;
      document.head.appendChild(el);
    }
  }, [page, isSearch, module_]);

  /* main.js menerjemahkan elemen [data-i18n] langsung di DOM. Render ulang
     React (ganti bahasa / halaman) menimpa hasilnya dengan teks asli PHP,
     jadi terjemahan diterapkan lagi setelah konten baru terpasang. */
  const appliedLang = useRef("");
  useEffect(() => {
    if (!pageHtml) return;
    const signature = lang + pageHtml;
    if (appliedLang.current === signature) return;
    appliedLang.current = signature;
    window.rsauApplyLang?.(lang);
  }, [lang, pageHtml]);

  /* Animasi masuk yang tidak sempat diamati main.js tetap dijalankan. */
  useEffect(() => initReveal(), []);

  /* main.js milik situs PHP memuat interaksi bersama (menu, tema, pencarian,
     reveal, penghitung angka). Polling "live" warisan (status layanan,
     antrean, slot) sudah dihapus di main.js: semuanya melayani cuplikan. */
  useEffect(() => {
    if (document.querySelector("script[data-site-js]")) return;
    const script = document.createElement("script");
    script.src = "/assets/js/main.js";
    script.defer = true;
    script.dataset.siteJs = "1";
    script.onload = () => window.rsauApplyLang?.(getLang());
    document.body.appendChild(script);
  }, []);

  /* Formulir warisan PHP: /pengaduan & /newsletter dikirim ke Neon
     (public-forms.js); sisa formulir PHP lain (mis. /tiket/cari)
     dihentikan dengan pesan yang jelas. /daftar, /tiket, /riwayat, dan
     /reschedule kini halaman React terhubung ke Neon. */
  useEffect(() => {
    const onSubmit = async (event) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      const method = (form.getAttribute("method") || "get").toLowerCase();
      if (method === "get") return; // pencarian tetap berjalan

      const action = form.getAttribute("action") || "";
      event.preventDefault();
      if (action === "/pengaduan" || action === "/newsletter" || action === "/newsletter/berhenti") {
        try {
          const { message } = await submitPublicForm(action, Object.fromEntries(new FormData(form)));
          form.reset();
          setToast(message);
        } catch (failure) {
          setToast(failure.message || "Formulir belum dapat dikirim. Coba lagi beberapa saat lagi.");
        }
        return;
      }
      setToast(
        "Formulir ini membutuhkan backend PHP. Gunakan halaman Pendaftaran / Cek Tiket / Reschedule di situs ini."
      );
    };
    document.addEventListener("submit", onSubmit, true);
    return () => document.removeEventListener("submit", onSubmit, true);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 9000);
    return () => clearTimeout(timer);
  }, [toast]);

  /* Rute PHP yang hanya mengalihkan/mengunduh (klik promo, bagikan, ZIP leaflet). */
  useEffect(() => {
    if (redirect) window.location.replace(redirect);
  }, [redirect]);

  if (redirect) return null;

  return (
    <>
      <a className="skip-link" href="#main">
        Lompat ke konten utama
      </a>

      <div className="site-shell" dangerouslySetInnerHTML={{ __html: applyHeaderMenu(layout.header) }} />

      <p className="sr-only" id="a11yStatus" role="status" aria-live="polite"></p>

      {contentError && <ContentErrorNotice />}

      {module_ ? (
        <>
          {!requiresLogin && <SessionBar />}
          <main id="main" tabIndex={-1}>
            <ModuleLanguageNotice lang={lang} />
            <Suspense fallback={<ModuleLoading />}>
              {requiresLogin ? <MasukPage next={path} /> : <module_.Page />}
            </Suspense>
          </main>
        </>
      ) : contentError ? (
        // Konten situs gagal: tampilkan lagi HTML statis yang sudah diprerender
        // (header + isi + footer) agar halaman tetap terbaca.
        prerendered ? (
          <div
            className="content-error-fallback"
            dangerouslySetInnerHTML={{ __html: prerendered }}
          />
        ) : (
          <main id="main" tabIndex={-1} />
        )
      ) : page && !isSearch ? (
        <main id="main" tabIndex={-1} dangerouslySetInnerHTML={{ __html: pageHtml }} />
      ) : (
        <main id="main" tabIndex={-1}>
          <Suspense fallback={<ModuleLoading />}>
            {isSearch ? (
              <SearchPage query={new URLSearchParams(window.location.search).get("q") || ""} />
            ) : (
              <NotFound />
            )}
          </Suspense>
        </main>
      )}

      <div className="site-shell" dangerouslySetInnerHTML={{ __html: layout.footer }} />

      <MobileTabBar path={path} lang={lang} />

      {toast && (
        <div className="rsau-toast" role="alert">
          <span>{toast}</span>
          <button type="button" onClick={() => setToast("")} aria-label="Tutup pesan">
            &times;
          </button>
        </div>
      )}
    </>
  );
}
