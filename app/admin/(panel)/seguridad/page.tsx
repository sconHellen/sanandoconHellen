import type { Metadata } from "next";
import buttons from "@/components/Button.module.css";
import { getDb } from "@/db/client";
import { adminEmails, openAdminSessions } from "@/lib/admin/auth";
import { fmtDate } from "@/lib/admin/format";
import { requireAdmin } from "@/lib/admin/session";
import { closeAdminSessionAction, setOwnNameAction } from "../../actions";
import styles from "../panel.module.css";

export const metadata: Metadata = { title: "Seguridad" };

export default async function Security({ searchParams }: { searchParams: Promise<{ nombre?: string }> }) {
  const me = await requireAdmin();
  const { nombre } = await searchParams;
  const open = await openAdminSessions(getDb(), new Date());
  const allowed = [...adminEmails()];
  return (
    <>
      <h1>Seguridad</h1>
      {nombre ? <p className={styles.alert} role="status">Nombre guardado.</p> : null}
      <section className={styles.card}>
        <h2>Tu nombre</h2>
        <form action={setOwnNameAction} className={styles.toolbar}>
          <label className={styles.field}>
            Se muestra en el menú y en el histórico
            <input name="name" defaultValue={me.name ?? ""} maxLength={80} autoComplete="name" required />
          </label>
          <button type="submit" className={`${buttons.primary} ${buttons.small}`}>Guardar</button>
        </form>
      </section>
      <section className={styles.card}>
        <h2>Quién puede administrar</h2>
        <p>
          {allowed.join(" · ")}. La lista se cambia en Vercel (variable <code>ADMIN_EMAILS</code>); quien salga de ella pierde el
          acceso al momento.
        </p>
      </section>
      <section className={styles.card}>
        <h2>Sesiones abiertas del panel</h2>
        <p>
          Se entra con un código que llega al correo y la sesión dura una semana en ese dispositivo. Si perdiste un dispositivo o
          entraste desde uno que no es tuyo, cierra su sesión aquí.
        </p>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Persona</th>
                <th scope="col">Entró</th>
                <th scope="col">Vence</th>
                <th scope="col"><span className="visually-hidden">Acción</span></th>
              </tr>
            </thead>
            <tbody>
              {open.map((o) => (
                <tr key={o.id}>
                  <td>{o.email}</td>
                  <td>{fmtDate(o.createdAt)}</td>
                  <td>{fmtDate(o.expiresAt)}</td>
                  <td>
                    {o.id === me.sessionId ? (
                      <span className={styles.muted}>Esta sesión</span>
                    ) : (
                      <form action={closeAdminSessionAction}>
                        <input type="hidden" name="id" value={o.id} />
                        <button type="submit" className={`${buttons.outline} ${buttons.small}`}>Cerrar sesión</button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
