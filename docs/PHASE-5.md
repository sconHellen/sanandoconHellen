# Fase 5 · Área de miembros

Decisiones del 2026-12-01 en [`DECISIONS.md`](DECISIONS.md): escenas C1, todas las ideas de la sección 10.1, los sonidos actuales (se irán sumando), meditación personalizada y comunidad de WhatsApp.

| Entrega | Estado | Qué trae |
|---|---|---|
| 1 · Pestañas, catálogo y progreso | ✅ | Inicio con «Retomar donde lo dejaste», Meditaciones con filtros por grupo y progreso, Respiraciones (las 22 abiertas), Sonidos (20 sonidos tranquilos, volumen y apagado automático), Sesiones 1 a 1 (reservar, WhatsApp, sus pedidos). Catálogo reflejado en la tabla `meditations`; progreso en `playback_progress` vía `POST /api/progress`. |
| 2 · Reproductor con escena común | ✅ | Voz de Hellen + música (fondo sugerido y cambiable, o música propia sincronizada) que **baja sola cuando ella habla**; frases en el segundo exacto; capítulos; ±15 s; volumen de voz y música; pantalla completa; **seguir donde quedó** (progreso en el servidor); una reproducción a la vez; marca de agua con el correo; controles de la pantalla de bloqueo y del teclado o control remoto (espacio, ←, →); TV con letra grande. También en la ventana del landing: **el regalo «Gratitud antes de abrir los ojos» ya se escucha**. |
| 3 · Sonidos y respiraciones | ✅ (adelantada en la 1) | — |
| 4 · Personalizada y WhatsApp | ⏳ | Necesita el **enlace de invitación del grupo** (el número +506 6312 0838 ya se usa para contacto). |
| 5 · Ideas 10.1 | ⏳ | «¿Cómo llegas hoy?», modo ritual, «¿Qué te llevas?» con moderación, constancia, puente con lo humano. |
| 6 · Escenas originales | ⏳ | 19 escenas, por tandas. |

## Cambio de rumbo (2026-12-02)

Landing simple y **página personal única** (ver `DECISIONS.md`). Las pestañas de la entrega 1 se fusionan en `/miembros`: meditaciones, respiraciones, sonidos y «Mi plan». El reproductor (entrega 2) no cambia. La entrega 4 (meditación personalizada) espera la regla de cuántas recibe cada persona Premium.

## Notas

- **Enlaces firmados en audios largos**: duran 5 minutos. Si el navegador necesita seguir leyendo una meditación larga después de eso, el reproductor pide un enlace nuevo y continúa en el mismo segundo.
- **La música baja con Web Audio** (necesita el CORS del bucket, ya configurado). Si un navegador no lo permite, usa el volumen del elemento.

- **Sonidos**: se muestran todos los sonidos tranquilos de la lista (13 músicas suaves y 9 ambientes, sin las 2 pistas enérgicas que usa el reproductor de respiraciones): 20 en total. Al añadir un sonido nuevo a `content/meditations.json` aparece solo.
- **Una reproducción a la vez** también en Sonidos.
- La CSP permite `media-src` hacia el almacenamiento (R2), porque los `<audio>` siguen la redirección a la URL firmada.
- Sin migraciones: las tablas `meditations` y `playback_progress` existen desde la migración 0000.
