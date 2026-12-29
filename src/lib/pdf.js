/**
 * Penulis PDF kecil tanpa dependensi.
 *
 * Dipakai layar /manajerial untuk mengekspor rekap SKM sebagai tabel A4
 * landscape (Helvetica, banyak halaman, baris zebra). Tidak ada pustaka PDF
 * yang ditambahkan ke bundel; isinya dibangun langsung dari operator PDF.
 */

const PAGE = { width: 842, height: 595 };
const MARGIN = 32;
const ROW_HEIGHT = 16;
const TABLE_TOP = 500;

/** Font standar PDF hanya WinAnsi; ganti karakter non-ASCII yang sering muncul. */
function ascii(value) {
  return String(value ?? "")
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u00b7/g, "-")
    .replace(/\u2265/g, ">=")
    .replace(/\u2264/g, "<=")
    .replace(/\u00d7/g, "x")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\u2026/g, "...")
    .replace(/[^\x20-\x7e]/g, "");
}

const literal = (value) => ascii(value).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");

/**
 * Lebar karakter Helvetica (em) per kelas — jauh lebih akurat dari rata-rata
 * datar 0,52×size yang bisa overflow pada teks kapital/lebar (W, M) di kolom
 * sempit, atau memotong terlalu pendek untuk teks sempit (i, l, spasi).
 */
function charWidth(char) {
  if (char === "W") return 0.944;
  if (char === "M") return 0.833;
  if (char === "m" || char === "w") return 0.833;
  if (char >= "A" && char <= "Z") return 0.72;
  if (char >= "0" && char <= "9") return 0.556;
  if ("iljtfI.,:;!'|".includes(char) || char === " ") return 0.278;
  if (char >= "a" && char <= "z") return 0.5;
  return 0.556;
}

const textWidth = (value, size) =>
  [...ascii(value)].reduce((sum, char) => sum + charWidth(char), 0) * size;

/** Potong teks agar lebar terukurnya muat dalam `width` (maks 3 char "..."). */
function fit(value, width, size) {
  const text = ascii(value);
  if (textWidth(text, size) <= width) return text;
  const dots = "...";
  const budget = width - textWidth(dots, size);
  let used = 0;
  let cut = 0;
  for (const char of text) {
    const next = used + charWidth(char) * size;
    if (next > budget) break;
    used = next;
    cut += 1;
  }
  return `${text.slice(0, Math.max(0, cut))}${dots}`;
}

function text(op, value, x, y, size, { bold = false, gray = 0 } = {}) {
  op.push(
    `BT /${bold ? "F2" : "F1"} ${size} Tf ${gray} ${gray} ${gray} rg ${x.toFixed(1)} ${y.toFixed(1)} Td (${literal(
      value
    )}) Tj ET`
  );
}

/**
 * @param {object} spec
 * @param {string} spec.title
 * @param {string} [spec.subtitle]
 * @param {string[]} [spec.meta]
 * @param {{label: string, width?: number}[]} spec.columns
 * @param {(string|number)[][]} spec.rows
 * @param {string} [spec.footer]
 * @returns {Blob} application/pdf
 */
export function tablePdf({ title, subtitle = "", meta = [], columns = [], rows = [], footer = "" }) {
  const tableWidth = PAGE.width - MARGIN * 2;
  const weight = columns.reduce((sum, column) => sum + (column.width || 1), 0) || 1;
  const widths = columns.map((column) => (tableWidth * (column.width || 1)) / weight);
  const columnX = widths.map((_, index) => MARGIN + widths.slice(0, index).reduce((sum, width) => sum + width, 0));

  const perPage = Math.max(8, Math.floor((TABLE_TOP - 56) / ROW_HEIGHT));
  const pages = [];
  for (let index = 0; index < Math.max(rows.length, 1); index += perPage) {
    pages.push(rows.slice(index, index + perPage));
  }

  const contents = pages.map((pageRows, pageIndex) => {
    const op = [];
    text(op, title, MARGIN, PAGE.height - 42, 14, { bold: true });
    if (subtitle) text(op, subtitle, MARGIN, PAGE.height - 58, 9, { gray: 0.35 });
    if (pageIndex === 0 && meta.length) {
      text(op, meta.join("  -  "), MARGIN, PAGE.height - 72, 8, { gray: 0.4 });
    }

    // Kepala tabel
    op.push(`0.93 0.94 0.96 rg ${MARGIN} ${TABLE_TOP - 4} ${tableWidth} ${ROW_HEIGHT} re f`);
    columns.forEach((column, index) => {
      text(op, fit(column.label, widths[index] - 8, 8), columnX[index] + 3, TABLE_TOP + 1, 8, { bold: true });
    });

    pageRows.forEach((row, rowIndex) => {
      const y = TABLE_TOP - ROW_HEIGHT * (rowIndex + 1) - 2;
      if (rowIndex % 2 === 1) {
        op.push(`0.975 0.978 0.985 rg ${MARGIN} ${y - 3} ${tableWidth} ${ROW_HEIGHT} re f`);
      }
      columns.forEach((column, index) => {
        const cell = row[index] === undefined || row[index] === null ? "" : row[index];
        text(op, fit(cell, widths[index] - 8, 8), columnX[index] + 3, y, 8);
      });
      op.push(
        `0.88 0.9 0.93 RG 0.4 w ${MARGIN} ${y - 4} m ${(MARGIN + tableWidth).toFixed(1)} ${y - 4} l S`
      );
    });

    const pageText = `Halaman ${pageIndex + 1} dari ${pages.length}`;
    if (footer) text(op, footer, MARGIN, 26, 7.5, { gray: 0.45 });
    text(op, pageText, PAGE.width - MARGIN - textWidth(pageText, 7.5), 26, 7.5, { gray: 0.45 });
    return op.join("\n");
  });

  const pageCount = contents.length;
  const objects = [];
  const add = (body) => {
    objects.push(body);
    return objects.length;
  };

  add("<< /Type /Catalog /Pages 2 0 R >>");
  add(""); // placeholder halaman, diisi setelah nomor objek diketahui
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");

  const kids = [];
  for (let index = 0; index < pageCount; index += 1) {
    const pageObj = objects.length + 1;
    add(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pageObj + 1} 0 R >>`
    );
    const content = contents[index];
    add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    kids.push(`${pageObj} 0 R`);
  }
  objects[1] = `<< /Type /Pages /Kids [${kids.join(" ")}] /Count ${pageCount} >>`;

  let body = "%PDF-1.4\n";
  const xrefOffsets = [];
  objects.forEach((object, index) => {
    xrefOffsets.push(body.length);
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  body += xrefOffsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;

  return new Blob([body], { type: "application/pdf" });
}

/** Unduh Blob di browser dengan nama berkas tertentu. */
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
