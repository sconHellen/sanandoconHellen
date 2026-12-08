/**
 * Where each audio lives in storage (one place; pure).
 *
 *   meditaciones/<espacio>/<id>/voz.mp4 · musica.mp4
 *   fondos/<archivo>                      songs (.mp3) and ambiences (.mp4), shared by everything
 *   respiraciones/palabras.mp3 · cierre.mp3 · intros/<id>.mp3
 */

/** "Mañanas cortas" → "mananas-cortas". */
export function folderName(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export const meditationKey = (m: { id: string; group: string }, kind: "voz" | "musica") =>
  `meditaciones/${folderName(m.group)}/${m.id}/${kind}.mp4`;
export const soundKey = (file: string) => `fondos/${file}`;
export const WORDS_KEY = "respiraciones/palabras.mp3";
export const CLOSE_KEY = "respiraciones/cierre.mp3";
export const introKey = (id: string) => `respiraciones/intros/${id}.mp3`;
