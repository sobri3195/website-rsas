import { useMemo, useState } from "react";
import { findPage } from "../lib/content";
import { DAY_NAMES, DAY_SHORT, DOCTORS } from "../data/jadwal-dokter";

const WEEKDAYS = [1, 2, 3, 4, 5, 6];
const pad = (value) => String(value).padStart(2, "0");
const SCHEDULE_ALIASES = { "dr-dedi-purnomo-sp-m": "dedi-purnomo" };

function startOfWeek(base, offset) {
  const date = new Date(base);
  const shift = (date.getDay() + 6) % 7;
  date.setDate(date.getDate() - shift + offset * 7);
  date.setHours(0, 0, 0, 0);
  return date;
}

function decodeText(value = "") {
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (entity, code) => {
      if (code[0] === "#") {
        const number = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : Number(code.slice(1));
        return String.fromCodePoint(number);
      }
      return { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " }[code.toLowerCase()] || entity;
    })
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeSpecialty(value) {
  return value.replace(/\bsp\.?\s*rad\b/gi, "Sp.Rad");
}

function directoryDoctors() {
  const html = findPage("/dokter")?.html || "";
  const scheduleBySlug = new Map(DOCTORS.map((doctor) => [doctor.slug, doctor]));
  const cards = [...html.matchAll(/<a\b[^>]*class="[^"]*\bdoctor-card\b[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi)];

  if (!cards.length) {
    return DOCTORS.map((doctor) => ({
      slug: doctor.slug,
      name: doctor.name,
      specialty: doctor.poli,
      slots: doctor.slots,
    }));
  }

  const seen = new Set();
  return cards.flatMap(([, href, card]) => {
    const name = decodeText(card.match(/<h3\b[^>]*>([\s\S]*?)<\/h3>/i)?.[1]);
    const specialty = normalizeSpecialty(decodeText(card.match(/<p\b[^>]*class="[^"]*\bdoctor-spec\b[^"]*"[^>]*>([\s\S]*?)<\/p>/i)?.[1]));
    const slug = href.replace(/^.*\/dokter\//, "").replace(/\/$/, "");
    if (!slug || !name) return [];

    const scheduleSlug = SCHEDULE_ALIASES[slug] || slug;
    if (seen.has(scheduleSlug)) return [];
    seen.add(scheduleSlug);
    const scheduled = scheduleBySlug.get(scheduleSlug);
    return [{
      slug,
      name,
      specialty: scheduled?.poli || specialty || "Spesialisasi belum dicantumkan",
      slots: scheduled?.slots || [],
    }];
  });
}

export default function JadwalDokterPage() {
  const [weekOffset, setWeekOffset] = useState(0);
  const [specialty, setSpecialty] = useState("semua");
  const [query, setQuery] = useState("");
  const doctors = useMemo(directoryDoctors, []);
  const specialties = useMemo(
    () => [...new Set(doctors.map((doctor) => doctor.specialty))].sort((a, b) => a.localeCompare(b, "id")),
    [doctors]
  );

  const today = new Date();
  const todayKey = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
  const weekStart = startOfWeek(today, weekOffset);
  const days = WEEKDAYS.map((day, index) => {
    const date = new Date(weekStart);
    date.setDate(weekStart.getDate() + index);
    const key = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    return { day, date, key, isToday: key === todayKey };
  });

  const visible = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("id");
    return doctors.filter((doctor) => {
      const matchesSpecialty = specialty === "semua" || doctor.specialty === specialty;
      const matchesQuery = !normalizedQuery || `${doctor.name} ${doctor.specialty}`.toLocaleLowerCase("id").includes(normalizedQuery);
      return matchesSpecialty && matchesQuery;
    });
  }, [doctors, query, specialty]);

  const todayCount = visible.filter((doctor) => doctor.slots.some((slot) => slot.day === today.getDay())).length;
  const scheduledCount = visible.filter((doctor) => doctor.slots.length > 0).length;
  const label = `${weekStart.getDate()} ${weekStart.toLocaleDateString("id-ID", { month: "long" })} – ${days[5].date.getDate()} ${days[5].date.toLocaleDateString("id-ID", { month: "long", year: "numeric" })}`;

  return (
    <>
      <section className="page-hero">
        <div className="container">
          <p className="kicker">JADWAL PRAKTIK</p>
          <h1>Kalender praktik dokter</h1>
          <p className="lead">
            Cari dokter dan lihat jadwal praktik pekan ini. Nama mengikuti Direktori Dokter; jam yang belum tersedia ditandai “—”.
          </p>
        </div>
      </section>

      <section className="section cal-section">
        <div className="container">
          <div className="cal-toolbar">
            <div className="cal-week">
              <button type="button" className="cal-nav" onClick={() => setWeekOffset((value) => value - 1)} aria-label="Pekan sebelumnya">‹</button>
              <div>
                <p className="kpi-label">PEKAN</p>
                <p className="cal-week-label">{label}</p>
              </div>
              <button type="button" className="cal-nav" onClick={() => setWeekOffset((value) => value + 1)} aria-label="Pekan berikutnya">›</button>
              <button type="button" className="btn btn-outline-dark btn-sm" onClick={() => setWeekOffset(0)}>Pekan ini</button>
            </div>
            <p className="cal-today-note">
              <span className="badge badge-ok">{todayCount} praktik hari ini</span>
              <span>{DAY_NAMES[today.getDay()]}</span>
            </p>
          </div>

          <div className="schedule-filters">
            <label className="schedule-search">
              <span>Cari dokter</span>
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Ketik nama atau spesialisasi"
              />
            </label>
            <label className="schedule-specialty">
              <span>Poli / spesialisasi</span>
              <select value={specialty} onChange={(event) => setSpecialty(event.target.value)}>
                <option value="semua">Semua dokter</option>
                {specialties.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            {(query || specialty !== "semua") && (
              <button type="button" className="btn btn-outline-dark btn-sm schedule-reset" onClick={() => { setQuery(""); setSpecialty("semua"); }}>
                Hapus filter
              </button>
            )}
          </div>

          <div className="schedule-summary">
            <strong>{visible.length} dokter</strong>
            <span>{scheduledCount} memiliki jadwal praktik tercatat</span>
          </div>

          <div className="cal-scroll schedule-table-scroll" role="region" aria-label="Kalender praktik dokter per hari" tabIndex="0">
            <table className="schedule-table">
              <thead>
                <tr>
                  <th scope="col">Dokter</th>
                  <th scope="col">Poli / spesialisasi</th>
                  {days.map((item) => (
                    <th key={item.key} scope="col" className={item.isToday ? "is-today" : ""}>
                      {DAY_SHORT[item.day]} <small>{item.date.getDate()} {item.date.toLocaleDateString("id-ID", { month: "short" })}</small>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.length ? visible.map((doctor) => (
                  <tr key={doctor.slug} className={doctor.slots.length ? "" : "is-no-schedule"}>
                    <th scope="row"><a href={`/dokter/${doctor.slug}`}>{doctor.name}</a></th>
                    <td>{doctor.specialty}</td>
                    {days.map((item) => {
                      const slots = doctor.slots.filter((slot) => slot.day === item.day);
                      return (
                        <td key={item.key} className={item.isToday ? "is-today" : ""}>
                          {slots.length
                            ? slots.map((slot) => <span className="schedule-time" key={slot.start}>{slot.start}–{slot.end}</span>)
                            : <span className="schedule-none" aria-label={doctor.slots.length ? "Tidak ada praktik" : "Jadwal belum tersedia"}>—</span>}
                        </td>
                      );
                    })}
                  </tr>
                )) : (
                  <tr><td className="schedule-no-results" colSpan={8}>Dokter tidak ditemukan. Coba kata kunci lain.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="cal-legend">
            <p className="muted small">
              Tanda “—” berarti tidak ada jam praktik tercatat pada hari tersebut. Untuk dokter tanpa jadwal tercatat, silakan buka profil atau konfirmasi melalui <a href="/kontak">kontak resmi</a>. Jadwal dapat berubah.
            </p>
            <a className="btn btn-gold btn-sm" href="/daftar">Daftar online</a>
          </div>
        </div>
      </section>
    </>
  );
}
