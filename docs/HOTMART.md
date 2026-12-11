# Hotmart: pagos y suscripciones

Cómo se conecta el sitio con Hotmart, cómo configurarlo y qué hacer cuando algo falla.
Todo lo técnico se verificó contra la documentación oficial (developers.hotmart.com) el **2026-11-29**; ver la [referencia](#referencia-de-la-api-verificada-2026-11-29) al final.

```
Persona ──► botón "Quiero el Premium" ──► checkout de Hotmart (nunca tocamos la tarjeta)
                                               │
Hotmart ──► POST /api/hotmart/webhook ─────────┘  (cada compra, renovación, atraso, reembolso…)
              │ 1. comprueba el Hottok        │ 2. guarda el aviso una sola vez
              │ 3. responde 200 al instante   │ 4. aplica el efecto (usuario, suscripción, acceso)
              ▼
Todos los días 04:23 UTC ──► /api/cron/hotmart: reintenta avisos fallidos y compara con la API de Hotmart
Todos los días 08:17 UTC ──► /api/cron/personalizadas: correo «ya puedes pedir tu meditación» a Premium (una vez por mes)
```

---

## 1 · Crear las credenciales y pegarlas en Vercel

Hacen falta **dos juegos**: uno de **Sandbox** (pruebas) y otro de **Producción**.

1. Entra en Hotmart con la cuenta de productora → **Herramientas → Credenciales de desarrollador** (*Tools → Developer Credentials*).
2. **Crear credencial** → ponle un nombre (p. ej. `sanando-sandbox`).
   - Para pruebas, marca **Sandbox** en *Tipo*. Para producción, déjalo sin marcar. El tipo no se puede cambiar después.
3. Hotmart muestra tres datos: **Client ID**, **Client Secret** y **Basic**. No los pegues en chats ni archivos del repositorio.
4. En Vercel → **Settings → Environment Variables** (marca *Sensitive*):

| Variable | Production | Preview + Development |
|---|---|---|
| `HOTMART_ENV` | `production` | `sandbox` |
| `HOTMART_CLIENT_ID` | Client ID de **producción** | Client ID de **sandbox** |
| `HOTMART_CLIENT_SECRET` | Client Secret de producción | Client Secret de sandbox |
| `HOTMART_BASIC_TOKEN` | Basic de producción (con o sin la palabra `Basic`) | Basic de sandbox |
| `HOTMART_WEBHOOK_HOTTOK` | Hottok de la cuenta de producción (paso 2) | Hottok de la cuenta de sandbox |
| `CRON_SECRET` | una cadena aleatoria larga (p. ej. 40 caracteres) | — |

5. **Redeploy** de cada entorno.

> **Seguro incorporado:** el despliegue de Production se niega a funcionar si `HOTMART_ENV` no es `production`, y las Previews se niegan si lo es. Así un aviso de pruebas nunca escribe en la base real (brief §4.3).

## 2 · Registrar el webhook y su token (Hottok)

1. Hotmart → **Herramientas → Webhook** (*API y notificaciones*) → **Registrar webhook**.
2. Completa:
   - **Nombre:** `Sanando con Hellen · Producción` (o `· Sandbox`).
   - **Producto:** cada producto de `config/plans.ts` (suscripciones y servicios). Puedes crear una configuración por producto o una con varios.
   - **URL:**
     - Producción: `https://sanandoconhellen.com/api/hotmart/webhook` (registrado el 2026-11-29).
     - Sandbox: la dirección fija de la rama de Preview + `/api/hotmart/webhook`. Si la Preview está protegida (*Vercel Authentication*), activa en Vercel **Settings → Deployment Protection → Protection Bypass for Automation**, copia el secreto y agrégalo a la URL: `…/api/hotmart/webhook?x-vercel-protection-bypass=<secreto>`.
   - **Versión:** **2.0.0** (la única que soporta el sitio).
   - **Eventos:** marca todos: compra aprobada, completa, cancelada, reembolsada, contracargo, reclamo, atrasada, expirada, boleto impreso, cancelación de suscripción, cambio de plan y cambio de fecha de cobro.
3. En la pestaña **Autenticación** del mismo menú está el **Hottok**: cópialo a `HOTMART_WEBHOOK_HOTTOK` (tabla del paso 1) y haz **Redeploy**.
4. Usa el botón **Probar** de Hotmart: en **Vercel → Logs** no debe aparecer `invalid hottok`, y en Neon → tabla `hotmart_events` aparecerá el evento de prueba con estado `ignored` (los ejemplos de Hotmart usan productos ficticios; es lo esperado).

## 2b · Página después de pagar

Al terminar de pagar, Hotmart puede llevar a la persona a nuestra página de agradecimiento, que le explica que el acceso llega por correo y le da el botón *"¿No te llegó? Pídelo aquí"*.

1. En Hotmart, abre el producto → configuración del checkout / **página de agradecimiento** (URL de redirección después de la compra). El nombre exacto del menú puede variar; búscalo en la ayuda de Hotmart como *página de agradecimiento*.
2. Pega `https://www.sanandoconhellen.com/acceso/gracias` (en sandbox: `https://stg.sanandoconhellen.com/acceso/gracias`).
3. Aplícalo a las cuatro ofertas.

La página no da acceso por sí misma ni lee parámetros de Hotmart: el acceso solo llega por correo.

**Meditación personalizada** (producto aparte, `I108842216S`, ID 9180377): usa `https://www.sanandoconhellen.com/acceso/gracias?compra=personalizada`. Ese parámetro solo cambia el texto (explica el correo *"Tu meditación personalizada: cuéntale a Hellen qué quieres trabajar"*).

**Paquete de 3 meditaciones** (`custom_pack`, 65 USD): es la oferta `bbvtuzdt` del mismo producto `I108842216S` (la meditación sola es la oferta `2e926qgs`, precio base de 25 USD). Usa la misma página de agradecimiento. Se reconoce por el código de oferta; una compra del producto con otra oferta cuenta como una sola meditación. Cada paquete da 3 meditaciones para pedir durante un año (`config/custom-meditation.ts`: `packSize`, `packValidMonths`). Si se cambia la oferta en Hotmart, se cambia en `SERVICES` de `config/plans.ts`.

### Consentimiento antes de pagar (`sck`)

Ningún botón lleva directo a Hotmart: primero se aceptan las casillas de «Antes de continuar» y se guarda una fila en `checkout_consents`. Al enlace de pago se le añade `sck=c<id del consentimiento>`. Hotmart lo devuelve en el webhook (`data.purchase.origin.sck`) y la compra aprobada enlaza ese consentimiento con la persona y la transacción (solo si aún no estaba enlazado). No hay que configurar nada en Hotmart. Si el enlace de pago de un plan está vacío, la ventana dice que el pago aún no está disponible.

### Meditación personalizada: qué pasa después de pagar

1. Hotmart avisa la compra aprobada → se crea el pedido y **un** correo con un enlace para entrar (aunque llegue también *compra completa*, no se repite).
2. La persona entra (no necesita un plan: con este pedido puede pedir enlace en `/acceso/entrar`), cuenta en *Mi espacio* cómo quiere que la llamen y qué quiere trabajar. Se revisa con la moderación: los enlaces se rechazan; las palabras de crisis **no bloquean**, muestran líneas de ayuda y marcan el pedido como prioridad.
3. Hellen lo ve en el panel (**Personalizadas**), sube el audio y la persona recibe el correo de que está lista.
4. Reembolso o contracargo → el pedido deja de estar aprobado y el audio deja de reproducirse.

Recuerda incluir este producto en la configuración del **webhook** (paso 2).

## 3 · Cambiar planes, precios, ofertas o enlaces de pago

**Un solo archivo: `config/plans.ts`.** Para cada plan (Básico/Premium × mensual/anual) y cada servicio hay dos bloques, `sandbox` y `production`:

| Campo | Dónde se ve en Hotmart | Para qué lo usa el sitio |
|---|---|---|
| `productId` | Productos → el producto → ID | Reconocer servicios sueltos y la revisión diaria |
| `planId` | Producto de suscripción → Planes → ID del plan | Reconocer el plan (avisos y revisión diaria) |
| `offerCode` | Producto → Ofertas / Precios → código de la oferta | Reconocer el plan o servicio comprado (lo más preciso) |
| `checkoutUrl` | El enlace de pago de esa oferta | Botones "Quiero el Básico / Premium", "Pedir mi meditación", "Agendar mi sesión" |

- **Cambiar un precio:** cámbialo en Hotmart y actualiza `priceUsd` (lo que muestra el landing).
- **Nueva oferta o plan:** pon su `offerCode`/`planId`/`checkoutUrl` en el bloque del entorno correspondiente.
- **Días de gracia por pago atrasado:** `GRACE_DAYS` en el mismo archivo.
- Mientras un enlace esté vacío, el botón lleva a la sección de planes (no se rompe nada).
- Un aviso de un producto que no esté en el archivo se **guarda e ignora** (queda `ignored` con el motivo).

Después de editar: PR → revisar la Preview → fusionar.

## 4 · Pasar de sandbox a producción

1. Crea en la cuenta real los mismos productos, planes y ofertas.
2. Llena los bloques `production` de `config/plans.ts` (paso 3) → PR → fusionar.
3. En Vercel, entorno **Production**: credenciales de producción, Hottok de producción, `HOTMART_ENV=production`, `CRON_SECRET` (paso 1) → **Redeploy**.
4. Registra el webhook de producción (paso 2) apuntando al dominio real.
5. Migraciones: si la fase añadió tablas, aplícalas en `sch-produccion` (`docs/VERCEL.md`, paso 5). Esta fase añade la tabla `orders` (migración `0002`).
6. Haz una compra real de bajo valor (o con cupón 100 %), comprueba (sección 5) y reembólsala: el acceso debe desaparecer.

## 5 · Leer el registro y reenviar un evento fallido

**Dónde mirar**

| Qué | Dónde |
|---|---|
| Cada aviso recibido | Neon → la base del entorno → tabla **`hotmart_events`**: `event_type`, `status` (`pending`, `processed`, `ignored`, `failed`), `attempts`, `last_error` (motivo o notas), `payload` (sin datos personales innecesarios) |
| Qué cambió | Tabla **`audit_log`**: `hotmart_event` (cada aviso aplicado), `hotmart_review` (casos para revisar a mano, p. ej. reclamos), `hotmart_webhook_rejected` (Hottok incorrecto), `hotmart_daily` (resultado de la revisión diaria) |
| Estado de cada persona | Tablas `users`, `subscriptions` (por `hotmart_subscriber_code`), `entitlements`, `orders` |
| Errores en vivo | Vercel → **Logs**, buscar `[hotmart]` |

**Reenviar**

- **Un aviso que falló en nuestro lado** (`status = failed`): se reintenta solo cada día (hasta 10 veces). Para no esperar: Vercel → **Settings → Cron Jobs** → `/api/cron/hotmart` → **Run**.
- **Un aviso que nunca llegó**: Hotmart → **Herramientas → Webhook → Historial** (guarda 60 días) → reenviar. Si llega repetido, el sitio lo reconoce por su id y no lo aplica dos veces.
- **Suscripciones desincronizadas** (p. ej. Hotmart caído varios días): la revisión diaria las compara con la API de Hotmart y las corrige sola. También se puede correr a mano con **Run**.

**Probar de punta a punta en la Preview (sin Hotmart)**

Con los bloques `sandbox` de `config/plans.ts` llenos y en tu `.env.local`:

```
HOTMART_WEBHOOK_HOTTOK=<hottok de sandbox>
HOTMART_SIMULATE_URL=https://<preview>/api/hotmart/webhook?x-vercel-protection-bypass=<secreto>
```

```powershell
npm run hotmart:simulate -- aprobada prueba@tucorreo.com premium_monthly
```

```powershell
npm run hotmart:simulate -- reembolso prueba@tucorreo.com premium_monthly
```

Después del primero, `sch-pruebas` debe tener el usuario, la suscripción `active` y sus permisos; después del segundo, la suscripción `revoked` y **ningún** permiso. (Criterio de cierre de la Fase 3.) El script se niega a apuntar a Production.

## 6 · Si Hotmart cambia su API

| Pieza | Archivo | Pruebas |
|---|---|---|
| Lectura de avisos (campos y nombres de eventos) | `lib/hotmart/events.ts` | `tests/unit/hotmart.test.ts` con los ejemplos oficiales en `tests/fixtures/hotmart/` |
| Qué hace cada evento | `lib/hotmart/effects.ts` (y la tabla de abajo) | `tests/unit/hotmart.test.ts`, `tests/integration/hotmart.test.ts` |
| Hottok y cabecera | `lib/hotmart/hottok.ts`, `app/api/hotmart/webhook/route.ts` | `tests/unit/hotmart.test.ts` |
| Token y API (URLs, paginación) | `lib/hotmart/client.ts` | `tests/unit/hotmart-client.test.ts` |
| Revisión diaria | `lib/hotmart/reconcile.ts`, `lib/hotmart/daily.ts` | `tests/unit/hotmart-client.test.ts`, integración |

Procedimiento: revisar el *changelog* de developers.hotmart.com → copiar los nuevos ejemplos a `tests/fixtures/hotmart/` → `npm test` → ajustar el archivo que falle → `npm run test:integration` con una base de pruebas (`TEST_DATABASE_URL=…`) → PR.

---

## Qué hace cada evento

| Evento de Hotmart | Suscripción | Acceso (`entitlements`) | Otros |
|---|---|---|---|
| `PURCHASE_APPROVED` / `PURCHASE_COMPLETE` | Se crea o actualiza (y su usuario por correo) → **activa**, fin de periodo = próxima cobranza | Los del plan, sin vencimiento | Renovaciones mensuales/anuales llegan como nueva aprobación |
| `PURCHASE_DELAYED` (pago atrasado) | **Atrasada** (`past_due`) | Se mantiene **`GRACE_DAYS` días** (hoy 5) y luego vence | — |
| `PURCHASE_EXPIRED` (boleto/Pix sin pagar) | Si estaba atrasada → **expirada**; si estaba activa, no cambia | Se quita si expira | — |
| `PURCHASE_CANCELED` (pago rechazado) | **Expirada** | Se quita | — |
| `PURCHASE_REFUNDED` / `PURCHASE_CHARGEBACK` | **Revocada** | **Se quita de inmediato** | **Se cierran todas sus sesiones** |
| `PURCHASE_PROTEST` (reclamo) | Sin cambio | Sin cambio | Se marca para revisión (`hotmart_review`) |
| `PURCHASE_BILLET_PRINTED` | — | — | Solo informativo (se guarda como `ignored`) |
| `SUBSCRIPTION_CANCELLATION` | **Cancelada**, fin = próxima cobranza | Se mantiene **hasta el final del periodo pagado** | — |
| `SWITCH_PLAN` | Pasa al plan nuevo | Los del plan nuevo | — |
| `UPDATE_SUBSCRIPTION_CHARGE_DATE` | Actualiza la fecha de fin | Igual | — |
| Servicios sueltos (aprobada/reembolso/contracargo/cancelada/expirada/reclamo) | — | — | Tabla `orders` con el estado; reclamo → revisión |

El acceso se calcula siempre a partir de **todas** las suscripciones de la persona: si tiene Básico y Premium y reembolsa Premium, conserva lo del Básico.

**Revisión diaria (04:23 UTC):** reintenta avisos `pending`/`failed`; por cada producto de suscripción pide a la API todas las suscripciones (desde 2020, todas las páginas) y crea las que faltan o corrige estado, plan y fecha. **Nunca deshace un reembolso o contracargo.**

## Seguridad y datos personales

- El Hottok se compara en **tiempo constante**; sin él → 401 y registro en `audit_log`.
- Cuerpo máximo 512 KB; límite de frecuencia por IP.
- Idempotencia por el `id` del evento (índice único).
- Los efectos de cada aviso se aplican en **una sola transacción**.
- Del aviso solo se guarda lo necesario (correo, nombre, códigos, plan, fechas, estado). Se descartan dirección, documento, teléfono, datos de pago, comisiones y afiliados (RGPD).
- Las credenciales solo viven en Vercel. Rotación: crear credencial nueva en Hotmart → reemplazar en Vercel → Redeploy → borrar la anterior. El Hottok lo cambia el soporte de Hotmart.

## Referencia de la API (verificada 2026-11-29)

| Dato | Valor | Fuente (developers.hotmart.com/docs/en/…) |
|---|---|---|
| Token | `POST https://api-sec-vlc.hotmart.com/security/oauth/token?grant_type=client_credentials&client_id=…&client_secret=…` con `Authorization: Basic …`; respuesta `access_token`, `expires_in` (~48 h) | `start/app-auth` |
| Base de la API | `https://developers.hotmart.com` (prod) · `https://sandbox.hotmart.com` (sandbox, mismas rutas) | `start/sandbox` |
| Límite | 500 llamadas/min; 429 con `RateLimit-Reset` | `start/rate-limit` |
| Cabecera del webhook | `X-HOTMART-HOTTOK` | `2.0.0/webhook/purchase-webhook` |
| Eventos de compra | `PURCHASE_APPROVED`, `_COMPLETE`, `_CANCELED`, `_REFUNDED`, `_CHARGEBACK`, `_PROTEST`, `_DELAYED`, `_EXPIRED`, `_BILLET_PRINTED` | ídem |
| Otros eventos | `SUBSCRIPTION_CANCELLATION`, `SWITCH_PLAN`, `UPDATE_SUBSCRIPTION_CHARGE_DATE` | `2.0.0/webhook/*` |
| Suscripciones | `GET /payments/api/v1/subscriptions` · filtros `product_id`, `plan_id`, `status`, `accession_date` (por defecto últimos 30 días), `max_results`, `page_token`… · estados `ACTIVE`, `INACTIVE`, `DELAYED`, `OVERDUE`, `STARTED`, `CANCELLED_BY_CUSTOMER/SELLER/ADMIN` | `v1/subscription/get-subscribers` |
| Cancelar suscripciones | `POST /payments/api/v1/subscriptions/cancel` con `{"subscriber_code": [...], "send_mail": true}`; responde `success_subscriptions` y `fail_subscriptions` (p. ej. `SUBSCRIPTION_ALREADY_CANCELED_OR_OVERDUE`) y avisa al webhook (verificado 2026-12-10). Lo usa «Cancelar mi plan». | `v1/subscription/cancel-subscriptions` |
| Pausar / cambiar de plan | **No existen** en la API. Sí existen: reactivar (`v1/subscription/reactivate-subscriptions`, requiere que la persona acepte por correo en 3 días) y cambiar el día de cobro. «Pausar» y «Cambiar de plan» en *Mi cuenta* explican y llevan a Hotmart › Mis compras (verificado 2026-12-11). Si la persona cambia su correo en *Mi cuenta*, los avisos que llegan con el correo de compra siguen encontrando su cuenta (`email_changes`). | `v1/subscription/*` |
| Historial de avisos | 60 días en Herramientas → Webhook | `1.0.0/webhook/about-webhook` |
