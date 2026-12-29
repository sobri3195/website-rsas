/**
 * Kamus 5 bahasa untuk teks yang dirender lapisan React.
 *
 * Situs PHP (main.js) sudah punya kamusnya sendiri untuk header, footer, dan
 * konten halaman, dengan kunci localStorage yang sama (`rsau_lang`). Modul ini
 * melengkapinya untuk bagian yang dibuat React — hero beranda, strip status,
 * dan bottom navigation — supaya bahasa tidak tercampur saat pengguna berganti.
 *
 * Bahasa Indonesia adalah default.
 */

export const LANG_KEY = "rsau_lang";
export const DEFAULT_LANG = "id";

export const LANGS = [
  { code: "id", label: "ID", name: "Bahasa Indonesia", locale: "id-ID" },
  { code: "en", label: "EN", name: "English", locale: "en-GB" },
  { code: "ms", label: "MS", name: "Bahasa Melayu", locale: "ms-MY" },
  { code: "ja", label: "JA", name: "日本語", locale: "ja-JP" },
  { code: "ar", label: "AR", name: "العربية", locale: "ar-EG" },
];

const STRINGS = {
  id: {
    "hero.badge": "RUMAH SAKIT TNI AU · PANCORAN",
    "hero.titleLead": "IGD 24 jam & ",
    "hero.titleEm": "poliklinik spesialis",
    "hero.titleTail": " di Pancoran",
    "hero.lead":
      "RSAU Prof. dr. Abdulrachman Saleh melayani prajurit TNI AU, keluarga, dan " +
      "masyarakat umum — IGD 24 jam, 12 poliklinik spesialis, laboratorium, " +
      "radiologi, dan medical check-up di Jakarta Selatan.",
    "hero.ctaPrimary": "Daftar Online",
    "hero.ctaSecondary": "IGD 24 jam",
    "hero.ctaCallAria": "Telepon IGD",
    "strip.aria": "Status kesiapan layanan",
    "strip.ready": "{ready}/{total} layanan operasional",
    "strip.meta": "Status per {time} · IGD buka 24 jam",
    "strip.timeFallback": "hari ini",
    "strip.link": "Lihat status layanan",
    "tab.home": "Beranda",
    "tab.service": "Layanan",
    "tab.register": "Daftar",
    "tab.queue": "Antrean",
    "tab.contact": "Kontak",
    "tab.aria": "Navigasi cepat",
  },
  en: {
    "hero.badge": "AIR FORCE HOSPITAL · PANCORAN",
    "hero.titleLead": "24-hour ER & ",
    "hero.titleEm": "specialist clinics",
    "hero.titleTail": " in Pancoran",
    "hero.lead":
      "RSAU Prof. dr. Abdulrachman Saleh serves Air Force personnel, families, and " +
      "the public — a 24-hour ER, 12 specialist clinics, laboratory, radiology, and " +
      "medical check-up in South Jakarta.",
    "hero.ctaPrimary": "Register Online",
    "hero.ctaSecondary": "24-hour ER",
    "hero.ctaCallAria": "Call the emergency room",
    "strip.aria": "Service readiness status",
    "strip.ready": "{ready}/{total} services operational",
    "strip.meta": "Status as of {time} · ER open 24 hours",
    "strip.timeFallback": "today",
    "strip.link": "View service status",
    "tab.home": "Home",
    "tab.service": "Services",
    "tab.register": "Register",
    "tab.queue": "Queue",
    "tab.contact": "Contact",
    "tab.aria": "Quick navigation",
  },
  ms: {
    "hero.badge": "HOSPITAL TNI UDARA · PANCORAN",
    "hero.titleLead": "IGD 24 jam & ",
    "hero.titleEm": "klinik pakar",
    "hero.titleTail": " di Pancoran",
    "hero.lead":
      "RSAU Prof. dr. Abdulrachman Saleh berkhidmat untuk anggota TNI AU, keluarga, " +
      "dan orang awam — IGD 24 jam, 12 klinik pakar, makmal, radiologi, dan " +
      "pemeriksaan kesihatan di Jakarta Selatan.",
    "hero.ctaPrimary": "Daftar Dalam Talian",
    "hero.ctaSecondary": "IGD 24 jam",
    "hero.ctaCallAria": "Telefon IGD",
    "strip.aria": "Status kesiapan perkhidmatan",
    "strip.ready": "{ready}/{total} perkhidmatan beroperasi",
    "strip.meta": "Status pada {time} · IGD dibuka 24 jam",
    "strip.timeFallback": "hari ini",
    "strip.link": "Lihat status perkhidmatan",
    "tab.home": "Utama",
    "tab.service": "Perkhidmatan",
    "tab.register": "Daftar",
    "tab.queue": "Giliran",
    "tab.contact": "Hubungi",
    "tab.aria": "Navigasi pantas",
  },
  ja: {
    "hero.badge": "空軍病院 · パンコラン",
    "hero.titleLead": "24時間救急と",
    "hero.titleEm": "専門外来",
    "hero.titleTail": "（パンコラン）",
    "hero.lead":
      "RSAU Prof. dr. Abdulrachman Saleh は空軍関係者、ご家族、一般の方に診療を提供しています — " +
      "24時間救急、12の専門外来、検査室、放射線、人間ドックを南ジャカルタで。",
    "hero.ctaPrimary": "オンライン予約",
    "hero.ctaSecondary": "24時間救急",
    "hero.ctaCallAria": "救急へ電話",
    "strip.aria": "診療体制の状況",
    "strip.ready": "{ready}/{total} 診療科が稼働中",
    "strip.meta": "{time} 時点 · 救急は24時間対応",
    "strip.timeFallback": "本日",
    "strip.link": "診療状況を見る",
    "tab.home": "ホーム",
    "tab.service": "診療科",
    "tab.register": "予約",
    "tab.queue": "順番待ち",
    "tab.contact": "お問い合わせ",
    "tab.aria": "クイックナビ",
  },
  ar: {
    "hero.badge": "مستشفى سلاح الجو · بانكوران",
    "hero.titleLead": "طوارئ 24 ساعة و",
    "hero.titleEm": "العيادات التخصصية",
    "hero.titleTail": " في بانكوران",
    "hero.lead":
      "يخدم مستشفى RSAU البروفيسور د. عبد الرحمن صالح أفراد سلاح الجو وعائلاتهم والجمهور — " +
      "طوارئ 24 ساعة، و12 عيادة تخصصية، ومختبر، وأشعة، وفحص شامل في جنوب جاكرتا.",
    "hero.ctaPrimary": "التسجيل أونلاين",
    "hero.ctaSecondary": "طوارئ 24 ساعة",
    "hero.ctaCallAria": "اتصل بالطوارئ",
    "strip.aria": "حالة جاهزية الخدمات",
    "strip.ready": "{ready}/{total} خدمة تعمل",
    "strip.meta": "الحالة حتى {time} · الطوارئ مفتوحة 24 ساعة",
    "strip.timeFallback": "اليوم",
    "strip.link": "عرض حالة الخدمات",
    "tab.home": "الرئيسية",
    "tab.service": "الخدمات",
    "tab.register": "التسجيل",
    "tab.queue": "الطابور",
    "tab.contact": "اتصل بنا",
    "tab.aria": "تنقل سريع",
  },
};

const isKnown = (code) => LANGS.some((lang) => lang.code === code);

/** Bahasa aktif: pilihan tersimpan, atau Indonesia bila kosong/tidak dikenal. */
export function getLang() {
  try {
    const stored = localStorage.getItem(LANG_KEY);
    return isKnown(stored) ? stored : DEFAULT_LANG;
  } catch {
    return DEFAULT_LANG;
  }
}

export function localeOf(lang) {
  return LANGS.find((item) => item.code === lang)?.locale || LANGS[0].locale;
}

/** Terjemahkan satu kunci, dengan fallback ke Indonesia lalu ke kunci itu sendiri. */
export function t(lang, key, vars) {
  const dict = STRINGS[lang] || STRINGS[DEFAULT_LANG];
  let text = dict[key] ?? STRINGS[DEFAULT_LANG][key] ?? key;
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      text = text.replaceAll(`{${name}}`, String(value));
    }
  }
  return text;
}
