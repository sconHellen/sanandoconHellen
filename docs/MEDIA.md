# Audios y videos: Cloudflare R2

Los audios del reproductor "Espacio para respirar" (y más adelante los videos de las meditaciones) viven en un **bucket privado de Cloudflare R2**. El sitio nunca expone el bucket: cada vez que alguien con permiso va a escuchar, el servidor comprueba su acceso y le entrega un **enlace firmado que caduca en 5 minutos**.

```
Navegador ──► /api/media/respiraciones/<audio> ──► ¿tiene acceso? ──► 302 a R2 (enlace de 5 min)
                                                      └─ no ──► 403
```

## Qué hay en el bucket

| Ruta en R2 | Qué es | Quién la escucha |
|---|---|---|
| `respiraciones/palabras.mp3` | Palabras sueltas y números (un archivo, tramos por segundo) | Regalo y planes |
| `respiraciones/cierre.mp3` | Palabras de cierre | Regalo y planes |
| `respiraciones/intros/<id>.mp3` (22) | Explicación de cada respiración, **cortada sin pérdida** del original | `cuadrada`: regalo. Las demás: planes |
| `respiraciones/fondos/<canción>.mp3` (13) | Canciones de fondo | `rio-sereno`: regalo. Las demás: planes |
| `originales/intros-v5.mp3`, `originales/palabras-v3.mp3` | Copias maestras | **Nadie** (el sitio no tiene ruta hacia ellas) |
| `meditaciones/voz/<archivo>.mp4` (12) | Voz de cada meditación (audio AAC en contenedor MP4), tal cual la entregó el equipo | `gratitud`: regalo. Las demás: planes |
| `meditaciones/fondos/<sonido>.mp4` (9) | Sonidos ambientales de las meditaciones (audio AAC, sin imagen; comprobado) | El sugerido de Gratitud (`amanecer-con-pajaros`): regalo. Los demás: planes |

Las canciones `.mp3` de `respiraciones/fondos/` las comparten respiraciones y meditaciones (se suben una sola vez).
Ruta pública de las meditaciones: `/api/media/meditaciones/voz/<id>` y `/api/media/meditaciones/fondo/<id>` (mismas reglas, mismo enlace de 5 minutos).

"Sin pérdida" significa que cada explicación es una copia exacta, byte por byte, de los bloques de audio del original: misma calidad, mismo formato (MP3 96 kbps, 44,1 kHz). El corte compensa además el retardo del codificador, así que la voz empieza en el mismo instante que en el original (comprobado: diferencia menor a 1 ms).

---

## Paso 1 · Crear el bucket (una vez)

1. **dash.cloudflare.com** → **R2 Object Storage** → **Create bucket**.
2. Nombre: **`sch-media`** · Ubicación: **Europe (EU)** (jurisdicción UE, RGPD) · **sin acceso público** (no actives *Public access* ni un dominio público).

## Paso 2 · CORS del bucket (obligatorio)

El navegador descarga los audios directamente desde R2, así que el bucket debe aceptar peticiones desde el sitio.

**R2 → `sch-media` → Settings → CORS Policy → Add CORS policy** y pega:

```json
[
  {
    "AllowedOrigins": ["*"],
    "AllowedMethods": ["GET"],
    "AllowedHeaders": ["*"],
    "MaxAgeSeconds": 3600
  },
  {
    "AllowedOrigins": ["https://www.sanandoconhellen.com", "https://sanandoconhellen.com", "https://stg.sanandoconhellen.com"],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["content-type"],
    "MaxAgeSeconds": 3600
  }
]
```

> `*` es seguro para `GET`: CORS no es lo que protege los audios; los protege la firma del enlace, que solo emite nuestro servidor y caduca en 5 minutos. Permite además que funcionen las Previews.
>
> La segunda regla (**`PUT`**, añadida el 2026-12-07) deja que Hellen suba desde el panel el audio de una **meditación personalizada** directamente a R2 (los archivos pesan más de lo que acepta Vercel). Solo desde el dominio del sitio, y además cada subida necesita un enlace firmado de 15 minutos que solo da el panel a un administrador. Sin esta regla, el panel dice *"No se pudo subir el archivo"*.

## Paso 3 · Clave de API

1. **R2 → Manage API tokens → Create API token**.
2. Permisos: **Object Read & Write** · Aplicar a: **solo el bucket `sch-media`** · Sin fecha de expiración (o la que prefieran, anotándola para rotarla).
3. Cloudflare muestra **una sola vez**: *Access Key ID* y *Secret Access Key*. El *Account ID* está en la página principal de R2.
4. **No los pegues en chats, correos ni archivos del repositorio.**

## Paso 4 · Variables en Vercel

**Settings → Environment Variables**, para **Production, Preview y Development**:

| Variable | Valor |
|---|---|
| `VIDEO_PROVIDER` | `r2` |
| `R2_ACCOUNT_ID` | Account ID |
| `R2_ACCESS_KEY_ID` | Access Key ID |
| `R2_SECRET_ACCESS_KEY` | Secret Access Key |
| `R2_BUCKET` | `sch-media` |
| `R2_JURISDICTION` | **Solo si** el bucket se creó con jurisdicción (p. ej. EU): `eu`. Si no, no la crees. |

¿Cómo saberlo? Cloudflare → R2 → `sch-media` → **Settings** → **S3 API**: si la dirección es `https://<cuenta>.eu.r2.cloudflarestorage.com/sch-media`, el bucket tiene jurisdicción EU.

Después: **Redeploy** de Production (y de la Preview que quieras probar).

## Paso 5 · Subir los audios (desde tu computadora)

**No los subas a mano por el panel de Cloudflare**: el script corta las 22 explicaciones y pone cada archivo en la ruta que el sitio espera.

1. Usa la carpeta con los paquetes descomprimidos del equipo de diseño (por ejemplo `F:\Hellen\Espacios`, **fuera** del proyecto). Pueden estar en subcarpetas; el script busca cada archivo por nombre y toma una sola copia de los repetidos:
   - respiraciones: `intros-v5.mp3`, `palabras-v3.mp3` y las 13 canciones `.mp3`
   - meditaciones: las 12 voces de las carpetas `voz\` y los 9 sonidos `.mp4` de `fondos\`
2. En VS Code, en la carpeta del proyecto (con `git pull` hecho para tener esta versión):

   ```powershell
   npm install
   ```

   ```powershell
   npm run media:prepare -- "C:\ruta\a\la\carpeta-de-audios"
   ```

   Debe decir **`Listo: … archivos en ./media-out`**. Si falta un archivo, te dice cuál.
   La carpeta puede tener subcarpetas (por ejemplo `F:\Hellen\Espacios`): el script busca dentro de todas.
   Las meditaciones con música propia (las de paquete) **no** se exigen aquí; al terminar, el script lista
   los `npm run media:paquete …` que faltan. **Ojo:** `media:prepare` vacía `media-out`, así que va
   **antes** de los paquetes, nunca después.
3. Crea en la raíz del proyecto un archivo **`.env.local`** (git lo ignora; nunca se sube) con:

   ```
   R2_ACCOUNT_ID=...
   R2_ACCESS_KEY_ID=...
   R2_SECRET_ACCESS_KEY=...
   R2_BUCKET=sch-media
   R2_JURISDICTION=eu        # solo si el bucket tiene jurisdicción EU
   ```

4. Sube:

   ```powershell
   npm run media:upload
   ```

   Verás `✓` por cada archivo subido y `=` por los que ya estaban idénticos en R2 (no se vuelven a subir). Al final: **`Listos 60 de 60 archivos …`**.
   Si algo está mal configurado, el script se detiene en el primer error y explica qué revisar (por ejemplo `NoSuchBucket` = nombre o jurisdicción del bucket). Los cortes de red se reintentan solos.
5. En Cloudflare → `sch-media` → **Objects** deben aparecer las carpetas `respiraciones/` y `originales/`.

## Agregar una meditación nueva (paquete de Hellen)

Cada meditación nueva llega como un `.zip` con `index.html` (la escena), `voz.mp4` y, a veces, `musica.mp4` (música propia que va sincronizada con la voz).

1. El desarrollador agrega sus datos (capítulos, frases, duración, colores) a `content/meditations.json` y la escena a `design/meditaciones/<grupo>/escenas/`. Así se hizo con *Espacio divino* (2026-12-01).
2. Tú, en tu computadora, descomprimes el `.zip` y ejecutas, con el **id** que te indique el desarrollador:
   ```bash
   npm run media:paquete -- divino "C:\Descargas\Conectar con lo divino"
   ```
   Copia los audios **sin cambios** a `media-out/` con el nombre correcto (no borra lo que ya había).
3. Sube:
   ```bash
   npm run media:upload
   ```
   Solo se envían los archivos nuevos; los que ya están en R2 se saltan.

| Id | Meditación |
|---|---|
| `divino` | Conectar con lo divino |
| `angel` | Tu ángel de la guarda |
| `arcangeles` | Arcángeles Miguel y Rafael |
| `escalera` | Subir la escalera de las emociones |
| `ansiedad` | Liberarte de la ansiedad y volver al presente |
| `volver` | Volver a ti en 7 minutos |
| `futuro` | Miedo al futuro |

La música propia se guarda en `meditaciones/musica/<id>-musica.mp4` y solo la oye quien tiene un plan (como las voces).

## Diseños de los espacios y escenas (HTML de Hellen)

Cada meditación se abre **dentro de su espacio**, como lo diseñó Hellen (2026-12-08): el nombre del espacio, el reproductor con **la escena animada propia de esa meditación**, su información al lado de los controles y, debajo, las demás meditaciones del mismo espacio.

Los HTML viven en `design/meditaciones/<espacio>/`:

| Archivo | Qué es |
|---|---|
| `index.html` | El diseño del espacio, con los textos de cada meditación (descripción, *Lo que te puede regalar*, *Un dato curioso*, canción sugerida, colores, capítulos y frases). |
| `escenas/<nombre>.html` | La escena animada de una meditación (solo dibuja el escenario; sigue el tiempo que le manda el reproductor). |
| `meditaciones/<título>.html` | La página suelta de cada meditación (referencia). |

**Cuando Hellen mande versiones nuevas:** reemplaza esos archivos y ejecuta

```bash
npm run design:espacios
```

Actualiza `content/meditations.json` (textos y colores; los audios no se tocan) y genera `content/escenas/<id>.html` sin los enlaces a Google Fonts. Las escenas se sirven en `/api/escenas/<id>` con la misma regla que los audios (la muestra gratis de cada espacio para todos; el resto con un plan) y **aisladas**: sin acceso a cookies ni a la página, sin red, y solo este sitio puede mostrarlas (`lib/media/scenes.ts`).

## Revisar que estén todos los audios (sin subir nada)

Desde tu computadora, en la carpeta del proyecto (usa las mismas claves de `.env.local`):

```bash
npm run media:revisar
```

Pregunta a R2 por **cada audio que usa el sitio** (voces de las 19 meditaciones, su música original, las 13 canciones, los ambientes, las 22 explicaciones de respiración, las palabras y el cierre) y dice cuáles faltan. No sube ni borra nada.

Para saber además si los archivos que tienes en una carpeta ya están en R2:

```bash
npm run media:revisar -- "C:\Descargas\Audios"
```

Recorre la carpeta y sus subcarpetas, **abre los `.zip` en memoria** (no los descomprime en el disco) y reconoce cada audio por su nombre:

- el mismo nombre que en R2 (`rio-sereno.mp3`, `piedra.mp4`…);
- `palabras-v3.mp3` e `intros-v5.mp3` (de este último salen las 22 explicaciones y el cierre: solo se comprueba que existan);
- los paquetes de Hellen: `voz.mp4` y `musica.mp4` dentro de un zip o carpeta con el **título o el id** de la meditación (`Conectar con lo divino.zip`, `divino/`), con o sin tildes;
- un audio con el título de la meditación o de la canción (`Miedo al futuro.mp4`).

| Marca | Significa |
|---|---|
| ✓ | Está en R2 y es idéntico |
| ≠ | Está en R2, pero el archivo es distinto (normal si `media:prepare` lo recortó; si no, súbelo de nuevo) |
| ✗ | Falta en R2: pásalo por `media:prepare` / `media:paquete` y `media:upload` |
| ? | No sé a qué audio del sitio corresponde (revisa el nombre) |
| ! | No lo pude leer: los `.rar` y `.7z` hay que descomprimirlos antes; los `.zip` de más de 2 GB también |

Termina con el código 0 si está todo, o 2 si falta algo.

## Paso 6 · Comprobar en el sitio

En la Preview o en Production, después del Redeploy:

- [ ] Sin dejar el correo: la Respiración cuadrada muestra **"Ábrela con tu regalo gratis"**; las demás, **"Ábrela con un plan"**.
- [ ] Deja el correo en el regalo → **Respirar ahora** → **Empezar**: se oye la explicación, luego "Inhala", la campana y "Río sereno" de fondo.
- [ ] **Saltar intro**, **Pausar**, **Continuar** y **Terminar** funcionan.
- [ ] Si no suena: abre las herramientas del navegador (F12) → **Consola** (los mensajes del reproductor empiezan con `[respirar]`) y Vercel → **Logs** (los del servidor empiezan con `[media]`).

### Problemas que ya nos pasaron

| Síntoma | Causa | Solución |
|---|---|---|
| Consola: *blocked by CORS policy* **y** `400 (Bad Request)` en `…r2.cloudflarestorage.com` | El 400 es la causa real; R2 no añade CORS a sus errores. Pasó con `R2_BUCKET=sch_bucket` (guion bajo) cuando el bucket es `sch-bucket`: R2 no admite `_` en nombres de bucket | Escribir a mano el nombre exacto en `R2_BUCKET` (Vercel, los tres entornos) y **Redeploy** |
| Consola: *blocked by CORS policy* sin 400 | Falta la política CORS del bucket (paso 2), o no se pulsó **Save** | Paso 2 |
| `NoSuchBucket` al subir o 404 en R2 | El bucket tiene jurisdicción EU y falta `R2_JURISDICTION=eu` | Agregarla en `.env.local` y en Vercel |
| `/api/media/...` responde 503 | Faltan variables R2 o `VIDEO_PROVIDER` no es `r2`; los Logs dicen cuál (`[media] …`) | Paso 4 |
| Ver el detalle de un error de R2 | El navegador lo oculta cuando hay CORS | F12 → Network → clic derecho en la línea roja → **Open in new tab** (antes de 5 min) |

---

## Cambiar a la cuenta definitiva de Cloudflare (migración)

El sitio no guarda enlaces a Cloudflare, solo las rutas de cada archivo. Para migrar:

1. En la cuenta nueva: pasos 1 a 3 (mismo nombre de bucket o uno nuevo).
2. `npm run media:upload` con las claves nuevas en `.env.local` (la carpeta `media-out` se puede regenerar con `media:prepare`).
3. Cambia las cinco variables del paso 4 en Vercel → **Redeploy**.
4. Comprueba (paso 6) y, cuando todo funcione, borra el bucket y la clave de la cuenta personal.

## Rotar la clave (cada 6–12 meses o si se filtra)

1. Cloudflare: crea una clave nueva (paso 3).
2. Vercel: reemplaza `R2_ACCESS_KEY_ID` y `R2_SECRET_ACCESS_KEY` → **Redeploy**.
3. Cloudflare: **revoca** la clave anterior.

## Para desarrolladores

| Pieza | Dónde |
|---|---|
| Corte MP3 sin pérdida (marcos MPEG + retardo del codificador) | `lib/media/mp3.ts` · pruebas `tests/unit/mp3.test.ts` |
| Firma de enlaces S3/R2 (SigV4, sin SDK) | `lib/media/sigv4.ts` · probado con el ejemplo oficial de AWS |
| Reglas de acceso (regalo / plan) | `lib/media/breathing-assets.ts` · `tests/unit/breathing-access.test.ts` |
| Ruta de entrega | `app/api/media/respiraciones/[...asset]/route.ts` (límite: 120 peticiones / 10 min por IP) |
| Proveedor (`r2` o `local`) | `lib/media/storage.ts`. `local` lee `media-out/` (o `MEDIA_LOCAL_DIR`) y solo se usa fuera de Vercel |
| Tiempos de cada explicación cortada | `content/breathing-audio.json` (lo genera `media:prepare`; se versiona) |
| Datos del reproductor | `content/breathing.ts` (portado 1:1 de `design/respiraciones/index.html`) |

En local: `npm run media:prepare -- <carpeta>` y `npm run dev`: el reproductor usa `media-out/` sin R2.
