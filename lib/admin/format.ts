/** Spanish labels and formatting for the admin panel. */
export const fmtDate = (d: Date | string | null | undefined, withTime = true) =>
  d ? new Date(d).toLocaleString("es-ES", { dateStyle: "medium", ...(withTime ? { timeStyle: "short" } : {}), timeZone: "Europe/Malta" }) : "—";

export const PLAN_LABEL: Record<string, string> = {
  basic_monthly: "Bienestar mensual",
  basic_yearly: "Bienestar anual",
  premium_monthly: "Premium mensual",
  premium_yearly: "Premium anual",
  courtesy_basic_monthly: "Cortesía Bienestar mensual",
  courtesy_basic_yearly: "Cortesía Bienestar anual",
  courtesy_premium_monthly: "Cortesía Premium mensual",
  courtesy_premium_yearly: "Cortesía Premium anual",
};
export const SERVICE_LABEL: Record<string, string> = {
  custom_meditation: "Meditación creada para ti",
  custom_pack: "Paquete de 3 meditaciones",
  one_on_one: "Sesión 1 a 1",
  accompaniment: "Acompañamiento",
};
export const SUB_STATUS_LABEL: Record<string, string> = {
  active: "Activa",
  past_due: "Pago atrasado",
  canceled: "Cancelada",
  revoked: "Revocada",
  expired: "Vencida",
  courtesy_pending: "Pendiente",
  courtesy_active: "Activa",
  courtesy_ended: "Terminada",
};

/**
 * Status of a courtesy access as the panel shows it (owners, 2026-12-11). It is stored as a
 * non-renewing subscription ("canceled" with an end date), which must not read "Cancelada":
 * Pendiente until the person first signs in, Activa after, Terminada once the end date passes.
 */
export function courtesyStatusLabel(status: string, periodEnd: Date | null, signedIn: boolean, now: Date): string {
  if (status === "revoked") return "Quitada";
  if (!periodEnd || periodEnd <= now) return "Terminada";
  return signedIn ? "Activa" : "Pendiente";
}
export const ORDER_STATUS_LABEL: Record<string, string> = {
  approved: "Aprobado",
  refunded: "Reembolsado",
  chargeback: "Contracargo",
  canceled: "Cancelado",
  expired: "Vencido",
  disputed: "En reclamo",
};
export const EVENT_STATUS_LABEL: Record<string, string> = {
  pending: "Pendiente",
  processed: "Procesado",
  failed: "Falló",
  ignored: "Ignorado",
};
export const DEVICE_STATUS_LABEL: Record<string, string> = {
  active: "Activo",
  revoked: "Revocado",
  pending_review: "En revisión",
};
export const ACTION_LABEL: Record<string, string> = {
  login: "Entró",
  device_changed: "Cambió de dispositivo",
  device_change_pending: "Cambio de dispositivo en revisión",
  login_code_sent: "Código para entrar enviado",
  login_code_wrong: "Código para entrar incorrecto",
  device_added: "Entró desde otro dispositivo",
  device_revoked_by_owner: "Desconectó un dispositivo («No fui yo»)",
  legal_accepted: "Aceptó documentos legales",
  access_link_sent: "Enlace de acceso enviado",
  hotmart_event: "Aviso de Hotmart",
  hotmart_review: "Aviso de Hotmart para revisar",
  hotmart_daily: "Revisión diaria de Hotmart",
  hotmart_webhook_rejected: "Aviso rechazado (token inválido)",
  admin_login: "Panel: entró",
  admin_login_refused: "Panel: entrada rechazada",
  admin_code_sent: "Panel: código enviado",
  admin_code_wrong: "Panel: código equivocado",
  custom_change_requested: "Pidió un cambio de su meditación personalizada",
  admin_change_answered: "Panel: pedido de cambio respondido",
  admin_session_closed: "Panel: sesión cerrada desde Seguridad",
  admin_enroll_link_sent: "Panel: enlace para crear passkey",
  admin_login_link_sent: "Panel: enlace para entrar sin passkey",
  admin_passkey_added: "Panel: passkey añadida",
  admin_passkey_deleted: "Panel: passkey eliminada",
  admin_device_approved: "Panel: dispositivo aprobado",
  admin_device_rejected: "Panel: dispositivo rechazado",
  admin_access_link_resent: "Panel: enlace reenviado",
  admin_gdpr_export: "Panel: datos exportados (RGPD)",
  admin_gdpr_erase: "Panel: cuenta borrada (RGPD)",
  admin_hotmart_retry: "Panel: aviso reintentado",
  admin_gift_export: "Panel: lista del regalo descargada",
  admin_courtesy_granted: "Panel: acceso de cortesía",
  admin_courtesy_revoked: "Panel: cortesía quitada",
  admin_account_suspended: "Panel: cuenta desactivada",
  admin_account_activated: "Panel: cuenta activada",
  admin_plan_ended: "Panel: plan cancelado",
  admin_name_changed: "Panel: nombre cambiado",
  custom_brief_sent: "Contó qué quiere trabajar (personalizada)",
  admin_custom_delivered: "Panel: meditación personalizada entregada",
};
export const label = (map: Record<string, string>, key: string | null | undefined) => (key ? map[key] ?? key : "—");
export const formatMoney = (n: number) => n.toLocaleString("es-ES", { style: "currency", currency: "USD" });
