# Fase 4 · Acceso

Rama `feat-acceso` → PR hacia `stg`. Detalle de funcionamiento: [`ACCESS.md`](ACCESS.md).

## Hecho

| Pieza | Estado | Dónde |
|---|---|---|
| Enlace único (hash, 1 uso, 15 min, botón de confirmación) | ✅ | `lib/auth/service.ts`, `/acceso/confirmar` |
| Correo de bienvenida tras la compra (webhook y revisión diaria) | ✅ | `lib/auth/mailer.ts`, `lib/hotmart/repo.ts` |
| Términos, privacidad y cookies (casillas sin marcar, versión, fecha, dispositivo; se repite si cambia la versión) | ✅ | `/acceso/terminos` |
| Un dispositivo activo (índice único en la base) y una sesión | ✅ | `signInDevice` |
| Cambio de dispositivo: revoca el anterior + correo "nuevo dispositivo" con "No fui yo" | ✅ | `/acceso/no-fui-yo` |
| Una reproducción a la vez (latido de 30 s) | ✅ | `/api/playback`, `lib/use-playback-lock.ts` (reproductor de respiraciones) |
| Límite de 3 cambios en 30 días → revisión manual | ✅ | `/acceso/revisar` |
| Área de miembros protegida + botón "Salir" | ✅ | `app/(members)` |
| Audio de pago solo con sesión, términos y plan | ✅ | `lib/media/viewer.ts` |
| Botón "Entrar" en la cabecera del landing | ✅ | `components/MarketingHeader.tsx` |

## Pruebas

- `npm test`: 62 unitarias.
- `npm run test:integration`: 21 (acceso 11 + Hotmart 10), incluye que la compra dispara el correo de bienvenida una sola vez.
- `npm run test:visual`: 68 (con `TEST_DATABASE_URL`), incluye las 8 de acceso y las capturas de `/acceso/entrar` y `/miembros` con sesión en 6 anchos × 2 temas.

## Cómo probarlo en la Preview (`stg.sanandoconhellen.com`)

1. Aplicar la migración `0003_access.sql` en `sch-pruebas` (y en `sch-produccion` antes de pasar a `main`).
2. En Vercel → Preview: `APP_URL=https://stg.sanandoconhellen.com` y las variables de correo.
3. Simular una compra con tu correo: `npm run hotmart:simulate -- aprobada tu@correo.com premium_monthly https://stg.sanandoconhellen.com/api/hotmart/webhook`.
4. Llega *"Tu acceso a Sanando con Hellen"* → botón → términos → miembros.
5. Repetir desde el móvil con `/acceso/entrar`: el ordenador queda fuera y llega el aviso con "No fui yo".
6. `npm run hotmart:simulate -- reembolso tu@correo.com …` → la sesión se cierra.

## Decisiones que necesitan visto bueno

1. **Sesión de 30 días** en el mismo dispositivo (luego se pide un enlace nuevo). ¿Más larga?
2. **Personas con plan vencido** pueden entrar y ver el área con el contenido bloqueado y un aviso para renovar (en lugar de cerrarles la puerta).
3. **"No fui yo"** desconecta el dispositivo nuevo; la persona vuelve a entrar con un enlace desde el suyo.
4. **Passkeys (WebAuthn)**: opcional en el brief; no previsto (el panel también dejó de usarlas el 2026-12-11, ver `DECISIONS.md`).

## Pendiente

- [ ] Migración `0003` en las dos bases (tú, como la `0002`).
- [ ] `APP_URL` en Production (`https://www.sanandoconhellen.com`) y Preview (`https://stg.sanandoconhellen.com`).
- [ ] Textos legales definitivos (las páginas muestran `[PENDIENTE]`; al publicarlos se sube la versión y se pide aceptar de nuevo).
- [ ] Panel de administración (cambios en revisión, casos de Hotmart, exportar/borrar cuenta del RGPD) → Fase 7.
- [ ] Plazos de retención de registros (con la política de privacidad).
- [ ] Latido de reproducción en el reproductor de meditaciones → Fase 5 (el reproductor aún no existe).
