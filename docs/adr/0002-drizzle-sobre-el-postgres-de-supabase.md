---
status: proposed
---

# Drizzle sobre el PostgreSQL de Supabase

Los repositorios usan Drizzle sobre una conexión directa al PostgreSQL de Supabase, y `supabase-js` queda solo para Auth y Storage, en lugar de usar `supabase-js` (la Data API) como único medio de acceso. La razón es que la generación de la planilla necesita transacciones de varias filas con bloqueos, que los indicadores necesitan agregaciones en SQL y que el dominio necesita tipos; con la Data API eso solo se consigue escribiendo funciones RPC.

## Considered options

- **Solo `supabase-js`.** Descartado por lo anterior: cada escritura compuesta habría sido una función RPC con SQL a mano.
- **Kysely.** Descartado por empate técnico: Drizzle genera las migraciones desde el esquema en TypeScript y Kysely no.

## Consequences

- La Data API no se usa. Los roles `anon` y `authenticated` no tienen permisos sobre las tablas.
- La aplicación se conecta con un rol propio, `rrhh_app`, que no es dueño de las tablas. Por eso RLS se aplica también a la aplicación.
- La conexión pasa por el pooler en modo transacción, con las consultas preparadas desactivadas.
- Las migraciones las genera `drizzle-kit` y las aplica la CLI de Supabase. En la fase 0 se confirma que los nombres de archivo son compatibles.
