import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/**
 * Aset (/assets) adalah salinan persis folder public/assets situs PHP — 61 MB
 * gambar. Vite menyajikannya langsung dari public/ saat `vite dev`, jadi tidak
 * perlu menyalinnya lagi ke dist/ (hemat ruang dan waktu build). Untuk
 * produksi, sajikan isi public/assets di samping hasil build.
 */
export default defineConfig({
  plugins: [react()],
  build: {
    copyPublicDir: false,
  },
});
