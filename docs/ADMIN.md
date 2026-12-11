# Panel de administración

`/admin` · solo para Hellen y Keyron (brief §12). No se indexa.

## 1. Primera vez (cada persona, en su dispositivo)

1. En Vercel, la variable **`ADMIN_EMAILS`** debe tener los dos correos separados por comas, en **Production** y en **Preview**. Después, redeploy.
2. Abre `https://www.sanandoconhellen.com/admin` → *¿Primera vez o perdiste tu dispositivo?* → escribe tu correo → **Enviarme el enlace**.
3. Abre el correo *"Activa tu acceso al panel de administración"* **en el dispositivo que vas a usar** → **Crear mi passkey** → huella, cara o PIN.
4. Listo: desde ahora entras con **Entrar con passkey**, sin correo ni contraseña.

**Temporal: entrar sin passkey.** Los correos de la variable **`ADMIN_LINK_LOGIN_EMAILS`** (que también deben estar en `ADMIN_EMAILS`) pueden entrar con un enlace a su correo: `/admin` → *Entrar con un enlace a mi correo* → **Enviarme el enlace para entrar** → abrir el correo *"Tu enlace para entrar al panel de administración"* → **Entrar al panel**. El enlace sirve una vez y vence en 15 minutos; la sesión dura 12 horas. Es menos seguro que la passkey (quien controle ese correo entra), así que es provisional: para quitarlo, vacía la variable y haz redeploy.

Para usar otro dispositivo (por ejemplo, el ordenador además del móvil): entra con el que ya tienes, ve a **Seguridad** → **Añadir passkey de este dispositivo**. Si tu passkey se guarda en iCloud o en Google, ya funciona en tus otros dispositivos de esa cuenta.

## 2. Qué hay en cada sección

| Sección | Para qué |
|---|---|
| **Resumen** | Personas con plan activo (por plan), ingreso recurrente mensual estimado, altas y bajas del mes, pedidos, regalos. **Cambios de dispositivo en revisión** con Aprobar / Rechazar. Aviso si algún pago de Hotmart falló. |
| **Personas** | Buscar por correo o nombre. Ficha con plan, estado, dispositivos, documentos aceptados, pedidos y actividad. **Reenviar enlace de acceso**, **Exportar sus datos (RGPD)** y **Eliminar la cuenta (RGPD)**. En *Acciones*: **Desactivar / Activar** la cuenta (mientras está desactivada no puede entrar ni recibir enlaces y se cierran sus sesiones; sus planes y cobros siguen igual) y **Cancelar plan** (le quita al momento lo que desbloquea ese plan; **el cobro se cancela aparte en Hotmart**). Cada acción admite un motivo opcional y queda en su *Histórico*. |
| **Personas → Dar acceso de cortesía** | Básico o Premium por 7 días, 30 días, 3 meses o 1 año **sin pasar por Hotmart** (pruebas, colaboraciones, regalos). Crea la cuenta si no existe y, si marcas la casilla, le envía su enlace de acceso. Termina sola; desde la ficha se puede **Quitar cortesía** antes. No cuenta como venta en el Resumen. |
| **Suscripciones** | Todas, con filtro por estado: activa, pago atrasado, cancelada, revocada, vencida. |
| **Personalizadas** | Meditaciones personalizadas: compradas en la tienda (origen *Tienda*) e incluidas en Premium (origen *Premium*, una por mes de suscripción; cada mes, cuando se abre la del mes, la persona recibe el correo *"Ya puedes pedir tu meditación personalizada de este mes"*). Si la suscripción se reembolsa, la pendiente queda marcada y no se puede entregar. Primero las que tienen **señales de crisis** (marca *Prioridad*), luego las que hay que crear (la fecha límite más cercana arriba), las que esperan que la persona cuente qué quiere trabajar y al final las entregadas. En cada una: lo que la persona escribió, el nombre con el que quiere que la llames y los días que quedan (plazo: **8 días** desde que lo contó). **Subir y entregar**: eliges **el paquete `.zip`** de la meditación (el mismo formato de las del catálogo: `index.html`, la voz y la música; hasta 300 MB) **o solo el audio** (MP3, M4A, MP4 o WAV). Con el paquete, la persona la escucha en *Mi espacio* con **el mismo reproductor de las meditaciones y su escena animada** (botón *Escuchar tu meditación*); el panel muestra un resumen (título, minutos, capítulos, si trae música) y una vista previa de la escena. Si al paquete le falta algo (el `index.html`, la voz…), el panel lo dice y no se entrega nada. Con solo el audio, la escucha con un reproductor sencillo. Al entregar, la persona recibe el correo *"Tu meditación personalizada está lista"*. Se puede reemplazar después (no se reenvía el correo; los archivos anteriores se borran). Cuando alguien cuenta lo que quiere trabajar, a quienes están en `ADMIN_EMAILS` **y en `BRIEF_NOTICE_EMAILS`** (p. ej. ventas@) les llega el correo *"Nuevo pedido de meditación personalizada: <nombre>"* (con *PRIORIDAD* si hay señales de crisis), con el enlace al pedido, el enlace al panel y **el formulario completo adjunto en PDF**. |
| **Pedidos** | Servicios sueltos comprados en Hotmart. |
| **Hotmart** | Cada aviso recibido, con su estado. **Reintentar** los que fallaron. Lista *Para revisar* (reclamos y casos especiales). |
| **Regalo** | Correos que pidieron el regalo, con su consentimiento. **Descargar CSV**. |
| **Histórico** | Todo lo que se hizo desde el panel (activar, desactivar, cancelar planes, cortesías, borrados, dispositivos…), con fecha, persona, quién lo hizo y el motivo. |
| **Actividad** | Registro de auditoría: accesos, cambios de dispositivo, pagos y todo lo hecho en el panel (con quién lo hizo). |
| **Seguridad** | **Tu nombre** (el que se ve en el menú y en el histórico), quién puede administrar y las passkeys de cada persona. |

## 3. Seguridad

- **Quién**: solo los correos de `ADMIN_EMAILS`. Si se quita uno, esa persona pierde el acceso en su siguiente clic, aunque tenga passkey.
- **Cómo**: passkey (WebAuthn) con verificación de la persona (huella, cara o PIN). En el servidor solo se guarda la clave **pública**.
- **Correo solo para la primera passkey**: el enlace por correo solo se envía si esa persona **no tiene ninguna** passkey. Así, quien robe el correo no puede añadir un dispositivo.
- **Dispositivo perdido**: la otra persona entra a **Seguridad** → *Eliminar (dispositivo perdido)*. Eso cierra la sesión de quien lo perdió y le permite crear una passkey nueva por correo. Si las dos pierden sus dispositivos a la vez, hace falta un desarrollador (borrar sus filas en `admin_passkeys`).
- **Sesión**: 12 horas, cookie `__Host-sch_admin` (`httpOnly`, `Secure`, `SameSite=Strict`), separada de la de miembros.
- **Acciones**: todas pasan por el servidor, que vuelve a comprobar la sesión, y quedan en el registro de actividad.
- **Entrada por enlace (temporal)**: solo para `ADMIN_LINK_LOGIN_EMAILS`. Un solo uso, 15 minutos, hay que pulsar un botón (los antivirus del correo no lo gastan), 5 pedidos por hora por IP y por correo. *Seguridad* muestra un aviso mientras esté activa.
- **El PDF del formulario** contiene datos de salud: llega solo a los correos de esas dos variables y no se guarda en ningún otro sitio. Quien lo reciba no debe reenviarlo.
- **Límites**: 3 enlaces por hora y 20 intentos de passkey cada 10 minutos por IP.
- **Exportación CSV**: las celdas que empiezan por `=`, `+`, `-` o `@` se neutralizan para que Excel no las ejecute.

## 4. Borrar una cuenta (RGPD)

1. **Primero**, cancela su suscripción en Hotmart. Si no, el próximo cobro vuelve a crear la cuenta.
2. En su ficha → *Eliminar la cuenta* → escribe su correo para confirmar.
3. Se borran correo, nombre, dispositivos, sesiones, progreso, aceptaciones y su correo de la lista del regalo, y se quitan sus datos de los avisos de Hotmart guardados. Quedan los registros de pago **sin datos personales** (contabilidad).
4. Las cuentas de administración no se borran desde el panel.

## 5. Pendiente

- [ ] Poner `ADMIN_EMAILS` en Vercel (Production y Preview) y aplicar la migración `0004_admin.sql` en las dos bases.
- [ ] *Casos prioritarios* de la moderación (sección 9 del brief): se añadirán al panel cuando exista la moderación.
- [ ] Sesiones 1 a 1 y encuentros de Calendly: tras la conversación con Hellen.
- [ ] Plazos de retención del registro de actividad (con la política de privacidad).
