import { FORM_SECTIONS, type Answers } from "../custom-meditation/form.ts";

// The member's sent form, in the form's night palette, drawn like the on-screen form (numbered sections, chips, answer boxes), locked.
// Email clients ignore <style> blocks and flexbox, so everything is inline styles and plain blocks.

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const label = (t: string) => `<div style="margin:16px 0 6px;font-size:14px;font-weight:700;color:#FFFFFF">${esc(t)}</div>`;

const chip = (t: string, on: boolean) =>
  on
    ? `<span style="display:inline-block;margin:0 6px 6px 0;padding:6px 12px;border-radius:999px;background:#FFD36E;border:1px solid #FFD36E;color:#1B1526;font-size:14px;font-weight:700">✓ ${esc(t)}</span>`
    : `<span style="display:inline-block;margin:0 6px 6px 0;padding:6px 12px;border-radius:999px;background:#231B33;border:1px solid #3D3354;color:#7D7299;font-size:14px">${esc(t)}</span>`;

const box = (v: string) =>
  v
    ? `<div style="padding:10px 14px;border-radius:14px;background:#1F1830;border:1px solid #3D3354;color:#EFE8FF;font-size:15px;line-height:1.5;white-space:pre-wrap">${esc(v)}</div>`
    : `<div style="padding:10px 14px;border-radius:14px;background:#1F1830;border:1px dashed #3D3354;color:#A99CD0;font-size:14px;font-style:italic">Sin respuesta</div>`;

export function formHtml(a: Answers): string {
  const sections = FORM_SECTIONS.map((s) => {
    const fields = s.fields
      .map((f) => {
        const v = a[f.id];
        if (f.kind === "check") {
          return `<div style="margin:12px 0 0;font-size:14px;color:#CFC4EA"><span style="display:inline-block;width:16px;height:16px;line-height:16px;text-align:center;border-radius:4px;background:#FFD36E;color:#1B1526;font-size:12px;margin-right:8px">✓</span>${esc(f.label)}</div>`;
        }
        if (f.kind === "choice") {
          const picked = Array.isArray(v) ? v : v ? [v] : [];
          return label(f.label) + `<div>${f.options.map((o) => chip(o, picked.includes(o))).join("")}</div>`;
        }
        return label(f.label) + box(typeof v === "string" ? v.trim() : "");
      })
      .join("");
    return `<div style="margin:0 0 16px;padding:20px;border-radius:22px;background:#2B2042;border:1px solid #3D3354">
<div><span style="display:inline-block;width:28px;height:28px;line-height:28px;text-align:center;border-radius:50%;background:#FFD36E;color:#1B1526;font-weight:700;font-size:14px;margin-right:10px">${s.n}</span><span style="font-family:Georgia,'Cormorant Garamond',serif;font-size:21px;color:#FFFFFF">${esc(s.title)}</span></div>
<div style="margin:4px 0 0 38px;font-size:13px;color:#CFC4EA">${esc(s.sub)}</div>${fields}</div>`;
  }).join("\n");
  return `<div style="margin:24px 0 8px"><span style="display:inline-block;padding:4px 12px;border-radius:999px;background:#2B2042;color:#FFD36E;border:1px solid #FFD36E;font-size:12px;font-weight:700">🔒 Formulario enviado · solo lectura</span></div>
<div style="padding:12px;border-radius:24px;background:#1B1526;color:#EFE8FF">${sections}</div>`;
}
