# RRHH

Sistema interno de recursos humanos: legajos, categorías y sueldos, faltas, sanciones, vacaciones, planilla de sueldos e indicadores.

Monolito modular con DDD y TDD, en Next.js con TypeScript y Supabase (PostgreSQL, Auth y Storage).

## Documentación

Todo el diseño y el plan de implementación están en [`docs/`](docs/README.md). El vocabulario del negocio, en [`GLOSSARY.md`](GLOSSARY.md).

## Requisitos

- Node.js 24 o superior
- Docker Desktop, para Supabase en local

## Empezar

```sh
npm install
cp .env.example .env
npm run db:start      # levanta Supabase en local e imprime las claves para completar .env
npm run db:reset      # aplica las migraciones y los datos de demostración
npm run dev
```

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Aplicación en local |
| `npm run check` | Lint, tipos y tests unitarios |
| `npm run test:integration` | Tests contra la base local |
| `npm run db:start` | Levanta Supabase en local |
| `npm run db:local:habilitar-login` | Habilita la conexión de `rrhh_app` en Supabase local si el rol quedó en `NOLOGIN` después de un reset o de las pruebas |
| `npm run db:reset` | Reaplica migraciones y seed |
| `npm run db:test` | Tests SQL con pgTAP |
| `npm run build` | Build de producción |
