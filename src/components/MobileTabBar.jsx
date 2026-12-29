/**
 * Navigasi bawah untuk layar kecil.
 *
 * Situs PHP sudah menyisakan 64 px di bawah <body> untuk bilah ini, tetapi
 * markupnya tidak pernah ada. Tujuan: aksi pasien paling sering (daftar,
 * antrean) selalu terjangkau ibu jari.
 */

import { DEFAULT_LANG, t } from "../lib/i18n";

const ICONS = {
  home: '<path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z"/>',
  service:
    '<path d="M12 4v16M4 12h16"/><circle cx="12" cy="12" r="9"/>',
  register:
    '<rect x="3.5" y="5" width="17" height="16" rx="2.5"/><path d="M8 3v4M16 3v4M3.5 10h17M12 13v5M9.5 15.5h5"/>',
  queue:
    '<rect x="6" y="3.5" width="12" height="17" rx="2"/><path d="M9.5 8h5M9.5 12h5M9.5 16h3"/>',
  contact:
    '<path d="M5 4h3l2 5-2.5 1.5a12 12 0 0 0 6 6L15 14l5 2v3a1 1 0 0 1-1.1 1A16.5 16.5 0 0 1 4 5.1 1 1 0 0 1 5 4z"/>',
};

const TABS = [
  { href: "/", key: "tab.home", icon: "home" },
  { href: "/layanan", key: "tab.service", icon: "service" },
  { href: "/daftar", key: "tab.register", icon: "register", primary: true },
  { href: "/tiket", key: "tab.queue", icon: "queue" },
  { href: "/kontak", key: "tab.contact", icon: "contact" },
];

const isActive = (path, href) => (href === "/" ? path === "/" : path.startsWith(href));

export default function MobileTabBar({ path, lang = DEFAULT_LANG }) {
  return (
    <nav className="mobile-tabbar" aria-label={t(lang, "tab.aria")}>
      {TABS.map((tab) => (
        <a
          key={tab.href}
          href={tab.href}
          className={`mobile-tab${isActive(path, tab.href) ? " is-active" : ""}${tab.primary ? " is-primary" : ""}`}
          aria-current={isActive(path, tab.href) ? "page" : undefined}
        >
          <svg
            viewBox="0 0 24 24"
            width="22"
            height="22"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            dangerouslySetInnerHTML={{ __html: ICONS[tab.icon] }}
          />
          <span>{t(lang, tab.key)}</span>
        </a>
      ))}
    </nav>
  );
}
