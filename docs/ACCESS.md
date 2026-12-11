# Acceso: código por correo, términos y cualquier dispositivo

Cómo funciona el acceso de las personas compradoras (brief §8) y cómo operarlo.

## 1. El recorrido

1. **Compra aprobada** (webhook de Hotmart o revisión diaria) → se crea la cuenta y sus permisos. Si la persona **no tenía acceso** y ahora sí, le llega el correo *"Tu acceso a Sanando con Hellen"* con un enlace.
2. **El enlace** (`/acceso/confirmar?token=…`):
   - token aleatorio de 32 bytes; en la base solo se guarda su **hash SHA-256** (`access_tokens`);
   - sirve **una vez** y vence en **12 horas** (decisión del 2026-12-11; los enlaces del panel de administración siguen venciendo en 15 minutos); el correo trae además un botón «Pedir un acceso nuevo»;
   - al abrirlo **entra sola** (la página se envía con JavaScript; los antivirus de correo que solo descargan la página no lo gastan; sin JavaScript hay un botón *"Entrar a mi espacio"*).
   - **Entrar con un código** (`/acceso/entrar`, decisión de los dueños del 2026-12-10, como en los clubes de miembros): la persona escribe el correo con el que pagó y le llega *«Tu código para entrar: 123456»*. Lo escribe en la misma página y entra. El código es de **6 dígitos**, vale **2 días**, sirve **una vez** y deja de funcionar tras **5 intentos fallidos** (`config/access.ts`; en la base solo el hash, `access_tokens` con `purpose = login_code`). Solo se envía a correos con un plan activo o una compra de la tienda; si no, *"No encontramos una compra con ese correo"*. Límites: 10 pedidos cada 10 minutos por IP y 5 por hora por correo; 20 intentos de código cada 10 minutos por IP.
3. **Primera entrada** → `/acceso/terminos`: tres casillas **sin marcar** (términos, privacidad, cookies). Se guarda versión, fecha y hora, y dispositivo (`legal_acceptances`). Si cambia una versión en `lib/legal/versions.ts`, se vuelve a pedir solo ese documento.
4. **Dispositivo**: se crea un dispositivo activo (`devices`, con nombre legible tipo *"Safari en iPhone"*) y una sesión (`sessions`). Cookies `__Host-sch_session` y `__Host-sch_device`: `httpOnly`, `Secure`, `SameSite=Lax`, ligadas al dominio exacto.
5. **Otro dispositivo**: la persona pide un código con su correo en `/acceso/entrar` desde el nuevo:
   - se añade como otro dispositivo activo; **los demás siguen conectados** (decisión del 2026-12-10: cualquier dispositivo, cuando la persona quiera);
   - llega el correo *"Tu cuenta se abrió en un nuevo dispositivo"* con el botón **"No fui yo"** (`/acceso/no-fui-yo`, válido 7 días), que desconecta el dispositivo nuevo.
6. **Una reproducción a la vez**: el reproductor avisa a `/api/playback` al empezar y cada 30 s. Si empieza otra reproducción en la misma cuenta, la anterior recibe "stop" y se pausa.
7. **Antiabuso**: ya no hay límite de dispositivos ni revisión manual (decisión del 2026-12-10). Lo que protege la cuenta es el código que llega a su correo, los límites de intentos, el aviso con **"No fui yo"** y que solo se reproduce un audio a la vez por cuenta. Los dispositivos que quedaron `pending_review` antes de ese cambio se pueden aprobar o rechazar en el panel.

Todos los valores están en `config/access.ts`.

## 2. Quién ve qué

| Situación | Área de miembros | Audio de pago |
|---|---|---|
| Sin sesión | redirige a `/acceso/entrar` | 403 |
| Sesión, términos pendientes | redirige a `/acceso/terminos` | 403 |
| Sesión, plan activo | sí | sí |
| Sesión, plan vencido/revocado | sí, con aviso *"Tu plan no está activo"* | 403 |
| Dispositivo revocado / sesión cerrada | redirige a `/acceso/entrar` | 403 |

Reembolso o contracargo: Hotmart → `sessions.revoke` (Fase 3) cierra la sesión de inmediato.

`/acceso/entrar` responde **igual** exista o no la cuenta (no permite averiguar quién es cliente) y solo envía enlace a cuentas con algún permiso vigente.

## 3. Límites de frecuencia

| Acción | Límite |
|---|---|
| Pedir enlace | 5 por IP cada 10 min · 3 por correo cada hora |
| Confirmar enlace | 20 por IP cada 10 min |
| "No fui yo" | 10 por IP cada 10 min |
| Latido del reproductor | 60 por cuenta cada 10 min |

## 4. Correos (Resend)

- Código: `lib/email/send.ts` (envío), `lib/email/templates.ts` (textos), `lib/auth/mailer.ts` (qué se envía y cuándo).
- Variables en Vercel: `EMAIL_API_KEY`, `EMAIL_FROM` (`Sanando con Hellen <hola@sanandoconhellen.com>`), `EMAIL_REPLY_TO` (`soporte@…`), y **`APP_URL`** (base de los enlaces: `https://www.sanandoconhellen.com` en Production, `https://stg.sanandoconhellen.com` en Preview).
- Sin `EMAIL_API_KEY` **en local**, los correos se guardan en `.outbox/` (para probar). En Vercel, la falta de la clave es un error visible en los registros (`[access]`).
- Si un correo de bienvenida falla, la compra **no se deshace**: la persona puede pedir su enlace en `/acceso/entrar`.

## 5. Operación

- **Alguien no recibe el correo**: que revise spam y pida otro en `/acceso/entrar`. En Resend → *Emails* se ve si se entregó.
- **Cambio de dispositivo en revisión**: en el panel (`/admin`, sección *Cambios de dispositivo en revisión*) → **Aprobar** (se activa y la persona recibe un enlace; sus otros dispositivos siguen conectados) o **Rechazar**. Ver [`ADMIN.md`](ADMIN.md).
- **Registro**: `audit_log` guarda `access_link_sent`, `login`, `device_changed`, `device_change_pending`, `device_revoked_by_owner`, `legal_accepted`.

## 6. Privacidad (RGPD)

- El identificador de dispositivo es un **UUID aleatorio** en una cookie; no se usan huellas digitales del navegador. El nombre legible sale del *user-agent* y solo se muestra a la persona.
- No se guarda la IP: los límites usan un hash de la IP en el almacén de límites, con caducidad.
- [PENDIENTE: plazos de retención de `audit_log`, `access_tokens` y dispositivos revocados — se definen con la política de privacidad.]

## 7. Pruebas

- `tests/integration/access.test.ts` (11): cada caso de §8 contra PostgreSQL real.
- `tests/visual/access.spec.ts` (8): el recorrido completo en el navegador (correo → botón → términos → miembros; cambio de dispositivo con aviso y "No fui yo"; salir; audio de pago; una reproducción).
