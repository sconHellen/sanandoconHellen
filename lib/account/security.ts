/**
 * "Seguridad" in the account menu (decision of 2026-12-11): the devices of the account and a
 * short history of what happened to it, in words the person understands. Only their own rows.
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import * as schema from "../../db/schema.ts";
import type { Db } from "../../db/types.ts";

const { auditLog, devices } = schema;

/** Audit actions shown to the person, with how they read. Anything else stays internal. */
export const ACTIVITY_LABELS: Record<string, string> = {
  login: "Entraste a tu cuenta",
  device_added: "Entraste desde un dispositivo nuevo",
  device_revoked_by_owner: "Desconectaste un dispositivo con «No fui yo»",
  login_code_sent: "Pediste un código para entrar",
  login_code_wrong: "Se escribió un código equivocado",
  access_link_sent: "Te enviamos un enlace para entrar",
  legal_accepted: "Aceptaste los términos y las políticas",
  email_change_requested: "Pediste cambiar tu correo",
  email_changed: "Cambiaste tu correo",
  email_change_reverted: "Volviste a tu correo anterior con «No fui yo»",
  plan_canceled_by_member: "Cancelaste la renovación de tu plan",
  custom_brief_sent: "Enviaste el formulario de una meditación personalizada",
};

export interface DeviceRow {
  id: string;
  label: string;
  since: Date;
  lastSeen: Date | null;
  active: boolean;
  current: boolean;
}

export interface ActivityRow {
  id: string;
  what: string;
  /** Device label or masked email, when it helps to recognise it. */
  detail: string | null;
  at: Date;
}

export async function securityOverview(db: Db, userId: string, currentDeviceId: string, limit = 25): Promise<{ devices: DeviceRow[]; activity: ActivityRow[] }> {
  const [devs, events] = await Promise.all([
    db.select().from(devices).where(eq(devices.userId, userId)).orderBy(desc(devices.createdAt)).limit(20),
    db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.actorUserId, userId), inArray(auditLog.action, Object.keys(ACTIVITY_LABELS))))
      .orderBy(desc(auditLog.createdAt))
      .limit(limit),
  ]);
  const labelOf = new Map(devs.map((d) => [d.id, d.label]));
  return {
    devices: devs
      .filter((d) => d.status !== "revoked" || d.id === currentDeviceId)
      .map((d) => ({ id: d.id, label: d.label, since: d.createdAt, lastSeen: d.lastSeenAt, active: d.status !== "revoked", current: d.id === currentDeviceId })),
    activity: events.map((e) => {
      const meta = (e.metadata ?? {}) as Record<string, unknown>;
      const detail =
        e.subjectType === "device" && e.subjectId
          ? (labelOf.get(e.subjectId) ?? (typeof meta.label === "string" ? meta.label : null))
          : typeof meta.to === "string"
            ? `${typeof meta.from === "string" ? `${meta.from} → ` : ""}${meta.to}`
            : typeof meta.back === "string"
              ? meta.back
              : null;
      return { id: e.id, what: ACTIVITY_LABELS[e.action] ?? e.action, detail, at: e.createdAt };
    }),
  };
}
