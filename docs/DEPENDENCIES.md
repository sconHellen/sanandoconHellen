# Dependencias

Regla del proyecto: cada dependencia se justifica aquí. Versiones fijadas exactas (sin `^`) y con al menos dos semanas de publicación.

## Producción

| Paquete | Versión | Para qué | Alternativa descartada | Licencia |
|---|---|---|---|---|
| `next` | 16.4.5 | Framework (App Router, Route Handlers, Proxy, `next/font`, `next/image`) | Remix / Astro: el brief pide Next.js en Vercel | MIT |
| `react`, `react-dom` | 19.3.1 | UI | — (requerido por Next) | MIT |
| `drizzle-orm` | 0.45.4 | ORM tipado + consultas parametrizadas | **Prisma**: motor binario aparte, cliente generado más pesado y arranque en frío más lento en serverless. Drizzle es SQL-first, sin binario, y las migraciones son SQL legible y revisable en cada PR | Apache-2.0 |
| `@simplewebauthn/server` | 14.1.0 | Verificar passkeys (WebAuthn) del panel de administración | Implementarlo a mano: hay que decodificar CBOR/COSE y validar firmas, desafío, origen, RP y contador; un error ahí abre el panel. Es la librería recomendada por OWASP y la más usada, mantenida y auditada. Arrastra `@peculiar/asn1-*` y `tiny-cbor` | MIT |
| `@simplewebauthn/browser` | 14.0.0 | Llamar a `navigator.credentials` desde el panel (solo en `/admin`, no se carga en el landing) | Escribir la conversión base64url ↔ ArrayBuffer a mano: poco código pero propenso a errores entre navegadores | MIT |
| `postgres` (postgres.js) | 3.4.9 | Driver PostgreSQL | `@neondatabase/serverless`: nos ataría a Neon. postgres.js funciona con cualquier Postgres gestionado (Neon incluido vía URL con pooler). Se usa la 3.4.x estable en lugar de la 4.x (publicada hace < 3 semanas) | Unlicense |

## Desarrollo

| Paquete | Versión | Para qué | Alternativa descartada | Licencia |
|---|---|---|---|---|
| `typescript` | 5.9.3 | Tipado | TS 7 (nativo): demasiado nuevo para el ecosistema de Next | Apache-2.0 |
| `@types/node`, `@types/react`, `@types/react-dom` | 22.20.5 / 19.3.0 | Tipos | — | MIT |
| `drizzle-kit` | 0.31.11 | Generar y aplicar migraciones | Escribir SQL a mano: más propenso a desincronizarse del esquema | MIT |
| `@playwright/test` | 1.63.0 | Pruebas visuales y de extremo a extremo (6 rangos × 2 temas) | Cypress: sin WebKit; Playwright cubre Chromium, Firefox y WebKit (Safari) | Apache-2.0 |

Las pruebas unitarias usan el ejecutor nativo `node:test`: **cero dependencias** extra (sin Jest ni Vitest).

**Sin SDK para R2/S3:** la firma de enlaces (AWS SigV4) está en `lib/media/sigv4.ts` con `node:crypto` (≈ 50 líneas, verificada contra el ejemplo oficial de AWS). Alternativa descartada: `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` (decenas de paquetes para dos operaciones: firmar GET y PUT). Tampoco se usa ffmpeg en el producto: el corte MP3 sin pérdida está en `lib/media/mp3.ts`.

**Sin SDK de correo:** Resend se llama con un único `fetch` (`POST https://api.resend.com/emails`) en `lib/email/send.ts`. Alternativa descartada: el paquete `resend` (añade dependencias para una sola llamada HTTP). Cambiar de proveedor = cambiar esa función.

**Sin librería de autenticación:** enlaces de un solo uso, sesiones y dispositivos están en `lib/auth/` (tokens aleatorios de 32 bytes con `node:crypto`, solo el hash SHA-256 en la base). Alternativas descartadas: Auth.js / Lucia — su modelo (proveedores, varias sesiones) no encaja con "un dispositivo a la vez" y añadiría superficie que no usamos.

**Sin librería de PDF:** el formulario adjunto al aviso de la meditación personalizada es solo texto, así que `lib/email/text-pdf.ts` (~100 líneas) escribe el PDF a mano con las fuentes estándar Helvetica (WinAnsi: tildes, ñ, ¿ ¡). Alternativas descartadas: `pdfkit` y `pdf-lib` (más superficie de ataque para un documento de texto plano).

## Auditoría (`npm audit`)

- 4 avisos *moderate* en `esbuild` ≤ 0.24.2, arrastrado por `drizzle-kit` (vía `@esbuild-kit/*`). Afecta solo al **servidor de desarrollo de esbuild**, que no usamos; `drizzle-kit` es dependencia de desarrollo y no llega a producción. `npm audit fix --force` bajaría `drizzle-kit` a 0.18 (rompe). Se revisa en cada actualización de `drizzle-kit`.

## Historial de actualizaciones de seguridad

| Fecha | Paquete | De → a | Motivo |
|---|---|---|---|
| 2026-11-20 | `next` | 16.4.3 → 16.4.5 | 7 avisos *moderate* (GHSA-mfr8-8qww-v76h, GHSA-vc7v-qv4w-wrv8, GHSA-7qx7-33qx-rqx2, GHSA-f3mh-rxg3-f5g2, GHSA-pc58-hwjq-p385, GHSA-rhh4-g77r-r9qj, GHSA-vvgp-ww4w-46vf) en 16.0.0–16.4.4. Se elige la primera versión corregida con más de dos semanas publicada. `npm audit --omit=dev`: 0 vulnerabilidades. |
