/**
 * Transactional email templates (Spanish, brand colours). Pure functions returning
 * subject/html/text; every dynamic value is escaped.
 */
import type { Answers } from "../custom-meditation/form.ts";
import { formHtml } from "./form-html.ts";
import { ACCESS } from "../../config/access.ts";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function layout(title: string, bodyHtml: string, unsubscribe?: { url: string; what: string }): string {
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#F8F3EA;font-family:'Nunito Sans',Segoe UI,Helvetica,Arial,sans-serif;color:#3A2C55">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F8F3EA;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFCF7;border:1px solid #E6DCEF;border-radius:24px">
<tr><td style="padding:32px 32px 8px;font-family:Georgia,'Cormorant Garamond',serif;font-size:24px;color:#3A2C55">Sanando con Hellen</td></tr>
<tr><td style="padding:8px 32px 32px;font-size:16px;line-height:1.6;color:#54466E">${bodyHtml}</td></tr>
</table>
<p style="max-width:520px;margin:16px auto 0;font-size:12px;line-height:1.5;color:#6E5C8C">Las meditaciones acompañan tu bienestar, pero no sustituyen la atención médica o psicológica.<br>Si tienes dudas, responde a este correo.${unsubscribe ? `<br>¿Prefieres no recibir ${esc(unsubscribe.what)}? <a href="${esc(unsubscribe.url)}" style="color:#6E5C8C">Darte de baja</a>.` : ""}</p>
</td></tr></table></body></html>`;
}

const button = (url: string, label: string) =>
  `<p style="margin:28px 0"><a href="${esc(url)}" style="display:inline-block;background:#4B3B6B;color:#FBF7F0;text-decoration:none;font-weight:700;padding:14px 28px;border-radius:999px">${esc(label)}</a></p>`;

const secondaryButton = (url: string, label: string) =>
  `<p style="margin:8px 0 20px"><a href="${esc(url)}" style="display:inline-block;border:2px solid #5B4880;color:#5B4880;text-decoration:none;font-weight:700;padding:10px 22px;border-radius:999px">${esc(label)}</a></p>`;

const LINK_HOURS = `${ACCESS.memberLinkHours} horas`;

/** "Sirve una vez y vence en 12 horas" plus a button to type the email again for a new access (owners, 2026-12-11). */
function linkExpiry(loginUrl: string) {
  return {
    html: `<p style="font-size:14px;margin-bottom:0">El enlace sirve <strong>una sola vez</strong> y vence en <strong>${LINK_HOURS}</strong>. Si ya venció, ingresa de nuevo tu correo para pedir un acceso nuevo:</p>${secondaryButton(loginUrl, "Ingresar mi correo")}`,
    text: `El enlace sirve una sola vez y vence en ${LINK_HOURS}. Si ya venció, ingresa de nuevo tu correo para pedir un acceso nuevo: ${loginUrl}`,
  };
}

export function accessLinkEmail(input: { name?: string | null; url: string; welcome: boolean }) {
  const hello = input.name ? `Hola, ${esc(input.name)}:` : "Hola:";
  const subject = input.welcome ? "Tu acceso a Sanando con Hellen" : "Tu enlace para entrar a Sanando con Hellen";
  const intro = input.welcome
    ? "Gracias por unirte. Tu espacio ya está listo: entra con este enlace desde el dispositivo donde vas a escuchar tus meditaciones."
    : "Pediste entrar a tu espacio. Usa este enlace desde el dispositivo donde quieres escuchar.";
  const expiry = linkExpiry(`${new URL(input.url).origin}/acceso/entrar`);
  const html = layout(
    subject,
    `<p>${hello}</p><p>${intro}</p>${button(input.url, "Entrar a mi espacio")}
${expiry.html}
<p style="font-size:14px">¿No lo pediste? Puedes ignorar este correo; nadie podrá entrar sin el enlace.</p>`,
  );
  const text = `${input.name ? `Hola, ${input.name}:` : "Hola:"}\n\n${intro}\n\nEntrar: ${input.url}\n\n${expiry.text}\n\n¿No lo pediste? Ignora este correo.`;
  return { subject, html, text };
}

export function loginCodeEmail(input: { name?: string | null; code: string; hours: number }) {
  const subject = `Tu código para entrar: ${input.code}`;
  const hello = input.name ? `Hola, ${esc(input.name)}:` : "Hola:";
  const days = input.hours % 24 === 0 ? `${input.hours / 24} días` : `${input.hours} horas`;
  const html = layout(
    subject,
    `<p>${hello}</p><p>Este es tu código para entrar a tu espacio en Sanando con Hellen:</p>
<p style="margin:24px 0;font-size:34px;font-weight:700;letter-spacing:8px;color:#3A2C55">${esc(input.code)}</p>
<p>Escríbelo en la página donde pusiste tu correo. Sirve <strong>una vez</strong> y vale <strong>${days}</strong>.</p>
<p style="font-size:14px">¿No lo pediste? Ignora este correo: sin el código nadie puede entrar. No lo compartas con nadie.</p>`,
  );
  const text = `${input.name ? `Hola, ${input.name}:` : "Hola:"}\n\nTu código para entrar a Sanando con Hellen: ${input.code}\n\nEscríbelo en la página donde pusiste tu correo. Sirve una vez y vale ${days}.\n\n¿No lo pediste? Ignora este correo. No lo compartas con nadie.`;
  return { subject, html, text };
}

export function newDeviceEmail(input: { name?: string | null; deviceLabel: string; when: Date; revokeUrl: string }) {
  const subject = "Tu cuenta se abrió en un nuevo dispositivo";
  const when = input.when.toLocaleString("es-ES", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Malta" });
  const hello = input.name ? `Hola, ${esc(input.name)}:` : "Hola:";
  const html = layout(
    subject,
    `<p>${hello}</p><p>Tu cuenta se abrió en <strong>${esc(input.deviceLabel)}</strong> el ${esc(when)} (hora de Malta). Tus otros dispositivos siguen conectados.</p>
<p>Si fuiste tú, no tienes que hacer nada.</p>
<p><strong>Si no fuiste tú</strong>, desconecta ese dispositivo ahora:</p>${button(input.revokeUrl, "No fui yo: desconectarlo")}
<p style="font-size:14px">Solo se desconecta ese dispositivo; los tuyos siguen funcionando.</p>`,
  );
  const text = `${input.name ? `Hola, ${input.name}:` : "Hola:"}\n\nTu cuenta se abrió en ${input.deviceLabel} el ${when} (hora de Malta). Tus otros dispositivos siguen conectados.\n\nSi no fuiste tú, desconéctalo: ${input.revokeUrl}`;
  return { subject, html, text };
}

/** "Cambiar mi correo", step 1: the code goes to the NEW address (proves it is the person's). */
export function emailChangeCodeEmail(input: { name?: string | null; code: string; minutes: number }) {
  const subject = `Tu código para cambiar tu correo: ${input.code}`;
  const hello = input.name ? `Hola, ${esc(input.name)}:` : "Hola:";
  const html = layout(
    subject,
    `<p>${hello}</p><p>Pediste usar este correo en tu cuenta de Sanando con Hellen. Escribe este código en la página de tu cuenta para confirmarlo:</p>
<p style="margin:24px 0;font-size:34px;font-weight:700;letter-spacing:8px;color:#3A2C55">${esc(input.code)}</p>
<p>Sirve <strong>una vez</strong> y vale <strong>${input.minutes} minutos</strong>.</p>
<p style="font-size:14px">¿No lo pediste? Ignora este correo: sin el código tu correo no se usa para nada.</p>`,
  );
  const text = `${input.name ? `Hola, ${input.name}:` : "Hola:"}\n\nTu código para cambiar tu correo en Sanando con Hellen: ${input.code}\n\nSirve una vez y vale ${input.minutes} minutos.\n\n¿No lo pediste? Ignora este correo.`;
  return { subject, html, text };
}

/** "Cambiar mi correo", done: a notice to the OLD address, with a way back if it was not them. */
export function emailChangedNoticeEmail(input: { name?: string | null; newEmail: string; when: Date; revertUrl: string; days: number }) {
  const subject = "El correo de tu cuenta cambió";
  const when = input.when.toLocaleString("es-ES", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Malta" });
  const hello = input.name ? `Hola, ${esc(input.name)}:` : "Hola:";
  const html = layout(
    subject,
    `<p>${hello}</p><p>El ${esc(when)} (hora de Malta) el correo de tu cuenta de Sanando con Hellen cambió a <strong>${esc(input.newEmail)}</strong>. Desde ahora entras y recibes los avisos en ese correo.</p>
<p>Si fuiste tú, no tienes que hacer nada.</p>
<p><strong>Si no fuiste tú</strong>, recupera tu cuenta: vuelve a este correo y se cierran todas las sesiones abiertas.</p>${button(input.revertUrl, "No fui yo: recuperar mi cuenta")}
<p style="font-size:14px">Este botón sirve una vez y durante ${input.days} días.</p>`,
  );
  const text = `${input.name ? `Hola, ${input.name}:` : "Hola:"}\n\nEl ${when} (hora de Malta) el correo de tu cuenta cambió a ${input.newEmail}.\n\nSi no fuiste tú, recupera tu cuenta: ${input.revertUrl}\n(Sirve una vez y durante ${input.days} días.)`;
  return { subject, html, text };
}

/** Admin panel sign-in (owners, 2026-12-11): a 6-digit code, no links. */
export function adminCodeEmail(input: { code: string; hours: number }) {
  const subject = `Tu código para el panel: ${input.code}`;
  const html = layout(
    subject,
    `<p>Hola:</p><p>Este es tu código para entrar al panel de administración de Sanando con Hellen:</p>
<p style="margin:24px 0;font-size:34px;font-weight:700;letter-spacing:8px;color:#3A2C55">${esc(input.code)}</p>
<p>Escríbelo en la página donde pusiste tu correo. Sirve <strong>una vez</strong> y vale <strong>${input.hours} horas</strong>; una vez dentro, la sesión dura una semana en ese dispositivo.</p>
<p style="font-size:14px">¿No lo pediste? Alguien escribió tu correo en la entrada del panel: no compartas el código y avisa a la otra persona administradora.</p>`,
  );
  const text = `Hola:\n\nTu código para entrar al panel de Sanando con Hellen: ${input.code}\n\nSirve una vez y vale ${input.hours} horas. La sesión dura una semana en ese dispositivo.\n\n¿No lo pediste? No compartas el código.`;
  return { subject, html, text };
}

/** After buying the personalised meditation: link to sign in and tell Hellen what to work on. */
export function customOrderEmail(input: { name?: string | null; url: string; loginUrl: string; dueDays: number }) {
  const subject = "Tu meditación personalizada: cuéntale a Hellen qué quieres trabajar";
  const hello = input.name ? `Hola, ${esc(input.name)}:` : "Hola:";
  const html = layout(
    subject,
    `<p>${hello}</p><p>Gracias por tu compra. Hellen va a crear una meditación solo para ti, con su voz y a partir de lo que estás viviendo.</p>
<p>Entra a tu espacio y cuéntale qué te gustaría trabajar:</p>${button(input.url, "Contarle a Hellen")}
<p>Tu meditación estará lista <strong>a más tardar ${input.dueDays} días</strong> después de que se lo cuentes. Te avisaremos por correo y la escucharás en <strong>Mi espacio</strong>.</p>
${linkExpiry(input.loginUrl).html}`,
  );
  const text = `${input.name ? `Hola, ${input.name}:` : "Hola:"}\n\nGracias por tu compra. Hellen va a crear una meditación solo para ti.\n\nEntra y cuéntale qué te gustaría trabajar: ${input.url}\n\nEstará lista a más tardar ${input.dueDays} días después de que se lo cuentes.\n\n${linkExpiry(input.loginUrl).text}`;
  return { subject, html, text };
}

/** Paid, but the form was not sent yet (one reminder, a few days after the purchase). */
export function customFormReminderEmail(input: { name?: string | null; url: string; loginUrl: string; dueDays: number; pack: boolean }) {
  const subject = "Hellen está esperando tu historia para crear tu meditación";
  const hello = input.name ? `Hola, ${esc(input.name)}:` : "Hola:";
  const what = input.pack ? "las meditaciones de tu paquete" : "tu meditación personalizada";
  const html = layout(
    subject,
    `<p>${hello}</p><p>Hace unos días compraste ${what}, y Hellen todavía no ha recibido tu formulario. Sin él no puede empezar: necesita saber cómo llegas, qué quieres trabajar y cómo te gustaría sentirte.</p>
<p>Te toma unos minutos:</p>${button(input.url, "Completar mi formulario")}
<p>Tu meditación estará lista <strong>a más tardar ${input.dueDays} días</strong> después de que lo envíes.${input.pack ? " Puedes pedir cada meditación del paquete cuando la necesites, durante un año." : ""}</p>
${linkExpiry(input.loginUrl).html}`,
  );
  const text = `${input.name ? `Hola, ${input.name}:` : "Hola:"}\n\nHace unos días compraste ${what}, y Hellen todavía no ha recibido tu formulario. Te toma unos minutos: ${input.url}\n\nTu meditación estará lista a más tardar ${input.dueDays} días después de que lo envíes.\n\n${linkExpiry(input.loginUrl).text}`;
  return { subject, html, text };
}

/** Premium: the meditation of this month can be asked for (one email per monthly cycle). */
export function customMonthOpenEmail(input: { name?: string | null; url: string; dueDays: number; yearlyLeft: number | null; unsubscribeUrl: string }) {
  const subject = input.yearlyLeft === null ? "Ya puedes pedir tu meditación personalizada de este mes" : "Ya puedes pedir tu próxima meditación personalizada";
  const hello = input.name ? `Hola, ${esc(input.name)}:` : "Hola:";
  const left = input.yearlyLeft === null ? "" : ` Te quedan <strong>${input.yearlyLeft}</strong> este año.`;
  const html = layout(
    subject,
    `<p>${hello}</p><p>Con tu plan Premium, Hellen puede crear ${input.yearlyLeft === null ? "este mes " : ""}una meditación solo para ti, a partir de tu historia, tus necesidades y tus intenciones.${left}</p>
<p>Entra a tu espacio y cuéntale qué te gustaría trabajar:</p>${button(input.url, "Pedir mi meditación")}
<p>Estará lista <strong>a más tardar ${input.dueDays} días</strong> después de que se lo cuentes, y la escucharás en <strong>Mi espacio</strong>.${input.yearlyLeft === null ? " Si este mes no la pides, no se acumula." : ""}</p>`,
    { url: input.unsubscribeUrl, what: "este aviso" },
  );
  const text = `${input.name ? `Hola, ${input.name}:` : "Hola:"}\n\nCon tu plan Premium, Hellen puede crear ${input.yearlyLeft === null ? "este mes " : ""}una meditación solo para ti.${input.yearlyLeft === null ? "" : ` Te quedan ${input.yearlyLeft} este año.`}\n\nCuéntale qué te gustaría trabajar: ${input.url}\n\nEstará lista a más tardar ${input.dueDays} días después.${input.yearlyLeft === null ? " Si este mes no la pides, no se acumula." : ""}\n\n¿Prefieres no recibir este aviso? Date de baja: ${input.unsubscribeUrl}`;
  return { subject, html, text };
}

/** Hellen delivered the personalised meditation. */
export function customReadyEmail(input: { name?: string | null; url: string }) {
  const subject = "Tu meditación personalizada está lista";
  const hello = input.name ? `Hola, ${esc(input.name)}:` : "Hola:";
  const html = layout(
    subject,
    `<p>${hello}</p><p>Hellen terminó tu meditación personalizada. Ya la puedes escuchar en tu espacio, las veces que quieras.</p>${button(input.url, "Escuchar mi meditación")}
<p style="font-size:14px">Busca un lugar tranquilo, usa audífonos si puedes y no la escuches mientras conduces.</p>`,
  );
  const text = `${input.name ? `Hola, ${input.name}:` : "Hola:"}\n\nHellen terminó tu meditación personalizada. Escúchala en tu espacio: ${input.url}\n\nNo la escuches mientras conduces.`;
  return { subject, html, text };
}

/** To Hellen: a brief arrived (marked when it contains crisis language). */
/** To the team: a person asked to change something of their personalised meditation. Reply-To is the person. */
export function customChangeNoticeEmail(input: { callName: string; accountEmail: string; message: string; afterDelivery: boolean; crisis: boolean; replyBy: Date; url: string }) {
  const subject = input.crisis
    ? `PRIORIDAD: pedido de cambio con señales de crisis (${input.callName})`
    : `Pedido de cambio de la meditación de ${input.callName}`;
  const by = input.replyBy.toLocaleDateString("es-ES", { dateStyle: "long", timeZone: "Europe/Malta" });
  const when = input.afterDelivery ? "ya entregada" : "todavía sin entregar";
  const crisisHtml = input.crisis ? "<p><strong>El texto contiene palabras de crisis.</strong> A la persona ya se le mostraron líneas de ayuda; revísalo cuanto antes.</p>" : "";
  const html = layout(
    subject,
    `<p>Hola:</p>${crisisHtml}<p><strong>${esc(input.accountEmail)}</strong> pide un cambio en la meditación de <strong>${esc(input.callName)}</strong> (${when}):</p>
<blockquote style="margin:16px 0;padding:12px 16px;border-left:3px solid #B9A3D6;background:#FBF7F0;white-space:pre-wrap">${esc(input.message)}</blockquote>
<p>Responde a este correo y le llega directamente a la persona. Le dijimos que le responderás <strong>a más tardar el ${esc(by)}</strong>.</p>
<p>Cuando le hayas respondido, márcalo como respondido en el panel; así podrá enviar otro si lo necesita.</p>${button(input.url, "Ver la meditación en el panel")}
<p style="font-size:13px;color:#6E5C8C">Contiene datos de salud y bienestar: no reenvíes este correo fuera del equipo.</p>`,
  );
  const text = `Hola:\n\n${input.crisis ? "El texto contiene palabras de crisis; revísalo cuanto antes.\n\n" : ""}${input.accountEmail} pide un cambio en la meditación de ${input.callName} (${when}):\n\n${input.message}\n\nResponde a este correo y le llega a la persona. Le dijimos que le responderás a más tardar el ${by}.\nCuando le respondas, márcalo como respondido en el panel: ${input.url}\n\nContiene datos de salud y bienestar: no reenvíes este correo fuera del equipo.`;
  return { subject, html, text };
}

export function customBriefNoticeEmail(input: { crisis: boolean; url: string; adminUrl: string; dueAt: Date; callName: string; attached: boolean; answers?: Answers }) {
  const subject = input.crisis
    ? `PRIORIDAD: pedido de meditación personalizada con señales de crisis (${input.callName})`
    : `Nuevo pedido de meditación personalizada: ${input.callName}`;
  const due = input.dueAt.toLocaleDateString("es-ES", { dateStyle: "long", timeZone: "Europe/Malta" });
  const lead = input.crisis
    ? "<strong>El texto contiene palabras de crisis.</strong> A la persona ya se le mostraron líneas de ayuda; revísalo cuanto antes."
    : "Llegó un nuevo pedido de meditación personalizada.";
  const attachedHtml = input.attached ? "<p>El formulario completo va abajo y también <strong>adjunto en PDF</strong>.</p>" : "";
  const html = layout(
    subject,
    `<p>Hola:</p><p>${lead}</p>
<p>Nombre en la meditación: <strong>${esc(input.callName)}</strong><br>Fecha límite de entrega: <strong>${esc(due)}</strong>.</p>${attachedHtml}
<p>También lo ves en el panel de administración, en <strong>Personalizadas</strong>. Desde ahí subes el audio cuando esté listo.</p>${button(input.url, "Ver el pedido en el panel")}
<p style="font-size:14px">Panel: <a href="${esc(input.adminUrl)}" style="color:#5B4880">${esc(input.adminUrl)}</a></p>
<p style="font-size:13px;color:#6E5C8C">Contiene datos de salud y bienestar: no reenvíes este correo fuera del equipo.</p>${input.answers ? formHtml(input.answers) : ""}`,
  );
  const text = `Hola:\n\n${input.crisis ? "El texto contiene palabras de crisis; revísalo cuanto antes." : "Llegó un nuevo pedido de meditación personalizada."}\n\nNombre en la meditación: ${input.callName}\nFecha límite: ${due}.\n${input.attached ? "\nEl formulario completo va adjunto en PDF.\n" : ""}\nVer el pedido en el panel (Personalizadas): ${input.url}\nPanel: ${input.adminUrl}\n\nContiene datos de salud y bienestar: no reenvíes este correo fuera del equipo.`;
  return { subject, html, text };
}
