import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import { loadContent } from "./lib/content";

/**
 * Konten situs dimuat sebagai chunk terpisah sebelum React dipasang. Selama
 * menunggu, HTML hasil prerender tetap tampil sehingga tidak ada layar kosong.
 *
 * Bila konten gagal dimuat, React TETAP dipasang: App menampilkan pemberitahuan
 * yang jelas dan memakai kembali HTML statis yang sudah ada di #root, sehingga
 * halaman tetap terbaca dan halaman modul (/masuk, /mutu, /ikp, /sigat, …)
 * tetap bisa dipakai. Tanpa ini kegagalan hanya tampak di konsol.
 */
const rootElement = document.getElementById("root");
// Simpan isi awal (header + konten + footer hasil prerender) sebelum React
// menggantinya, agar bisa ditampilkan lagi saat konten gagal diunduh.
const prerendered = rootElement ? rootElement.innerHTML : "";

function mount(contentError) {
  if (!rootElement) return;
  createRoot(rootElement).render(
    <React.StrictMode>
      <App contentError={contentError} prerendered={prerendered} />
    </React.StrictMode>
  );
}

loadContent()
  .then(() => mount(null))
  .catch((error) => {
    console.error("Konten situs gagal dimuat:", error);
    mount(error);
  });
