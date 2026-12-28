# Panel de administración

`/admin` · solo para Hellen y Keyron (brief §12). No se indexa.

## 1. Cómo entrar

1. En Vercel, la variable **`ADMIN_EMAILS`** debe tener los correos que pueden entrar, separados por comas, en **Production** y en **Preview**. Después, redeploy.
2. Abre `https://www.sanandoconhellen.com/admin` → escribe tu correo → **Enviarme el código**.
3. Te llega el correo *"Tu código para el panel: 123456"*. Escribe esos **6 dígitos** → **Entrar al panel**.
4. Listo: la sesión dura **una semana** en ese dispositivo. Pasado ese tiempo, o si pulsas *Salir*, se pide otro código.

El código sirve **una sola vez** y vale **12 horas**. Pedir uno nuevo anula el anterior. Tras **5 intentos fallidos** el código deja de servir y hay que pedir otro. La página responde lo mismo con cualquier correo, así que no revela quién puede administrar; a los correos que no están en `ADMIN_EMAILS` no se les envía nada.

**Importante:** quien entre a uno de esos buzones puede entrar al panel. Activad la **verificación en dos pasos** en los dos correos (Gmail, Outlook…).

## 2. Qué hay en cada sección

| Sección | Para qué |
|---|---|
| **Resumen** | Personas con plan activo (por plan), ingreso recurrente mensual estimado, altas y bajas del mes, pedidos, regalos. **Cambios de dispositivo en revisión** con Aprobar / Rechazar. Aviso si algún pago de Hotmart falló. |
| **Personas** | Buscar por correo o nombre. Ficha con plan, estado, dispositivos, documentos aceptados, pedidos y actividad. **Reenviar enlace de acceso**, **Exportar sus datos (RGPD)** y **Eliminar la cuenta (RGPD)**. En *Acciones*: **Desactivar / Activar** la cuenta (mientras está desactivada no puede entrar ni recibir enlaces y se cierran sus sesiones; sus planes y cobros siguen igual) y **Cancelar plan** (le quita al momento lo que desbloquea ese plan; **el cobro se cancela aparte en Hotmart**). Cada acción admite un motivo opcional y queda en su *Histórico*. |
| **Personas → Dar acceso de cortesía** | **Bienestar mensual**, **Bienestar anual** o **Premium anual** (con sus 3 meditaciones personalizadas al año, igual que el pagado) por 7 días, 30 días, 3 meses o 1 año **sin pasar por Hotmart** (pruebas, colaboraciones, regalos). Crea la cuenta si no existe y, si marcas la casilla, le envía su enlace de acceso. Termina sola; desde la ficha se puede **Quitar cortesía** antes. No cuenta como venta en el Resumen. |
| **Suscripciones** | Todas, con filtro por estado: activa, pago atrasado, cancelada, revocada, vencida. |
| **Gratis** | Qué meditaciones puede escuchar cualquiera sin registro ni tarjeta (con su música sugerida), espacio por espacio. Marca **Gratis** para abrirla y elige **En la portada** para que suene en «Escucha la voz de Hellen» de la página principal (tiene que estar entre las gratis). Siempre queda al menos una gratis. Al guardar, el cambio se ve al momento en la portada, los espacios, el catálogo y el audio, y queda en *Actividad* («Cambió las meditaciones gratis»). Las meditaciones nuevas aparecen en su espacio con candado. |
| **Personalizadas** | Meditaciones personalizadas: compradas en la tienda (origen *Tienda*) e incluidas en Premium (origen *Premium*, una por mes de suscripción; cada mes, cuando se abre la del mes, la persona recibe el correo *"Ya puedes pedir tu meditación personalizada de este mes"*). Si la suscripción se reembolsa, la pendiente queda marcada y no se puede entregar. Arriba, las **cifras**: por crear, compradas esperando su formulario y entregadas. Dos pestañas: **Activas** y **Archivadas**. Una meditación entregada se archiva cuando la misma persona pide otra más nueva (la persona la sigue teniendo en *Mi espacio*). La columna *Origen* dice **Cortesía**, **Plan comprado** o **Tienda**. En la ficha: *Origen* (p. ej. «Cortesía · Premium anual»), *Estado del plan* real (una cortesía dice «Activa hasta el …», nunca «Cancelada») y **Meditaciones de esta persona**: entregadas, por crear y las que le quedan por pedir, con enlaces a las demás. Primero las que tienen **señales de crisis** (marca *Prioridad*), luego las que hay que crear (la fecha límite más cercana arriba), las que esperan que la persona cuente qué quiere trabajar y al final las entregadas. En cada una: lo que la persona escribió, el nombre con el que quiere que la llames y los días que quedan (plazo: **8 días** desde que lo contó). **Subir y entregar**: eliges **el paquete `.zip`** de la meditación (el mismo formato de las del catálogo: `index.html`, la voz y la música; hasta 300 MB) **el video MP4** (por ejemplo, el que exportas con la animación) **o solo el audio** (MP3, M4A o WAV). Con el paquete, la persona la escucha en *Mi espacio* con **el mismo reproductor de las meditaciones y su escena animada** (botón *Escuchar tu meditación*); el panel muestra un resumen (título, minutos, capítulos, si trae música) y una vista previa de la escena. Si al paquete le falta algo (el `index.html`, la voz…), el panel lo dice y no se entrega nada. Con un **MP4 con imagen**, la persona **lo ve como video** en *Mi espacio* (sin botón de descarga, con pantalla completa). Si el MP4 solo trae sonido, se guarda como audio. Con solo el audio, la escucha con un reproductor sencillo. Al entregar, la persona recibe el correo *"Tu meditación personalizada está lista"*. Se puede reemplazar después (no se reenvía el correo; los archivos anteriores se borran). Cuando alguien cuenta lo que quiere trabajar, a quienes están en `ADMIN_EMAILS` **y en `BRIEF_NOTICE_EMAILS`** (p. ej. ventas@) les llega el correo *"Nuevo pedido de meditación personalizada: <nombre>"* (con *PRIORIDAD* si hay señales de crisis), con el enlace al pedido, el enlace al panel y **el formulario completo adjunto en PDF**. |
| **Personalizadas → Pedidos de cambio** | Si una persona pide un cambio (antes de la entrega o hasta 15 días después), te llega el correo *"Pedido de cambio de la meditación de <nombre>"*: **respóndele desde tu correo** (la respuesta le llega a ella directamente; le prometimos respuesta en un máximo de 5 días). En la lista aparece la marca *Cambio pedido* y en el Resumen un aviso. En la ficha de la meditación, sección *Pedidos de cambio*, pulsa **Marcar como respondido**: solo entonces puede enviar otro. |
| **Pedidos** | Servicios sueltos comprados en Hotmart. |
| **Hotmart** | Cada aviso recibido, con su estado. **Reintentar** los que fallaron. Lista *Para revisar* (reclamos y casos especiales). |
| **Regalo** | Correos que pidieron el regalo, con su consentimiento. **Descargar CSV**. |
| **Histórico** | Todo lo que se hizo desde el panel (activar, desactivar, cancelar planes, cortesías, borrados, dispositivos…), con fecha, persona, quién lo hizo y el motivo. |
| **Actividad** | Registro de auditoría: accesos, cambios de dispositivo, pagos y todo lo hecho en el panel (con quién lo hizo). |
| **Seguridad** | **Tu nombre** (el que se ve en el menú y en el histórico), quién puede administrar y las **sesiones abiertas del panel** (quién, desde cuándo y hasta cuándo), con **Cerrar sesión** en cada una. |

## 3. Seguridad

- **Quién**: solo los correos de `ADMIN_EMAILS`. Si se quita uno, esa persona pierde el acceso en su siguiente clic, aunque tenga la sesión abierta.
- **Cómo**: correo + código de 6 dígitos (decisión de los dueños, 2026-12-11; sustituye a las passkeys). En la base solo se guarda el **hash** del código; un solo uso, 12 horas, 5 intentos.
- **Dispositivo perdido**: la otra persona entra a **Seguridad** → *Sesiones abiertas del panel* → **Cerrar sesión** en la de ese dispositivo. Si las dos pierden el acceso a la vez, basta con pedir un código nuevo desde otro dispositivo (el correo sigue siendo vuestro).
- **Sesión**: 7 días, cookie `__Host-sch_admin` (`httpOnly`, `Secure`, `SameSite=Strict`), separada de la de miembros.
- **Acciones**: todas pasan por el servidor, que vuelve a comprobar la sesión, y quedan en el registro de actividad (incluidos los códigos enviados, los códigos incorrectos y las sesiones cerradas).
- **El PDF del formulario** contiene datos de salud: llega solo a los correos de esas dos variables y no se guarda en ningún otro sitio. Quien lo reciba no debe reenviarlo.
- **Límites**: 5 códigos por hora por correo y 10 por IP; 20 intentos de código cada 10 minutos por IP.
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
