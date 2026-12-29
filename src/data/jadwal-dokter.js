/**
 * Jadwal praktik dokter untuk kalender /jadwal-dokter.
 *
 * Sumber: poster "Selamat bergabung dan bertugas" (13 dokter, November 2026)
 * untuk dokter yang posternya ada, dan tabel jadwal halaman dokter PHP untuk
 * sisanya. `day` memakai indeks Date#getDay: 0 Minggu … 6 Sabtu.
 */

export const DAY_NAMES = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
export const DAY_SHORT = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

export const POLI_COLORS = {
  "Penyakit Dalam": "#2f6f8f",
  Jantung: "#b3452f",
  Anak: "#2f8f6a",
  Obgyn: "#8f4f9f",
  Saraf: "#3f61b5",
  Bedah: "#8a6a2f",
  Mata: "#2f8f8a",
  Paru: "#6a7f3f",
  THT: "#9f5f2f",
  Urologi: "#4f6f9f",
  Gigi: "#7f5f9f",
};

const slot = (day, start, end) => ({ day, start, end });

export const DOCTORS = [
  {
    slug: "dr-ary-eko-arjuananto-sp-pd",
    name: "dr. Ary Eko Arjunanto, Sp.PD",
    poli: "Penyakit Dalam",
    room: "Poliklinik Spesialis Penyakit Dalam",
    photo: "/assets/img/foto-dokter-dr-ary-eko-arjuananto-sp-pd.webp",
    slots: [slot(3, "08:00", "10:00"), slot(4, "08:00", "10:00")],
  },
  {
    slug: "dr-ardi-sp-jp",
    name: "dr. Ardi Yudha, Sp.JP",
    poli: "Jantung",
    room: "Poliklinik Spesialis Jantung",
    photo: "/assets/img/foto-dokter-dr-ardi-sp-jp.webp",
    slots: [slot(5, "08:00", "10:00")],
  },
  {
    slug: "dr-hambrah-sri-atradewi",
    name: "dr. Hambrah Sri Atradewi, Sp.A",
    poli: "Anak",
    room: "Poliklinik Spesialis Anak",
    photo: "/assets/img/foto-dokter-dr-hambrah-sri-atradewi.webp",
    slots: [slot(1, "08:00", "11:00"), slot(2, "08:00", "11:00"), slot(4, "08:00", "11:00"), slot(5, "08:00", "11:00")],
  },
  {
    slug: "cinantya-dwi-jayanti",
    name: "dr. Cinantya Dwi Jayanti, Sp.OG",
    poli: "Obgyn",
    room: "Poliklinik Spesialis Obgyn",
    photo: "/assets/img/foto-dokter-cinantya-dwi-jayanti.webp",
    slots: [slot(1, "08:00", "11:00"), slot(2, "08:00", "11:00"), slot(3, "11:00", "15:00"), slot(5, "08:00", "12:00")],
  },
  {
    slug: "dr-widyo-pramono-sp-n",
    name: "dr. Widyo Pramono, Sp.N",
    poli: "Saraf",
    room: "Poliklinik Spesialis Saraf",
    photo: "/assets/img/foto-dokter-dr-widyo-pramono-sp-n.webp",
    slots: [slot(1, "11:00", "13:00"), slot(2, "11:00", "13:00"), slot(3, "11:00", "13:00"), slot(4, "11:00", "13:00"), slot(5, "11:00", "13:00")],
  },
  {
    slug: "dr-yongki-sp-b-et",
    name: "dr. Yongki, Sp.B-ET",
    poli: "Bedah",
    room: "Poliklinik Bedah Umum",
    photo: "/assets/img/foto-dokter-dr-yongki-sp-b-et.webp",
    slots: [slot(1, "08:00", "10:00"), slot(3, "08:00", "10:00")],
  },
  {
    slug: "dr-ferdik-sukma-wahyudin-sp-s",
    name: "dr. Ferdik Sukma Wahyudin, Sp.S",
    poli: "Saraf",
    room: "Poliklinik Spesialis Saraf",
    photo: "/assets/img/foto-dokter-dr-ferdik-sukma-wahyudin-sp-s.webp",
    slots: [slot(1, "08:00", "10:00"), slot(2, "10:00", "12:00"), slot(3, "10:00", "12:00"), slot(4, "10:00", "12:00"), slot(5, "10:00", "12:00")],
  },
  {
    slug: "dr-syahbudi-sp-m",
    name: "dr. Syahbudi Saleh, Sp.M",
    poli: "Mata",
    room: "Poliklinik Spesialis Mata",
    photo: "/assets/img/foto-dokter-dr-syahbudi-sp-m.webp",
    slots: [slot(3, "07:00", "10:00")],
  },
  {
    slug: "indarto-sigit",
    name: "dr. Indarto Sigit, Sp.P",
    poli: "Paru",
    room: "Poliklinik Spesialis Paru",
    photo: "/assets/img/foto-dokter-indarto-sigit.webp",
    slots: [slot(1, "08:00", "13:00"), slot(3, "08:00", "13:00"), slot(5, "08:00", "13:00")],
  },
  {
    slug: "dr-suhesti-sp-a",
    name: "dr. Suhesti, Sp.A",
    poli: "Anak",
    room: "Poliklinik Spesialis Anak",
    photo: "/assets/img/foto-dokter-dr-suhesti-sp-a.webp",
    slots: [slot(3, "08:00", "11:00")],
  },
  {
    slug: "dr-i-wayan-sumandyasa-sp-og",
    name: "dr. I Wayan Sumandyasa, Sp.OG",
    poli: "Obgyn",
    room: "Poliklinik Spesialis Obgyn",
    photo: "/assets/img/foto-dokter-dr-i-wayan-sumandyasa-sp-og.webp",
    slots: [slot(1, "11:00", "14:00"), slot(3, "08:00", "11:00"), slot(4, "08:00", "11:00")],
  },
  {
    slug: "dr-muslim-thaher-sp-pd",
    name: "dr. Muslim Thaher, Sp.PD",
    poli: "Penyakit Dalam",
    room: "Poliklinik Spesialis Penyakit Dalam",
    photo: "/assets/img/foto-dokter-dr-muslim-thaher-sp-pd.webp",
    slots: [slot(1, "07:00", "10:00"), slot(2, "07:00", "10:00"), slot(5, "07:00", "10:00")],
  },
  {
    slug: "dedi-purnomo",
    name: "dr. Dedi Purnomo, Sp.M",
    poli: "Mata",
    room: "Poliklinik Spesialis Mata",
    photo: "/assets/img/foto-dokter-dedi-purnomo.webp",
    slots: [slot(1, "09:00", "12:00"), slot(2, "09:00", "12:00"), slot(5, "09:00", "12:00")],
  },
  {
    slug: "dr-asnominanda-sp-tht-kl",
    name: "dr. Asnominanda, Sp.THT-KL",
    poli: "THT",
    room: "Poliklinik Spesialis THT-KL",
    slots: [slot(3, "08:00", "12:00"), slot(6, "08:00", "12:00")],
  },
  {
    slug: "dr-didik-kestito-sp-u",
    name: "dr. Didik Kestito, Sp.U",
    poli: "Urologi",
    room: "Poliklinik Spesialis Urologi",
    slots: [slot(2, "08:00", "10:00"), slot(4, "08:00", "10:00")],
  },
  {
    slug: "dr-ruth-sp-m",
    name: "dr. Ruth, Sp.M",
    poli: "Mata",
    room: "Poliklinik Spesialis Mata",
    slots: [slot(5, "08:00", "10:00")],
  },
  {
    slug: "pandu-azhar",
    name: "drg. Pandu Azhar",
    poli: "Gigi",
    room: "Poliklinik Gigi",
    slots: [slot(2, "08:00", "12:00"), slot(3, "08:00", "12:00"), slot(4, "08:00", "12:00"), slot(5, "08:00", "12:00")],
  },
];

export const POLI_LIST = [...new Set(DOCTORS.map((doctor) => doctor.poli))].sort();

export const minutes = (time) => {
  const [hour, minute] = time.split(":").map(Number);
  return hour * 60 + minute;
};

/** Label hari untuk satu dokter, mis. "Sen · Rab · Jum". */
export function dayLabel(doctor) {
  return [...new Set(doctor.slots.map((item) => item.day))]
    .sort()
    .map((day) => DAY_SHORT[day])
    .join(" · ");
}

export function slotsOf(slug) {
  const doctor = DOCTORS.find((item) => item.slug === slug);
  return doctor ? doctor.slots : [];
}
