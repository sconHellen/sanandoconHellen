/**
 * Minimal text-only PDF writer (no dependency, see DEPENDENCIES.md): A4 pages, Helvetica and
 * Helvetica-Bold, WinAnsi encoding (covers Spanish: accents, ñ, ¿ ¡, curly quotes, dashes).
 * Characters outside WinAnsi (e.g. emoji) are printed as "?". Used for the form attached to the
 * "new personalised meditation" notice, so it opens in any mail app.
 */

export type PdfStyle = "title" | "heading" | "label" | "body" | "note";

export interface PdfLine {
  style: PdfStyle;
  text: string;
}

const PAGE_W = 595;
const PAGE_H = 842;
const MARGIN = 56;

const STYLE: Record<PdfStyle, { font: "F1" | "F2"; size: number; before: number; color: string }> = {
  title: { font: "F2", size: 18, before: 0, color: "0.23 0.17 0.33" },
  heading: { font: "F2", size: 13, before: 14, color: "0.23 0.17 0.33" },
  label: { font: "F2", size: 10, before: 8, color: "0.33 0.27 0.43" },
  body: { font: "F1", size: 11, before: 2, color: "0.15 0.12 0.2" },
  note: { font: "F1", size: 9, before: 10, color: "0.43 0.36 0.55" },
};

// WinAnsi bytes 0x80–0x9F that differ from Latin-1.
const WIN_ANSI: Record<string, number> = {
  "€": 0x80, "‚": 0x82, "„": 0x84, "…": 0x85, "•": 0x95, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "–": 0x96, "—": 0x97, "™": 0x99,
};

/** Maps a string to WinAnsi bytes (as a latin1 string), escaped for a PDF literal string. */
function pdfString(s: string): string {
  let out = "";
  for (const ch of s.normalize("NFC")) {
    const c = ch.codePointAt(0)!;
    let b: number;
    if (WIN_ANSI[ch] !== undefined) b = WIN_ANSI[ch]!;
    else if (c < 0x20) b = 0x20;
    else if (c < 0x7f || (c >= 0xa0 && c <= 0xff)) b = c;
    else b = 0x3f; // "?"
    const chr = String.fromCharCode(b);
    out += chr === "\\" || chr === "(" || chr === ")" ? `\\${chr}` : chr;
  }
  return out;
}

/** Greedy word wrap by an approximate Helvetica average width (0.53 em). */
export function wrap(text: string, size: number, width = PAGE_W - 2 * MARGIN): string[] {
  const max = Math.max(10, Math.floor(width / (size * 0.53)));
  const lines: string[] = [];
  for (const para of text.replace(/\r\n?/g, "\n").split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      let w = word;
      while (w.length > max) {
        if (line) (lines.push(line), (line = ""));
        lines.push(w.slice(0, max));
        w = w.slice(max);
      }
      if (!line) line = w;
      else if (line.length + 1 + w.length <= max) line += ` ${w}`;
      else (lines.push(line), (line = w));
    }
    lines.push(line);
  }
  return lines;
}

export function textPdf(input: PdfLine[], meta: { title: string }): Buffer {
  // Lay out the lines into pages.
  const pages: string[][] = [[]];
  let y = PAGE_H - MARGIN;
  for (const item of input) {
    const st = STYLE[item.style];
    const leading = st.size * 1.35;
    y -= st.before;
    for (const line of wrap(item.text, st.size)) {
      if (y - leading < MARGIN) {
        pages.push([]);
        y = PAGE_H - MARGIN;
      }
      y -= leading;
      pages[pages.length - 1]!.push(`BT /${st.font} ${st.size} Tf ${st.color} rg ${MARGIN} ${y.toFixed(1)} Td (${pdfString(line)}) Tj ET`);
    }
  }

  // Objects: 1 catalog, 2 pages, 3 regular font, 4 bold font, 5 info, then page + content pairs.
  const objs: string[] = [];
  const kids = pages.map((_, i) => `${6 + i * 2} 0 R`).join(" ");
  objs.push("<< /Type /Catalog /Pages 2 0 R >>");
  objs.push(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
  objs.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
  objs.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
  objs.push(`<< /Title (${pdfString(meta.title)}) /Producer (Sanando con Hellen) >>`);
  pages.forEach((ops, i) => {
    const total = pages.length > 1 ? [`BT /F1 8 Tf 0.5 0.5 0.5 rg ${PAGE_W - MARGIN - 40} 30 Td (${i + 1} / ${pages.length}) Tj ET`] : [];
    const stream = [...ops, ...total].join("\n");
    objs.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${7 + i * 2} 0 R >>`);
    objs.push(`<< /Length ${Buffer.byteLength(stream, "latin1")} >>\nstream\n${stream}\nendstream`);
  });

  let out = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
  const offsets: number[] = [];
  objs.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out, "latin1"));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, "latin1");
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}
