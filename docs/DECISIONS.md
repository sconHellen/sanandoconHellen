# Decisiones confirmadas

Registro de decisiones tomadas por la dueña del proyecto. Donde difieran del brief (`CLAUDE.md`), **prevalecen estas**.

| Fecha | Tema | Decisión | Consecuencias en el producto |
|---|---|---|---|
| 2026-11-15 | Precios | Se usan los precios del landing: Básico 7,90 USD/mes o 49 USD/año · Premium 14,90 USD/mes o 99 USD/año · Meditación creada para ti 22 USD · Sesión 1 a 1 55 USD · Premium paga 15 % menos en sesiones. | Precios en `config/plans.ts` (único lugar). Se muestran en USD; Hotmart cobra en la moneda local. Faltan los ids de producto/oferta y enlaces de checkout de Hotmart. |
| 2026-11-15 | Reserva de sesiones 1 a 1 | **Calendly** (después del pago) + Zoom. No se construye reserva propia. | La pestaña "Sesiones 1 a 1" de la app enlaza o incrusta Calendly en vez del calendario de 3 pasos de la maqueta. Si se incrusta, la CSP debe permitir `calendly.com` en `frame-src`. Calendly ya muestra la hora del país de cada persona. Falta el enlace de Calendly. |
| 2026-11-15 | País de operación | **Malta**. Aplica el RGPD. | Zona horaria de referencia `Europe/Malta`. Se elimina "Horario de Costa Rica (GMT-6)" de la maqueta. Los textos legales deben nombrar al responsable en Malta. |
| 2026-11-15 | Biografía de Hellen | Por ahora se mantienen **ambas versiones**: landing = texto del landing (historia de la enfermedad); app = texto de la app (2020 + línea de tiempo). Pendiente confirmación final. | Sin cambios hasta la confirmación. |
| 2026-11-15 | Servicios sueltos | Los del **landing**: Meditación creada para ti, Sesión 1 a 1 y Acompañamiento personalizado (por WhatsApp, sin precio fijo). | Se descartan "Programa de 4 sesiones" y "Primera conversación gratis" de la maqueta de la app. |
| 2026-11-15 | Testimonios | Enoc y Andrea **dieron su permiso**. | Se pueden publicar. El tercer testimonio sigue como marcador hasta tener uno real con permiso. |
| 2026-11-15 | Garantía | **7 días** con devolución, como dicen las FAQ del landing. | Se configurará en el producto de Hotmart más adelante. |
| 2026-11-15 | Sección "Muy pronto: la app" | **Se mantiene.** La app móvil la desarrollará otra persona del equipo. | El formulario de aviso pedirá consentimiento explícito (RGPD) y guardará el correo. |
| 2026-11-20 | Reproductor de respiraciones | Se integra el reproductor "Espacio para respirar" diseñado por Hellen **en la misma página web, con el mismo formato**, manteniendo toda su lógica. Los audios **no se recortan** (intros y palabras siguen en un archivo cada uno, con tramos por segundo). | Reimplementación con la identidad del proyecto; referencia en `design/respiraciones/`. |
| 2026-11-20 | Nombres de las respiraciones | Se usan los **nombres nuevos** del reproductor en todo el sitio (p. ej. "Respiración reducida", "Respiración de fuego"). | Se actualiza `content/catalog.ts`. |
| 2026-11-20 | "Dato curioso" de cada respiración | Se publican tal como están. Son información, no promesas médicas; el aviso "no sustituye la atención médica o psicológica" ya está en el sitio y se reforzará en el marketing. | — |
| 2026-11-20 | Almacenamiento de audio (y luego video) | Almacenamiento de archivos con enlaces firmados; preferencia: **Cloudflare R2**. No en la base de datos ni en Google Drive. | La base guarda solo los datos de cada audio. |
| 2026-11-20 | Explicaciones del reproductor | Se **separan sin pérdida** (copia exacta de los bloques MP3, misma calidad), para que nadie descargue las 22 al practicar una. El original se guarda como copia maestra privada. | `npm run media:prepare`; ver `docs/MEDIA.md`. |
| 2026-11-20 | Qué abre el regalo en el reproductor | Respiración cuadrada completa (explicación, palabras, cierre) y su fondo sugerido "Río sereno". Todo lo demás, con un plan. | Reglas en `lib/media/breathing-assets.ts`. |
| 2026-11-20 | Cuenta de Cloudflare | Se usa la cuenta personal mientras se formaliza la empresa; migración documentada en `docs/MEDIA.md`. | — |
| 2026-11-20 | Catálogo con ventana (modal) | Las 22 respiraciones pasan a ser **un grupo más dentro de "Las meditaciones"**. Cada meditación o respiración se abre en una **ventana** con su reproductor (el de respiración con el formato de Hellen). Sin correo: todo bloqueado. Con el regalo: solo lo del regalo disponible. Con suscripción: todo. Se quita la sección separada "22 respiraciones guiadas" y el reproductor siempre visible. | Sustituye a la decisión "reproductor en la misma página". |
| 2026-11-20 | Contenido del regalo | **Respiración cuadrada** + **"Gratitud antes de abrir los ojos"** (video; se activa cuando llegue). | — |
| 2026-11-20 | Respiraciones: sección propia | Corrección de la decisión anterior: las 22 respiraciones **no son meditaciones**. Vuelven a su sección propia "Espacio para respirar" (después de "Las meditaciones"). Se mantiene la ventana y los estados por acceso en ambas secciones. | — |
| 2026-11-28 | Meditaciones reales | El catálogo del landing usa los **6 grupos y 19 meditaciones** de la portada "Espacio para meditar" (Entrar en calma, Sanar, Manifestar, Espacio divino, Mañanas cortas, Noches). "Entrar en calma" y "Espacio divino" se muestran como **Próximamente** hasta recibir sus paquetes. | Datos en `content/meditations.json` (generado de `design/meditaciones/`). |
| 2026-11-28 | Audios de meditaciones | Las 12 voces y los 9 sonidos `.mp4` (solo audio, comprobado) se suben **tal cual** a R2. El reproductor de meditaciones (voz, frases, capítulos, escena animada) se construye en la Fase 5. | `npm run media:prepare` + `media:upload`. |
| 2026-11-29 | Pago atrasado | **5 días de gracia** con acceso antes de perderlo. | `GRACE_DAYS` en `config/plans.ts`. |
| 2026-11-29 | Reclamo del comprador (`PURCHASE_PROTEST`) | **No se quita el acceso**; el caso se marca para revisión (`hotmart_review`). | `lib/hotmart/effects.ts`. |
| 2026-11-29 | Webhook de producción | Registrado en Hotmart: `https://sanandoconhellen.com/api/hotmart/webhook`, versión 2.0.0, todos los eventos. Dominio propio `sanandoconhellen.com` activo. | — |
| 2026-11-30 | Congruencia de lo que se promete | **Se mantiene "una meditación nueva cada mes"** (compromiso confirmado). Meditación personalizada de Premium: **anual, al unirse; mensual, desde el tercer mes**; llega 8–10 días después de enviar el formulario (misma regla en planes, sección Premium y preguntas frecuentes). Se dice claramente **"un dispositivo a la vez"** y se añaden los **Sonidos** a lo que incluye el plan. | `components/landing/Plans.tsx`, `content/faq.ts`, `app/(marketing)/page.tsx`. |
| 2026-11-30 | Páginas públicas | El landing sigue siendo **una sola página de venta**; se añaden páginas públicas aparte para el catálogo (`/meditaciones`, `/meditaciones/<meditación>`, `/respiraciones`, `/respiraciones/<técnica>`), estáticas, para SEO. | — |
| 2026-11-30 | Acceso de cortesía | El panel permite dar acceso Básico o Premium por un tiempo, sin Hotmart (pruebas, colaboraciones, regalos). | — |
| 2026-12-01 | Espacio divino | Llegaron sus 3 paquetes: **Conectar con lo divino** (14 min), **Tu ángel de la guarda** (16 min) y **Arcángeles Miguel y Rafael** (16 min). Dejan de ser "Próximamente". Traen **música propia** sincronizada con la voz (no un fondo a elegir). | Datos en `content/meditations.json`; audios con `npm run media:paquete` + `media:upload`. Falta su **descripción**, "lo que te puede regalar" y el dato curioso: mientras tanto se muestra la frase de propósito. |

## Abiertas


- Paquete de "Entrar en calma" (HTML + audios).
- Espacio divino: descripción, "lo que te puede regalar" y dato curioso de sus 3 meditaciones.
- Confirmación final de la biografía.
