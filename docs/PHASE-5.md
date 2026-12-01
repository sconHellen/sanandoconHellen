# Fase 5 · Área de miembros

Decisiones del 2026-12-01 en [`DECISIONS.md`](DECISIONS.md): escenas C1, todas las ideas de la sección 10.1, los sonidos actuales (se irán sumando), meditación personalizada y comunidad de WhatsApp.

| Entrega | Estado | Qué trae |
|---|---|---|
| 1 · Pestañas, catálogo y progreso | ✅ | Inicio con «Retomar donde lo dejaste», Meditaciones con filtros por grupo y progreso, Respiraciones (las 22 abiertas), Sonidos (20 sonidos tranquilos, volumen y apagado automático), Sesiones 1 a 1 (reservar, WhatsApp, sus pedidos). Catálogo reflejado en la tabla `meditations`; progreso en `playback_progress` vía `POST /api/progress`. |
| 2 · Reproductor con escena común | ⏳ | Voz + música (fondo sugerido o música propia sincronizada), frases, capítulos, retomar, una reproducción a la vez, marca de agua, TV. |
| 3 · Sonidos y respiraciones | ✅ (adelantada en la 1) | — |
| 4 · Personalizada y WhatsApp | ⏳ | Necesita el **enlace de invitación del grupo** (el número +506 6312 0838 ya se usa para contacto). |
| 5 · Ideas 10.1 | ⏳ | «¿Cómo llegas hoy?», modo ritual, «¿Qué te llevas?» con moderación, constancia, puente con lo humano. |
| 6 · Escenas originales | ⏳ | 19 escenas, por tandas. |

## Notas

- **Sonidos**: se muestran todos los sonidos tranquilos de la lista (13 músicas suaves y 9 ambientes, sin las 2 pistas enérgicas que usa el reproductor de respiraciones): 20 en total. Al añadir un sonido nuevo a `content/meditations.json` aparece solo.
- **Una reproducción a la vez** también en Sonidos.
- La CSP permite `media-src` hacia el almacenamiento (R2), porque los `<audio>` siguen la redirección a la URL firmada.
- Sin migraciones: las tablas `meditations` y `playback_progress` existen desde la migración 0000.
