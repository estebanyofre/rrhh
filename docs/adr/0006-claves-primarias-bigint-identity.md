---
status: proposed
---

# Claves primarias `bigint identity`

Todas las tablas usan `id bigint generated always as identity`, salvo `usuarios.id`, que es `uuid` porque tiene que coincidir con `auth.users.id`. Llama la atención en un proyecto sobre Supabase, donde la costumbre es `uuid` en todas partes. Seguimos la recomendación de Postgres del propio Supabase: con una sola base, `bigint identity` da índices más chicos y mejor localidad que los `uuid` aleatorios, y los identificadores no se exponen al público.

## Considered options

- **`uuid` aleatorio en todas las tablas.** Descartado: es la opción que el skill de Supabase marca como subóptima por la fragmentación del índice.
- **`uuid` v7.** Descartado: requiere una extensión extra y no aporta nada en una sola base.

## Consequences

- Hay dos tipos de clave en el mismo esquema. Las foráneas hacia `usuarios` son `uuid`; todas las demás, `bigint`.
- En TypeScript los `bigint` de identidad se mapean a `number`, que alcanza de sobra para el volumen del sistema.
- Los identificadores aparecen en las URLs internas de la aplicación. Como es correlativo, no se usa como dato de negocio ni como número de legajo.
