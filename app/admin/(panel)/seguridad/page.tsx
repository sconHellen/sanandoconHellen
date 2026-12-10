import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import buttons from "@/components/Button.module.css";
import { AddPasskey } from "@/components/admin/AddPasskey";
import { getDb } from "@/db/client";
import { adminPasskeys, users } from "@/db/schema";
import { adminEmails, linkLoginEmails } from "@/lib/admin/auth";
import { fmtDate } from "@/lib/admin/format";
import { requireAdmin } from "@/lib/admin/session";
import { removePasskey, setOwnNameAction } from "../../actions";
import styles from "../panel.module.css";

export const metadata: Metadata = { title: "Seguridad" };

export default async function Security({ searchParams }: { searchParams: Promise<{ nombre?: string }> }) {
  const me = await requireAdmin();
  const { nombre } = await searchParams;
  const keys = await getDb()
    .select({ id: adminPasskeys.id, label: adminPasskeys.label, createdAt: adminPasskeys.createdAt, lastUsedAt: adminPasskeys.lastUsedAt, email: users.email, userId: adminPasskeys.userId })
    .from(adminPasskeys)
    .innerJoin(users, eq(users.id, adminPasskeys.userId))
    .orderBy(users.email, desc(adminPasskeys.createdAt));
  const allowed = [...adminEmails()];
  const byLink = [...linkLoginEmails()];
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
        {byLink.length ? (
          <p className={styles.alert} role="status">
            Temporal: {byLink.join(" · ")} puede entrar con un enlace a su correo, sin passkey. Es menos seguro: quien controle
            ese correo entra al panel. Para quitarlo, vacía la variable <code>ADMIN_LINK_LOGIN_EMAILS</code> en Vercel.
          </p>
        ) : null}
      </section>
      <section className={styles.card}>
        <h2>Passkeys</h2>
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Persona</th>
                <th scope="col">Dispositivo</th>
                <th scope="col">Creada</th>
                <th scope="col">Último uso</th>
                <th scope="col"><span className="visually-hidden">Acción</span></th>
              </tr>
            </thead>
            <tbody>
              {keys.map((k) => (
                <tr key={k.id}>
                  <td>{k.email}</td>
                  <td>{k.label}</td>
                  <td>{fmtDate(k.createdAt, false)}</td>
                  <td>{fmtDate(k.lastUsedAt)}</td>
                  <td>
                    <form action={removePasskey}>
                      <input type="hidden" name="id" value={k.id} />
                      <button type="submit" className={`${buttons.outline} ${buttons.small}`}>
                        {k.userId === me.userId ? "Eliminar" : "Eliminar (dispositivo perdido)"}
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={styles.muted}>
          Si alguien pierde su dispositivo, elimina sus passkeys: se cierra su sesión y podrá crear una nueva con el enlace por
          correo desde «Entrar». Si eliminas tu última passkey, tendrás que hacer lo mismo.
        </p>
        <AddPasskey />
      </section>
    </>
  );
}
