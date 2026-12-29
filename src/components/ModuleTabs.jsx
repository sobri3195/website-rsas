/** Navigasi bersama tiga modul: Mutu, IKP, dan Kepuasan. */

const TABS = [
  { href: "/grafik-inm", label: "Tabel INM" },
  { href: "/mutu", label: "Mutu" },
  { href: "/ikp", label: "IKP" },
  { href: "/kepuasan", label: "Kepuasan" },
  { href: "/sigat", label: "SIGAT" },
  { href: "/manajerial", label: "Manajerial" },
];

export default function ModuleTabs({ path }) {
  return (
    <nav className="module-tabs" aria-label="Modul aplikasi rumah sakit">
      {TABS.map((tab) => {
        const active = path === tab.href;
        return (
          <a key={tab.href} href={tab.href} className={active ? "is-active" : ""} aria-current={active ? "page" : undefined}>
            {tab.label}
          </a>
        );
      })}
    </nav>
  );
}
