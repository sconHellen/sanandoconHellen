# Audios y videos: Cloudflare R2

Los audios del reproductor "Espacio para respirar" (y más adelante los videos de las meditaciones) viven en un **bucket privado de Cloudflare R2**. El sitio nunca expone el bucket: cada vez que alguien con permiso va a escuchar, el servidor comprueba su acceso y le entrega un **enlace firmado que caduca en 5 minutos**.

```
Navegador ──► /api/media/respiraciones/<audio> ──► ¿tiene acceso? ──► 302 a R2 (enlace de 5 min)
                                                      └─ no ──► 403
```

## Qué hay en el bucket

Desde el 2026-12-08, una carpeta por espacio y por meditación, y una sola carpeta de fondos compartida (las rutas se definen en un solo lugar: `lib/media/keys.ts`).

| Ruta en R2 | Qué es | Quién la escucha |
|---|---|---|
| `meditaciones/<espacio>/<id>/voz.mp4` (19) | Voz de cada meditación (audio AAC en MP4), tal cual la entregó el equipo. `<espacio>`: `entrar-en-calma`, `sanar`, `manifestar`, `espacio-divino`, `mananas-cortas`, `noches` | La muestra gratis de cada espacio: todos. Las demás: planes |
| `meditaciones/<espacio>/<id>/musica.mp4` (19) | Música original de cada meditación, sincronizada con la voz | Igual que la voz |
| `fondos/<archivo>` (22) | Las 13 canciones `.mp3` y los 9 ambientes `.mp4` (sin imagen), compartidos por respiraciones y meditaciones | `rio-sereno` y los sugeridos de las muestras gratis: todos. Los demás: planes |
| `respiraciones/palabras.mp3` | Palabras sueltas y números (un archivo, tramos por segundo) | Regalo y planes |
| `respiraciones/cierre.mp3` | Palabras de cierre | Regalo y planes |
| `respiraciones/intros/<id>.mp3` (22) | Explicación de cada respiración, **cortada sin pérdida** del original | `cuadrada`: regalo. Las demás: planes |
| `originales/intros-v5.mp3`, `originales/palabras-v3.mp3` | Copias maestras | **Nadie** (el sitio no tiene ruta hacia ellas) |

Rutas públicas (no cambian): `/api/media/meditaciones/voz/<id>`, `/musica/<id>`, `/fondo/<id>` y `/api/media/respiraciones/…` (mismas reglas, enlace de 5 minutos).
Todas las meditaciones tienen música original: en *Mi espacio* aparece en el selector («Música original de la meditación»), pero cada una sigue empezando con su canción sugerida. En el landing no cambia nada.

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

**No los subas a mano por el panel de Cloudflare**: el script elige la versión buena de cada audio, corta las 22 explicaciones y pone cada archivo en la ruta que el sitio espera.

1. Ten **una carpeta con todos los audios** fuera del proyecto (por ejemplo `F:\Audios`). No hace falta renombrar nada:
   - una subcarpeta por espacio y dentro una por meditación, con el **título** de la meditación (`Sanar\Sanando a mamá\…voz.mp4`, `…musica.mp4`); los prefijos en el nombre (`meditaciones_sonidos_voz.mp4`) y las versiones (`voz-v2.mp4`) se entienden;
   - `intros-v5.mp3` y `palabras-v3.mp3` (las otras versiones se ignoran);
   - las 22 canciones y ambientes (`rio-sereno.mp3`, `mar-en-calma.mp4`…), en cualquier carpeta; si están repetidas se toma una sola;
   - lo que esté dentro de una carpeta llamada **`descartadas`** se ignora.
2. En VS Code, en la carpeta del proyecto (con `git pull` hecho):

   ```powershell
   npm install
   ```

   ```powershell
   npm run media:prepare -- "F:\Audios"
   ```

   Lee todos los audios (tarda un poco) y muestra un informe, que también guarda en `media-informe.txt`:
   - **ELEGIDOS**: qué archivo va a cada ruta de R2. De cada voz se elige la que **dura lo mismo que el diseño** (±3 s), porque es la que va a tiempo con las frases y la escena; si hay dos iguales, la que tiene el número de versión del diseño. Con ⚠ las que se usaron aunque difieren un poco (hasta 15 s): escúchalas.
   - **DUDOSOS**: no se preparan. Deja solo el bueno (mueve los demás a `descartadas`) y vuelve a correr.
   - **FALTAN** y **NO SE USAN** (versiones anteriores, archivos que no corresponden a nada).

   `media:prepare` vacía `media-out` cada vez.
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
5. En Cloudflare → `sch-media` → **Objects** deben aparecer `meditaciones/`, `fondos/`, `respiraciones/` y `originales/`.
6. Comprueba con `npm run media:revisar` que no falte nada.

### Cambio de rutas del 2026-12-08 (una sola vez)

Antes las voces estaban en `meditaciones/voz/`, la música en `meditaciones/musica/` y los fondos en `respiraciones/fondos/` y `meditaciones/fondos/`. Orden para no cortar el sitio:

1. `media:prepare` + `media:upload` con la carpeta completa (lo viejo no se toca).
2. `npm run media:revisar` → «Todo lo que usa el sitio está en R2».
3. Se publica la versión del sitio que lee las rutas nuevas (PR a `stg`, probar en la Preview, luego producción).
4. Con producción funcionando, borra en Cloudflare las carpetas viejas: `meditaciones/voz/`, `meditaciones/musica/`, `meditaciones/fondos/` y `respiraciones/fondos/`.

## Agregar una meditación nueva (paquete de Hellen)

Cada meditación nueva llega como un `.zip` con `index.html` (la escena), `voz.mp4` y `musica.mp4` (música propia sincronizada con la voz).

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

Los ids están en `content/meditations.json` (por ejemplo `divino`, `mama`, `dormir`). La voz y la música quedan en `meditaciones/<espacio>/<id>/`.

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

## Meditaciones personalizadas con su escena (paquete .zip)

Desde el 2026-12-11 Hellen entrega una personalizada **con el mismo paquete que las del catálogo**, desde el panel (*Personalizadas › pedido › Subir y entregar*), sin comandos:

1. Elige el `.zip` tal cual lo exporta su equipo: `index.html` (su página con la escena y el reproductor), la voz (`voz.mp4`, o el nombre que use el `index.html`, p. ej. `voz-v2.mp4`) y, si tiene, la música (`musica.mp4`). Puede venir dentro de una carpeta.
2. El navegador sube el `.zip` directo a R2 (misma regla CORS `PUT` de arriba). El servidor lo abre, comprueba que esté todo y guarda en `personalizadas/<pedido>/<código>/`:
   - `voz.mp4` y `musica.mp4`, **sin tocar**;
   - `escena.html`: su página convertida en escena (solo el escenario, sin audio propio, siguiendo el tiempo del reproductor). Es la misma conversión con la que se hicieron las 19 escenas del catálogo, y las pruebas lo comprueban contra todas ellas.
   El `.zip` no se guarda. Los capítulos, las frases, la duración y cuándo baja la música se leen del `index.html` (sin ejecutarlo) y quedan en la base (`custom_meditations.player`).
3. La persona la abre en *Mi espacio › Escuchar tu meditación* (`/miembros/mi-meditacion/<id>`), con el reproductor de los espacios: escena, frases, capítulos, su música, velocidad, marca de agua con su nombre y un solo audio a la vez.

Solo la dueña (con su pago vigente) o un administrador pueden pedir la voz, la música (`/api/media/personalizada/<id>?parte=musica`) o la escena (`/api/escenas/personalizada/<id>`); a cualquier otra cuenta le responde *no encontrado*. La escena se sirve aislada como las del catálogo. Al reemplazar la entrega o borrar la cuenta se borran los tres archivos.

Espacio que ocupa: una personalizada de unos 15 minutos pesa unos 25–35 MB (mil ≈ 30 GB).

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
