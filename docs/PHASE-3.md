# Fase 3 · Hotmart  ✅ en producción (2026-11-29)

PR [#10](https://github.com/sconHellen/sanandoconHellen/pull/10) fusionado. Webhook de producción: `https://sanandoconhellen.com/api/hotmart/webhook`.

## Qué se hizo

| Pieza | Estado | Dónde |
|---|---|---|
| `config/plans.ts` como único mapa Hotmart ↔ planes/servicios, con bloques **sandbox** y **production** | ✅ (ids pendientes) | `config/plans.ts` |
| Webhook v2.0.0: Hottok en tiempo constante, idempotencia, 200 inmediato y procesamiento después | ✅ | `app/api/hotmart/webhook/route.ts` |
| Efectos de los 12 eventos sobre suscripciones, acceso, sesiones y pedidos (una transacción) | ✅ | `lib/hotmart/effects.ts`, `lib/hotmart/repo.ts` |
| Acceso derivado de todas las suscripciones de la persona | ✅ | `deriveEntitlements()` |
| Tabla `orders` para servicios sueltos | ✅ migración `0002` | `db/schema.ts` |
| Cliente de la API (token en caché, 401, 429, páginas) | ✅ | `lib/hotmart/client.ts` |
| Revisión diaria + reintentos (Vercel Cron 04:23 UTC) | ✅ | `app/api/cron/hotmart`, `vercel.json` |
| Seguro de entorno (Production ⇔ `HOTMART_ENV=production`) | ✅ | `lib/hotmart/config.ts` |
| Datos mínimos guardados del aviso (RGPD) | ✅ | `minimizePayload()` |
| Simulador de avisos para la Preview | ✅ | `npm run hotmart:simulate` |
| Guía | ✅ | `docs/HOTMART.md` |

## Pruebas

- `npm test`: 58 unitarias (incluye los **ejemplos oficiales** de Hotmart).
- `npm run test:integration` (con `TEST_DATABASE_URL`): 10 contra PostgreSQL 16 — compra → usuario y acceso; reembolso → sin acceso y sesiones cerradas; duplicados; atraso y gracia; cancelación; cambio de plan; pedidos; reintentos; revisión diaria; datos mínimos.
- Ruta real por HTTP: 401 con Hottok malo o ausente, 200 `received`, 200 `duplicate`, 400 JSON inválido.
- Cron por HTTP: 401 sin `CRON_SECRET`, 200 con él.

## Criterio de cierre

"Una compra de prueba en sandbox crea al usuario y un reembolso lo revoca": probado en integración. **Falta hacerlo en la Preview** con los productos de sandbox (HOTMART.md §5, `hotmart:simulate`) — requiere los ids de sandbox y las variables en Vercel.

## Decisiones que necesitan visto bueno

1. ✅ **Días de gracia** por pago atrasado: **5** (confirmado 2026-11-29).
2. ✅ **Reclamo (`PURCHASE_PROTEST`)**: no cambia el acceso; se marca para revisión (confirmado 2026-11-29).
3. **Pago rechazado (`PURCHASE_CANCELED`)** en una renovación: el acceso termina en ese momento (no hay periodo pagado).
4. **Cancelación** de suscripción: el acceso sigue hasta el final del periodo pagado.

## Pendiente

- [x] Códigos de oferta y enlaces de pago de **producción** de los 4 planes.
- [ ] `productId`/`planId` numéricos de producción (revisión diaria) y todo **sandbox**; productos de los servicios sueltos.
- [x] Variables en Vercel **Production** y webhook de producción registrado (`https://sanandoconhellen.com/api/hotmart/webhook`).
- [ ] Variables y webhook de **sandbox** para la Preview.
- [x] Migración `0002` aplicada en `sch-pruebas` y `sch-produccion` (2026-11-29).
- [ ] Correo de bienvenida con enlace de acceso → Fase 4 (los usuarios ya se crean; el correo llega con el acceso).
- [ ] Panel de administración para ver los casos `hotmart_review` → Fase 4/7 (hoy: tabla `audit_log`).
