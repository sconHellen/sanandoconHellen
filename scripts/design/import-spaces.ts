/**
 * Imports Hellen's space designs (design/meditaciones/<space>/index.html + escenas/*.html):
 *
 *  1. Copies the texts and colours of every meditation (description, "Lo que te puede regalar",
 *     "Un dato curioso", suggested song, sky colours, chapters, lines) into
 *     content/meditations.json. Audio fields (voice file, own music, ducking envelope) are kept.
 *  2. Writes each meditation's animated scene to content/escenas/<id>.html, without the links
 *     to Google Fonts (privacy: no third-party requests) — the scene only paints the stage.
 *
 * Usage: npm run design:espacios   (run again whenever Hellen sends new versions)
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DESIGN = "design/meditaciones";
const DATA = "content/meditations.json";
const OUT = "content/escenas";

interface DesignMeditation {
  id: string;
  n: string;
  c: string;
  p: string;
  d: string;
  sug?: string;
  top: number[];
  bot: number[];
  a: string;
  sc?: string;
  end: number;
  ch: [number, string][];
  ln: [number, string][];
  ben?: string[];
  dato?: string;
}

/** The MEDS array of a space page (a JSON literal inside its script). */
export function designMeditations(html: string): DesignMeditation[] {
  const m = /const MEDS=(\[[\s\S]*?\]);\s*\n/.exec(html) ?? /const MEDS=(\[[\s\S]*?\]);/.exec(html);
  if (!m?.[1]) throw new Error("MEDS not found");
  return JSON.parse(m[1]) as DesignMeditation[];
}

/** Removes the Google Fonts preconnect/stylesheet links from a scene. */
export function sanitizeScene(html: string): string {
  return html.replace(/<link\b[^>]*fonts\.(?:googleapis|gstatic)\.com[^>]*>\s*/g, "");
}

function main() {
  const data = JSON.parse(readFileSync(DATA, "utf8")) as {
    meditations: Record<string, Record<string, unknown> & { scene: string }>;
  };
  mkdirSync(OUT, { recursive: true });
  const report: string[] = [];

  for (const space of readdirSync(DESIGN, { withFileTypes: true })) {
    if (!space.isDirectory()) continue;
    let html: string;
    try {
      html = readFileSync(join(DESIGN, space.name, "index.html"), "utf8");
    } catch {
      continue;
    }
    if (!html.includes("const MEDS=")) continue; // "Espacio para meditar" / "para respirar"
    for (const d of designMeditations(html)) {
      const cur = data.meditations[d.id];
      if (!cur) {
        report.push(`  ? ${d.id} (${space.name}) is not in the catalogue — skipped`);
        continue;
      }
      Object.assign(cur, { n: d.n, p: d.p, d: d.d, a: d.a, top: d.top, bot: d.bot, end: d.end, ch: d.ch, ln: d.ln });
      if (d.ben) cur.ben = d.ben;
      if (d.dato !== undefined) cur.dato = d.dato;
      if (d.sug) cur.sug = d.sug;
      const sceneFile = (d.sc ?? `escenas/${d.id}.html`).replace(/^escenas\//, "");
      let scene: string;
      try {
        scene = readFileSync(join(DESIGN, space.name, "escenas", sceneFile), "utf8");
      } catch {
        report.push(`  ! ${d.id}: scene ${sceneFile} missing`);
        continue;
      }
      if (!scene.includes("addEventListener('message'")) report.push(`  ! ${d.id}: ${sceneFile} is not an embeddable scene`);
      writeFileSync(join(OUT, `${d.id}.html`), sanitizeScene(scene));
      cur.scene = sceneFile;
      report.push(`  ✓ ${d.id} (${space.name})`);
    }
  }
  writeFileSync(DATA, `${JSON.stringify(data, null, 1)}\n`);
  console.log(`Spaces imported:\n${report.join("\n")}`);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
