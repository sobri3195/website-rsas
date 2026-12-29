import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const publicDir = join(root, "public");
const output = join(root, "upload-subdomain");
const rel = relative(root, output);

if (!existsSync(join(dist, "index.html"))) {
  throw new Error("Hasil build tidak ditemukan. Jalankan npm run build terlebih dahulu.");
}
if (rel.startsWith(`..${sep}`) || rel === ".." || resolve(root, rel) !== output) {
  throw new Error("Lokasi folder upload di luar folder proyek.");
}

// Hapus hanya paket hasil generate yang lokasinya sudah dipastikan di root proyek.
rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });
cpSync(dist, output, { recursive: true });
// vite.config.js tidak menyalin public saat build; aset situs dan dokumen perlu ikut.
cpSync(publicDir, output, { recursive: true, force: true });

writeFileSync(
  join(output, "index.php"),
  `<?php\n$index = __DIR__ . '/index.html';\nif (!is_file($index)) {\n    http_response_code(500);\n    exit('Build website tidak ditemukan.');\n}\nreadfile($index);\n`,
  "utf8"
);

writeFileSync(
  join(output, ".htaccess"),
  `DirectoryIndex index.php index.html\n\nRewriteEngine On\n\n# File dan folder statis (termasuk halaman hasil prerender) dilayani langsung.\nRewriteCond %{REQUEST_FILENAME} -f [OR]\nRewriteCond %{REQUEST_FILENAME} -d\nRewriteRule ^ - [L]\n\n# Rute lain diarahkan ke aplikasi React melalui front controller PHP.\nRewriteRule ^ index.php [L]\n`,
  "utf8"
);

const siteUrl = (process.env.SITE_URL || "https://rsau-abdulrachman.id").replace(/\/+$/, "");
writeFileSync(
  join(output, "PETUNJUK-UPLOAD.txt"),
  `PAKET WEBSITE RSAU — SHARED HOSTING\n\n` +
  `1. Pastikan PHP dan mod_rewrite aktif pada server.\n` +
    `2. Unggah ISI folder ini (termasuk index.php dan .htaccess), bukan folder pembungkusnya, ke document root.\n` +
    `3. Buka situs dengan HTTPS.\n\n` +
    `Backend: formulir, login, dan data pegawai memakai Neon. URL endpoint dibenamkan saat build; shared hosting hanya menyajikan frontend. Pastikan VITE_NEON_URL dan, bila perlu, VITE_NEON_AUTH_URL sudah diatur pada .env sebelum membuat ulang paket.\n\n` +
    `Domain kanonis saat paket ini dibuat: ${siteUrl}\n` +
    `Untuk memakai subdomain sebagai domain kanonis dan sitemap, atur SITE_URL sebelum menjalankan npm run package:shared-hosting, lalu unggah paket hasil baru.\n\n` +
    `Dibuat oleh scripts/package-shared-hosting.mjs. Jangan mengunggah .env atau berkas sumber proyek.\n`,
  "utf8"
);

console.log(`Paket siap di: ${output}`);
