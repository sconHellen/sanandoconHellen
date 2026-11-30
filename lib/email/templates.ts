/**
 * Transactional email templates (Spanish, brand colours). Pure functions returning
 * subject/html/text; every dynamic value is escaped.
 */
import { ACCESS } from "../../config/access.ts";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function layout(title: string, bodyHtml: string): string {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#F8F3EA;font-family:'Nunito Sans',Segoe UI,Helvetica,Arial,sans-serif;color:#3A2C55">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F8F3EA;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFCF7;border:1px solid #E6DCEF;border-radius:24px">
<tr><td style="padding:32px 32px 8px;font-family:Georgia,'Cormorant Garamond',serif;font-size:24px;color:#3A2C55">Sanando con Hellen</td></tr>
<tr><td style="padding:8px 32px 32px;font-size:16px;line-height:1.6;color:#54466E">${bodyHtml}</td></tr>
</table>
<p style="max-width:520px;margin:16px auto 0;font-size:12px;line-height:1.5;color:#6E5C8C">Las meditaciones acompañan tu bienestar, pero no sustituyen la atención médica o psicológica.<br>Si tienes dudas, responde a este correo.</p>
</td></tr></table></body></html>`;
}

const button = (url: string, label: string) =>
  `<p style="margin:28px 0"><a href="${esc(url)}" style="display:inline-block;background:#4B3B6B;color:#FBF7F0;text-decoration:none;font-weight:700;padding:14px 28px;border-radius:999px">${esc(label)}</a></p>`;

export function accessLinkEmail(input: { name?: string | null; url: string; welcome: boolean }) {
  const hello = input.name ? `Hola, ${esc(input.name)}:` : "Hola:";
  const subject = input.welcome ? "Tu acceso a Sanando con Hellen" : "Tu enlace para entrar a Sanando con Hellen";
  const intro = input.welcome
    ? "Gracias por unirte. Tu espacio ya está listo: entra con este enlace desde el dispositivo donde vas a escuchar tus meditaciones."
    : "Pediste entrar a tu espacio. Usa este enlace desde el dispositivo donde quieres escuchar.";
  const html = layout(
    subject,
    `<p>${hello}</p><p>${intro}</p>${button(input.url, "Entrar a mi espacio")}
<p style="font-size:14px">El enlace sirve <strong>una sola vez</strong> y vence en <strong>${ACCESS.linkMinutes} minutos</strong>. Tu cuenta funciona en un dispositivo a la vez: si entras desde uno nuevo, el anterior se desconecta.</p>
<p style="font-size:14px">¿No lo pediste? Puedes ignorar este correo; nadie podrá entrar sin el enlace.</p>`,
  );
  const text = `${input.name ? `Hola, ${input.name}:` : "Hola:"}\n\n${intro}\n\nEntrar: ${input.url}\n\nEl enlace sirve una sola vez y vence en ${ACCESS.linkMinutes} minutos. Tu cuenta funciona en un dispositivo a la vez.\n\n¿No lo pediste? Ignora este correo.`;
  return { subject, html, text };
}

export function newDeviceEmail(input: { name?: string | null; deviceLabel: string; when: Date; revokeUrl: string }) {
  const subject = "Tu cuenta se abrió en un nuevo dispositivo";
  const when = input.when.toLocaleString("es-ES", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Malta" });
  const hello = input.name ? `Hola, ${esc(input.name)}:` : "Hola:";
  const html = layout(
    subject,
    `<p>${hello}</p><p>Tu cuenta se abrió en <strong>${esc(input.deviceLabel)}</strong> el ${esc(when)} (hora de Malta). El dispositivo anterior se desconectó.</p>
<p>Si fuiste tú, no tienes que hacer nada.</p>
<p><strong>Si no fuiste tú</strong>, desconecta ese dispositivo ahora:</p>${button(input.revokeUrl, "No fui yo: desconectarlo")}
<p style="font-size:14px">Después pide un nuevo enlace de acceso desde tu dispositivo de siempre.</p>`,
  );
  const text = `${input.name ? `Hola, ${input.name}:` : "Hola:"}\n\nTu cuenta se abrió en ${input.deviceLabel} el ${when} (hora de Malta). El dispositivo anterior se desconectó.\n\nSi no fuiste tú, desconéctalo: ${input.revokeUrl}`;
  return { subject, html, text };
}

export function adminEnrollEmail(input: { url: string }) {
  const subject = "Activa tu acceso al panel de administración";
  const html = layout(
    subject,
    `<p>Hola:</p><p>Con este enlace creas tu <strong>passkey</strong> (la huella, la cara o el PIN de tu dispositivo) para entrar al panel de administración de Sanando con Hellen.</p>${button(input.url, "Crear mi passkey")}
<p style="font-size:14px">Sirve <strong>una sola vez</strong> y vence en <strong>${ACCESS.linkMinutes} minutos</strong>. Ábrelo en el dispositivo que vas a usar.</p>
<p style="font-size:14px">¿No lo pediste? Ignora este correo: sin tu dispositivo nadie puede entrar.</p>`,
  );
  const text = `Hola:\n\nCrea tu passkey para el panel de administración: ${input.url}\n\nSirve una sola vez y vence en ${ACCESS.linkMinutes} minutos.\n\n¿No lo pediste? Ignora este correo.`;
  return { subject, html, text };
}
