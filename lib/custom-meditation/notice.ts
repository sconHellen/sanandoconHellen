/**
 * The notice Hellen's team gets when a personalised-meditation form arrives: who receives it,
 * and the form itself as a PDF attachment. Pure module (unit-tested).
 */
import { textPdf, type PdfLine } from "../email/text-pdf.ts";
import { answerRows, FORM_SECTIONS, type Answers } from "./form.ts";

const list = (v: string | undefined) => (v ?? "").split(/[,\s]+/).map((e) => e.trim().toLowerCase()).filter(Boolean);

/**
 * Recipients: the admins (ADMIN_EMAILS) plus BRIEF_NOTICE_EMAILS (e.g. the sales inbox), without
 * duplicates. Addresses live in Vercel variables, not in this public repository.
 */
export function briefNoticeRecipients(env: Record<string, string | undefined> = process.env): string[] {
  return [...new Set([...list(env.ADMIN_EMAILS), ...list(env.BRIEF_NOTICE_EMAILS)])];
}

export interface BriefForPdf {
  callName: string;
  accountEmail: string;
  accountName: string | null;
  sentAt: Date;
  dueAt: Date;
  source: "premium" | "order";
  crisis: boolean;
  answers: Answers;
}

const fmt = (d: Date, time = true) =>
  d.toLocaleString("es-ES", { dateStyle: "long", ...(time ? { timeStyle: "short" } : {}), timeZone: "Europe/Malta" });

const slug = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "persona";

export function briefPdf(b: BriefForPdf): { filename: string; content: Buffer } {
  const lines: PdfLine[] = [
    { style: "title", text: "Formulario de meditación personalizada" },
    { style: "body", text: `Para: ${b.callName}` },
  ];
  if (b.crisis) {
    lines.push({ style: "label", text: "PRIORIDAD: el texto contiene palabras de crisis. A la persona ya se le mostraron líneas de ayuda." });
  }
  lines.push(
    { style: "label", text: "Cuenta" },
    { style: "body", text: b.accountName ? `${b.accountName} · ${b.accountEmail}` : b.accountEmail },
    { style: "label", text: "Enviado el" },
    { style: "body", text: `${fmt(b.sentAt)} (hora de Malta)` },
    { style: "label", text: "Fecha límite de entrega" },
    { style: "body", text: fmt(b.dueAt, false) },
    { style: "label", text: "Origen" },
    { style: "body", text: b.source === "premium" ? "Incluida en Premium" : "Compra en la tienda" },
  );
  const rows = answerRows(b.answers);
  for (const s of FORM_SECTIONS) {
    const mine = rows.filter((r) => r.section === s.title);
    if (!mine.length) continue;
    lines.push({ style: "heading", text: `${s.n}. ${s.title}` });
    for (const r of mine) lines.push({ style: "label", text: r.label }, { style: "body", text: r.value || "—" });
  }
  lines.push({
    style: "note",
    text: "Documento confidencial con datos de salud y bienestar. No lo reenvíes ni lo guardes fuera de los correos del equipo. Las respuestas se borran del sitio 6 meses después de la entrega.",
  });
  const day = b.sentAt.toISOString().slice(0, 10);
  return { filename: `formulario-${slug(b.callName)}-${day}.pdf`, content: textPdf(lines, { title: `Formulario de ${b.callName}` }) };
}
