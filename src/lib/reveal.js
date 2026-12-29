/**
 * Pengaman animasi masuk (.reveal).
 *
 * Situs PHP memasang IntersectionObserver sekali saat halaman dimuat. Di React
 * ada dua kondisi yang tidak dialami situs PHP:
 *   1. skrip main.js dimuat setelah render (bisa terlambat atau gagal), dan
 *   2. browser memulihkan posisi scroll saat reload, sehingga elemen di atas
 *      viewport tidak pernah "masuk" layar dan tetap transparan.
 * Fungsi ini menutup keduanya tanpa mengubah animasi aslinya.
 */
export function initReveal() {
  if (typeof window === "undefined") return () => {};

  const pending = () => document.querySelectorAll(".reveal:not(.is-visible)");
  const show = (el) => el.classList.add("is-visible");

  if (!("IntersectionObserver" in window)) {
    pending().forEach(show);
    return () => {};
  }

  // Elemen yang sudah terlewat (di atas viewport) langsung ditampilkan.
  pending().forEach((el) => {
    if (el.getBoundingClientRect().bottom <= 0) show(el);
  });

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        show(entry.target);
        observer.unobserve(entry.target);
      }
    },
    { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
  );

  pending().forEach((el) => observer.observe(el));

  // Jaring pengaman: bila main.js tidak sempat berjalan, konten tidak boleh
  // tertinggal dalam keadaan tak terlihat.
  const timer = setTimeout(() => {
    if (!document.querySelector(".reveal.is-visible")) pending().forEach(show);
  }, 2500);

  return () => {
    observer.disconnect();
    clearTimeout(timer);
  };
}
