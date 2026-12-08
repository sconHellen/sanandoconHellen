import type { Metadata } from "next";
import { notFound } from "next/navigation";
import buttons from "@/components/Button.module.css";
import { getDb } from "@/db/client";
import { ACTION_LABEL, DEVICE_STATUS_LABEL, fmtDate, label, ORDER_STATUS_LABEL, PLAN_LABEL, SERVICE_LABEL, SUB_STATUS_LABEL } from "@/lib/admin/format";
import { isCourtesy, listAdminHistory, personDetail } from "@/lib/admin/ops";
import { HistoryTable } from "@/components/admin/HistoryTable";
import { CourtesyForm } from "@/components/admin/CourtesyForm";
import { requireAdmin } from "@/lib/admin/session";
import { approveDeviceAction, endSubscriptionAction, erasePersonAction, rejectDeviceAction, resendAccessLinkAction, revokeCourtesyAction, setSuspendedAction } from "../../../actions";
import styles from "../../panel.module.css";

export const metadata: Metadata = { title: "Persona" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function Person({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ enlace?: string; borrado?: string; cuenta?: string; plan?: string }> }) {
  await requireAdmin();
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { enlace, borrado, cuenta, plan } = await searchParams;
  const db = getDb();
  const p = await personDetail(db, id, new Date());
  if (!p) notFound();
  const { user } = p;
  const history = await listAdminHistory(db, 0, user.id);
  const live = !user.deletedAt;
  // Plans bought in Hotmart that still give (or may give) access: these can be cancelled here.
  const cancellable = p.subscriptions.filter((s) => !isCourtesy(s.hotmartSubscriberCode) && ["active", "past_due", "canceled"].includes(s.status));

  return (
    <>
      <h1>{user.name ?? user.email}</h1>
      {enlace === "enviado" ? <p className={styles.alert} role="status">Enlace de acceso enviado a {user.email}.</p> : null}
      {enlace === "error" ? <p className={styles.alert} role="alert">No se pudo enviar el enlace (¿la cuenta está borrada?).</p> : null}
      {borrado === "confirmacion" ? <p className={styles.alert} role="alert">Para borrar, escribe el correo exacto de la persona.</p> : null}
      {borrado === "error" ? <p className={styles.alert} role="alert">No se pudo borrar (las cuentas de administración no se borran desde aquí).</p> : null}
      {cuenta === "desactivada" ? <p className={styles.alert} role="status">Cuenta desactivada: ya no puede entrar y sus sesiones se cerraron.</p> : null}
      {cuenta === "activada" ? <p className={styles.alert} role="status">Cuenta activada: puede volver a entrar.</p> : null}
      {cuenta === "error" ? <p className={styles.alert} role="alert">No se pudo cambiar (las cuentas borradas o de administración no se cambian aquí).</p> : null}
      {plan === "cancelado" ? <p className={styles.alert} role="status">Plan cancelado. Recuerda cancelar también el cobro en Hotmart.</p> : null}
      {plan === "confirmacion" ? <p className={styles.alert} role="alert">Marca la casilla de confirmación para cancelar el plan.</p> : null}
      {plan === "error" ? <p className={styles.alert} role="alert">Ese plan ya no estaba activo.</p> : null}

      <div className={styles.grid2}>
        <section className={styles.card}>
          <h2>Datos</h2>
          <dl className={styles.dl}>
            <dt>Correo</dt>
            <dd>{user.email}</dd>
            <dt>Nombre</dt>
            <dd>{user.name ?? "—"}</dd>
            <dt>Alta</dt>
            <dd>{fmtDate(user.createdAt)}</dd>
            <dt>Cuenta</dt>
            <dd>{user.deletedAt ? "Borrada" : user.suspendedAt ? `Desactivada (${fmtDate(user.suspendedAt, false)})` : "Activa"}</dd>
            <dt>Permisos</dt>
            <dd>{p.entitlements.length ? p.entitlements.map((e) => e.key).join(", ") : "ninguno"}</dd>
            <dt>Documentos</dt>
            <dd>{p.legal.length ? p.legal.map((l) => `${l.kind} v${l.version} (${fmtDate(l.acceptedAt, false)})`).join(" · ") : "sin aceptar"}</dd>
            {user.deletedAt ? (
              <>
                <dt>Borrada</dt>
                <dd>{fmtDate(user.deletedAt)}</dd>
              </>
            ) : null}
          </dl>
          {user.deletedAt ? null : (
            <div className={styles.row}>
              <form action={resendAccessLinkAction}>
                <input type="hidden" name="id" value={user.id} />
                <button type="submit" className={`${buttons.primary} ${buttons.small}`}>
                  Reenviar enlace de acceso
                </button>
              </form>
              <a className={`${buttons.outline} ${buttons.small}`} href={`/admin/exportar/persona/${user.id}`}>
                Exportar sus datos (RGPD)
              </a>
            </div>
          )}
        </section>

        <section className={styles.card}>
          <h2>Dispositivos</h2>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Dispositivo</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Último uso</th>
                </tr>
              </thead>
              <tbody>
                {p.devices.map((d) => (
                  <tr key={d.id}>
                    <td>{d.label}</td>
                    <td>
                      {label(DEVICE_STATUS_LABEL, d.status)}
                      {d.status === "pending_review" ? (
                        <div className={styles.row}>
                          <form action={approveDeviceAction}>
                            <input type="hidden" name="id" value={d.id} />
                            <button type="submit" className={`${buttons.primary} ${buttons.small}`}>Aprobar</button>
                          </form>
                          <form action={rejectDeviceAction}>
                            <input type="hidden" name="id" value={d.id} />
                            <button type="submit" className={`${buttons.outline} ${buttons.small}`}>Rechazar</button>
                          </form>
                        </div>
                      ) : null}
                    </td>
                    <td>{fmtDate(d.lastSeenAt ?? d.createdAt)}</td>
                  </tr>
                ))}
                {p.devices.length ? null : (
                  <tr>
                    <td colSpan={3} className={styles.muted}>Todavía no ha entrado.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {live && !user.isAdmin ? (
        <section className={styles.card} aria-labelledby="acciones">
          <h2 id="acciones">Acciones</h2>
          <div className={styles.actions}>
            <form action={setSuspendedAction} className={styles.action}>
              <input type="hidden" name="id" value={user.id} />
              <input type="hidden" name="suspend" value={user.suspendedAt ? "0" : "1"} />
              <strong>{user.suspendedAt ? "Activar la cuenta" : "Desactivar la cuenta"}</strong>
              <p className={styles.muted}>
                {user.suspendedAt
                  ? "Podrá volver a entrar con un enlace de acceso. Sus planes siguen como estaban."
                  : "No podrá entrar ni recibir enlaces; se cierran sus sesiones. No toca planes ni cobros."}
              </p>
              <label className={styles.field}>
                Motivo (opcional)
                <input name="nota" maxLength={500} autoComplete="off" />
              </label>
              <button type="submit" className={`${user.suspendedAt ? buttons.primary : buttons.outline} ${buttons.small}`}>
                {user.suspendedAt ? "Activar" : "Desactivar"}
              </button>
            </form>

            {cancellable.map((s) => (
              <form key={s.id} action={endSubscriptionAction} className={styles.action}>
                <input type="hidden" name="id" value={s.id} />
                <input type="hidden" name="persona" value={user.id} />
                <strong>Cancelar plan · {label(PLAN_LABEL, s.planKey)}</strong>
                <p className={styles.muted}>
                  Quita al momento lo que desbloquea este plan. <strong>El cobro se cancela en Hotmart</strong>
                  {s.hotmartSubscriberCode ? ` (código ${s.hotmartSubscriberCode})` : ""}.
                </p>
                <label className={styles.field}>
                  Motivo (opcional)
                  <input name="nota" maxLength={500} autoComplete="off" />
                </label>
                <label className={styles.check}>
                  <input type="checkbox" name="confirmar" required /> Sí, cancelar este plan
                </label>
                <button type="submit" className={`${buttons.outline} ${buttons.small}`}>Cancelar plan</button>
              </form>
            ))}

            <div className={styles.action}>
              <strong>Eliminar la cuenta</strong>
              <p className={styles.muted}>Borrado definitivo (RGPD), al final de esta página.</p>
              <a className={`${buttons.outline} ${buttons.small}`} href="#borrar">Ir a eliminar</a>
            </div>
          </div>
        </section>
      ) : null}

      <section className={styles.card}>
        <h2>Suscripciones</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Plan</th>
                <th scope="col">Estado</th>
                <th scope="col">Pagado hasta</th>
                <th scope="col">Gracia hasta</th>
                <th scope="col">Código Hotmart</th>
              </tr>
            </thead>
            <tbody>
              {p.subscriptions.map((s) => (
                <tr key={s.id}>
                  <td>{isCourtesy(s.hotmartSubscriberCode) ? `Cortesía ${s.tier === "premium" ? "Premium" : "Bienestar"}` : label(PLAN_LABEL, s.planKey)}</td>
                  <td>
                    {isCourtesy(s.hotmartSubscriberCode)
                      ? s.status === "revoked"
                        ? "Quitada"
                        : s.currentPeriodEnd && s.currentPeriodEnd > new Date()
                          ? "Activa"
                          : "Terminada"
                      : label(SUB_STATUS_LABEL, s.status)}
                    {isCourtesy(s.hotmartSubscriberCode) && s.status !== "revoked" && s.currentPeriodEnd && s.currentPeriodEnd > new Date() ? (
                      <form action={revokeCourtesyAction}>
                        <input type="hidden" name="id" value={s.id} />
                        <button type="submit" className={`${buttons.outline} ${buttons.small}`}>Quitar cortesía</button>
                      </form>
                    ) : null}
                  </td>
                  <td>{fmtDate(s.currentPeriodEnd, false)}</td>
                  <td>{fmtDate(s.graceUntil, false)}</td>
                  <td>{isCourtesy(s.hotmartSubscriberCode) ? "— (cortesía)" : s.hotmartSubscriberCode ?? "—"}</td>
                </tr>
              ))}
              {p.subscriptions.length ? null : (
                <tr>
                  <td colSpan={5} className={styles.muted}>Sin suscripciones.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {p.orders.length ? (
          <>
            <h2>Pedidos</h2>
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">Servicio</th>
                    <th scope="col">Estado</th>
                    <th scope="col">Fecha</th>
                    <th scope="col">Transacción</th>
                  </tr>
                </thead>
                <tbody>
                  {p.orders.map((o) => (
                    <tr key={o.id}>
                      <td>{label(SERVICE_LABEL, o.serviceKey)}</td>
                      <td>{label(ORDER_STATUS_LABEL, o.status)}</td>
                      <td>{fmtDate(o.createdAt)}</td>
                      <td>{o.hotmartTransaction}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
      </section>

      {user.deletedAt ? null : (
        <details className={styles.card}>
          <summary>Dar acceso de cortesía</summary>
          <CourtesyForm email={user.email} />
        </details>
      )}

      <section className={styles.card}>
        <h2>Histórico</h2>
        <HistoryTable rows={history.rows} showPerson={false} />
      </section>

      <section className={styles.card}>
        <h2>Actividad reciente</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <tbody>
              {p.activity.map((a) => (
                <tr key={a.id}>
                  <td>{fmtDate(a.createdAt)}</td>
                  <td>{label(ACTION_LABEL, a.action)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {user.deletedAt || user.isAdmin ? null : (
        <section id="borrar" className={`${styles.card} ${styles.danger}`}>
          <h2>Eliminar la cuenta (RGPD)</h2>
          <p>
            Borra su correo, nombre, dispositivos, progreso y aceptaciones, y le quita el acceso al momento. Los registros de
            pago quedan sin datos personales. <strong>Antes, cancela su suscripción en Hotmart</strong>: si no, el próximo
            cobro volverá a crear la cuenta. No se puede deshacer.
          </p>
          <form action={erasePersonAction} className={styles.toolbar}>
            <input type="hidden" name="id" value={user.id} />
            <input type="hidden" name="email" value={user.email} />
            <label className={styles.field}>
              Escribe su correo para confirmar
              <input name="confirmacion" type="email" autoComplete="off" required />
            </label>
            <button type="submit" className={`${buttons.outline} ${buttons.small}`}>
              Borrar definitivamente
            </button>
          </form>
        </section>
      )}
    </>
  );
}
