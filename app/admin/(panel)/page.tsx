import type { Metadata } from "next";
import Link from "next/link";
import buttons from "@/components/Button.module.css";
import { PLANS } from "@/config/plans";
import { getDb } from "@/db/client";
import { fmtDate, formatMoney, PLAN_LABEL } from "@/lib/admin/format";
import { pendingDevices, summary } from "@/lib/admin/ops";
import { requireAdmin } from "@/lib/admin/session";
import { openChanges } from "@/lib/custom-meditation/changes";
import { pendingCustomCount } from "@/lib/custom-meditation/service";
import { approveDeviceAction, rejectDeviceAction } from "../actions";
import styles from "./panel.module.css";

export const metadata: Metadata = { title: "Resumen" };

export default async function Summary() {
  await requireAdmin();
  const db = getDb();
  const now = new Date();
  const [s, pending, custom, changes] = await Promise.all([summary(db, now), pendingDevices(db), pendingCustomCount(db), openChanges(db)]);
  return (
    <>
      <h1>Resumen</h1>
      {custom ? (
        <p className={styles.alert} role="status">
          Hay {custom} meditación(es) personalizada(s) por entregar. <Link href="/admin/personalizadas">Verlas</Link>
        </p>
      ) : null}
      {changes.length ? (
        <p className={styles.alert} role="status">
          Hay {changes.length} pedido(s) de cambio sin responder.{" "}
          <Link href={changes.length === 1 ? `/admin/personalizadas/${changes[0]!.customId}#cambios` : "/admin/personalizadas"}>Verlos</Link>
        </p>
      ) : null}
      {s.failedEvents ? (
        <p className={styles.alert} role="status">
          Hay {s.failedEvents} aviso(s) de Hotmart que fallaron. <Link href="/admin/hotmart?estado=failed">Revisarlos</Link>
        </p>
      ) : null}

      <section className={styles.stats} aria-label="Cifras">
        <div className={styles.stat}>
          <strong>{s.activeTotal}</strong>
          <span>personas con plan activo</span>
        </div>
        <div className={styles.stat}>
          <strong>{formatMoney(s.monthlyRevenue)}</strong>
          <span>ingreso mensual estimado</span>
        </div>
        <div className={styles.stat}>
          <strong>{s.newThisMonth}</strong>
          <span>suscripciones nuevas este mes</span>
        </div>
        <div className={styles.stat}>
          <strong>{s.endedThisMonth}</strong>
          <span>bajas este mes</span>
        </div>
        <div className={styles.stat}>
          <strong>{s.ordersThisMonth}</strong>
          <span>pedidos este mes</span>
        </div>
        <div className={styles.stat}>
          <strong>{s.courtesyActive}</strong>
          <span>cortesías activas (no son ventas)</span>
        </div>
        <div className={styles.stat}>
          <strong>{s.gifts.month}</strong>
          <span>regalos este mes ({s.gifts.total} en total)</span>
        </div>
      </section>

      <section className={styles.card}>
        <h2>Por plan</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Plan</th>
                <th scope="col">Personas con acceso</th>
                <th scope="col">Precio</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(s.byPlan).map(([k, n]) => (
                <tr key={k}>
                  <td>{PLAN_LABEL[k] ?? k}</td>
                  <td>{n}</td>
                  <td>{formatMoney(PLANS[k as keyof typeof PLANS].priceUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={styles.muted}>
          El ingreso es una estimación con los precios de la web (los anuales, divididos entre 12). Las cifras exactas, con
          impuestos y comisiones, están en Hotmart.
        </p>
      </section>

      <section className={styles.card} id="dispositivos">
        <h2>Cambios de dispositivo en revisión ({pending.length})</h2>
        {pending.length ? (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Persona</th>
                  <th scope="col">Dispositivo nuevo</th>
                  <th scope="col">Pedido</th>
                  <th scope="col">Decisión</th>
                </tr>
              </thead>
              <tbody>
                {pending.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <Link href={`/admin/personas/${d.userId}`}>{d.email}</Link>
                    </td>
                    <td>{d.label}</td>
                    <td>{fmtDate(d.createdAt)}</td>
                    <td>
                      <div className={styles.row}>
                        <form action={approveDeviceAction}>
                          <input type="hidden" name="id" value={d.id} />
                          <button type="submit" className={`${buttons.primary} ${buttons.small}`}>
                            Aprobar
                          </button>
                        </form>
                        <form action={rejectDeviceAction}>
                          <input type="hidden" name="id" value={d.id} />
                          <button type="submit" className={`${buttons.outline} ${buttons.small}`}>
                            Rechazar
                          </button>
                        </form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className={styles.muted}>Nada pendiente.</p>
        )}
        <p className={styles.muted}>
          Desde el 10 de diciembre de 2026 se puede entrar desde cualquier dispositivo, así que aquí solo quedan casos antiguos. Al aprobar, la persona recibe un enlace para entrar desde ese dispositivo.
        </p>
      </section>

      {s.reviews30d ? (
        <p className={styles.alert}>
          {s.reviews30d} aviso(s) de Hotmart marcados para revisar en los últimos 30 días.{" "}
          <Link href="/admin/hotmart#revisar">Ver</Link>
        </p>
      ) : null}
      <p className={styles.muted}>Actualizado: {fmtDate(now)}</p>
    </>
  );
}
