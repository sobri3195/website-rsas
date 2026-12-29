/**
 * Foto dan jadwal praktik dokter di lapisan React (situs PHP tidak diubah).
 *
 * 1. Kartu di /dokter memakai foto baru (poster November 2026) dan label hari
 *    dari data jadwal terbaru.
 * 2. Halaman dokter individual menampilkan foto yang sama serta daftar jam
 *    praktik dari data itu (tabel lama di hasil ekspor PHP diganti).
 * 3. Unduhan jadwal lama (PDF) disembunyikan karena isinya sudah tidak sesuai.
 *
 * Kalender lengkap ada di halaman React /jadwal-dokter.
 */

import { DAY_NAMES, DOCTORS } from "../data/jadwal-dokter.js";

const ALIAS = {
  "dr-dedi-purnomo-sp-m": "dedi-purnomo",
};

const BY_SLUG = new Map(DOCTORS.map((doctor) => [doctor.slug, doctor]));

const normalize = (text) => (text || "").replace(/\s+/g, " ").trim();

const doctorFor = (path) => {
  const slug = path.replace("/dokter/", "");
  return BY_SLUG.get(ALIAS[slug] || slug);
};

const dayLabel = (doctor) =>
  [...new Set(doctor.slots.map((slot) => slot.day))]
    .sort()
    .map((day) => DAY_NAMES[day].slice(0, 3))
    .join(" · ");

export function applyScheduleOverrides(html, path) {
  if (typeof DOMParser === "undefined" || !html) return html;

  const isDoctorList = path === "/dokter";
  const isDoctorDetail = path.startsWith("/dokter/");
  const hasDownload = html.includes("jadwal-praktik-dokter.pdf");
  if (!isDoctorList && !isDoctorDetail && !hasDownload) return html;

  const doc = new DOMParser().parseFromString(`<div id="rsau-root">${html}</div>`, "text/html");
  const root = doc.getElementById("rsau-root");
  if (!root) return html;

  // Unduhan jadwal lama (PDF) dihapus agar tidak beredar jadwal usang.
  root.querySelectorAll("a[href*='jadwal-praktik-dokter.pdf']").forEach((link) => {
    const card = link.closest(".service-card") || link.closest(".doc-actions") || link;
    card.remove();
  });

  const setPhoto = (avatar, doctor, size) => {
    avatar.className = `doctor-avatar ${size} photo`;
    avatar.removeAttribute("style");
    let image = avatar.querySelector("img");
    if (!image) {
      image = doc.createElement("img");
      avatar.textContent = "";
      avatar.append(image);
    }
      image.removeAttribute("style");
      image.removeAttribute("srcset");
      image.style.cssText = "display:block;position:absolute;inset:0;width:100%;height:100%;max-width:none;object-fit:cover;object-position:center;border-radius:50%";
    image.setAttribute("src", doctor.photo);
    image.setAttribute("alt", `Foto ${doctor.name}`);
    image.setAttribute("width", "800");
    image.setAttribute("height", "1000");
    image.setAttribute("loading", size ? "eager" : "lazy");
    image.setAttribute("decoding", "async");
  };

  if (isDoctorList) {
    root.querySelectorAll("a.doctor-card").forEach((card) => {
      const doctor = doctorFor(card.getAttribute("href") || "");
      if (!doctor) return;

      const avatar = card.querySelector(".doctor-avatar");
      if (avatar && doctor.photo) setPhoto(avatar, doctor, "");

      const days = dayLabel(doctor);
      if (!days) return;
      let label = card.querySelector(".doctor-days");
      if (!label) {
        label = doc.createElement("p");
        label.className = "doctor-days";
        (card.querySelector(".doctor-spec") || card.querySelector("h3"))?.after(label);
      }
      label.textContent = days;
    });
  }

  if (isDoctorDetail) {
    const doctor = doctorFor(path);
    if (doctor) {
      const avatar = root.querySelector(".doctor-profile .doctor-avatar");
      if (avatar && doctor.photo) setPhoto(avatar, doctor, "lg");

      root.querySelectorAll(".card").forEach((card) => {
        const kicker = card.querySelector(".kicker");
        if (normalize(kicker?.textContent).toUpperCase() !== "JADWAL PRAKTIK") return;

        card.querySelector(".table")?.remove();
        card.querySelector(".slot-list")?.remove();
        card.querySelector(".muted")?.remove();

        const list = doc.createElement("ul");
        list.className = "slot-list";
        for (const slot of doctor.slots) {
          const item = doc.createElement("li");
          const day = doc.createElement("span");
          day.textContent = DAY_NAMES[slot.day];
          const time = doc.createElement("strong");
          time.textContent = `${slot.start}–${slot.end}`;
          item.append(day, time);
          list.append(item);
        }
        card.append(list);

        const note = doc.createElement("p");
        note.className = "muted small";
        note.innerHTML = `${doctor.room} · <a href="/jadwal-dokter">lihat kalender praktik</a>`;
        card.append(note);
      });
    }
  }

  return root.innerHTML;
}
