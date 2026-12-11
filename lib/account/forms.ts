/**
 * "Mis formularios" (decision of 2026-12-11): every personalised meditation of the person, each
 * with its own link — the sent form (/miembros/formulario/<id>) or the form still to fill in
 * (/miembros/personalizada/<order id | premium>). Pure, over what the service already returns.
 */
import type { Answers } from "../custom-meditation/form.ts";
import type { MemberCustomOrder, MemberPremiumBrief } from "../custom-meditation/service.ts";

export type FormStatus = "to_fill" | "in_progress" | "ready";

export interface FormRow {
  key: string;
  /** Sent forms only: the meditation id (its page). */
  id: string | null;
  source: "shop" | "pack" | "premium";
  status: FormStatus;
  /** "Para Sol" once sent. */
  callName: string | null;
  intention: string | null;
  answers: Answers | null;
  sentAt: Date | null;
  dueAt: Date | null;
  deliveredAt: Date | null;
  crisis: boolean;
  scene: boolean;
  href: string;
}

type Brief = NonNullable<MemberCustomOrder["brief"]> | MemberPremiumBrief;

function sent(key: string, source: FormRow["source"], b: Brief): FormRow {
  return {
    key,
    id: b.id,
    source,
    status: b.deliveredAt ? "ready" : "in_progress",
    callName: b.callName,
    intention: b.intention,
    answers: b.answers,
    sentAt: b.briefAt,
    dueAt: b.dueAt,
    deliveredAt: b.deliveredAt,
    crisis: b.crisis,
    scene: b.scene,
    href: `/miembros/formulario/${b.id}`,
  };
}

function toFill(key: string, source: FormRow["source"], slot: string): FormRow {
  return { key, id: null, source, status: "to_fill", callName: null, intention: null, answers: null, sentAt: null, dueAt: null, deliveredAt: null, crisis: false, scene: false, href: `/miembros/personalizada/${slot}` };
}

/** Forms to fill in first, then the sent ones, newest first. */
export function formsList(orders: MemberCustomOrder[], premiumBriefs: MemberPremiumBrief[], premiumCanRequest: boolean): FormRow[] {
  const open: FormRow[] = [];
  const done: FormRow[] = [];
  if (premiumCanRequest) open.push(toFill("premium", "premium", "premium"));
  for (const o of orders) {
    const source = o.pack ? "pack" : "shop";
    if (o.brief) done.push(sent(o.key, source, o.brief));
    else open.push(toFill(o.key, source, o.orderId));
  }
  for (const b of premiumBriefs) done.push(sent(b.id, "premium", b));
  done.sort((a, b) => (b.sentAt?.getTime() ?? 0) - (a.sentAt?.getTime() ?? 0));
  return [...open, ...done];
}

export const FORM_SOURCE: Record<FormRow["source"], string> = {
  shop: "Compra",
  pack: "Paquete de 3",
  premium: "Incluida en Premium",
};

export const FORM_STATUS: Record<FormStatus, string> = {
  to_fill: "Por completar",
  in_progress: "Hellen la está creando",
  ready: "Lista para escuchar",
};
