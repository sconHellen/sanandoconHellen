# Sanando con Hellen

Landing público + app de miembros de meditaciones. Next.js 16 · React 19 · TypeScript · PostgreSQL (Drizzle) · Vercel.

- Brief y fuente de verdad: [`CLAUDE.md`](CLAUDE.md)
- Fases: [`docs/PHASE-1.md`](docs/PHASE-1.md) · [`docs/PHASE-2.md`](docs/PHASE-2.md) · [`docs/PHASE-3.md`](docs/PHASE-3.md) · [`docs/PHASE-4.md`](docs/PHASE-4.md) · Acceso: [`docs/ACCESS.md`](docs/ACCESS.md) · Panel: [`docs/ADMIN.md`](docs/ADMIN.md)
- Dependencias justificadas: [`docs/DEPENDENCIES.md`](docs/DEPENDENCIES.md)
- Decisiones confirmadas: [`docs/DECISIONS.md`](docs/DECISIONS.md)
- Puesta en marcha en Vercel: [`docs/VERCEL.md`](docs/VERCEL.md)
- Audios y videos (Cloudflare R2): [`docs/MEDIA.md`](docs/MEDIA.md)
- Pagos y suscripciones (Hotmart): [`docs/HOTMART.md`](docs/HOTMART.md)

## Desarrollo

```bash
npm install
cp .env.example .env.local
npm run dev
```

## Pruebas

```bash
npm test
npm run build && npm run test:visual
```

Con una base PostgreSQL desechable (se borra en cada ejecución), las pruebas de integración y las del área de miembros/acceso en el navegador también corren:

```bash
TEST_DATABASE_URL="postgres://usuario@localhost:5433/schtest?sslmode=disable" npm run test:integration
```

```bash
TEST_DATABASE_URL="postgres://usuario@localhost:5433/schtest?sslmode=disable" npm run test:visual
```
