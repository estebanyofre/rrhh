# RRHH

Sistema interno de RRHH: legajos, categorías y sueldos, faltas, sanciones, vacaciones, planilla de sueldos e indicadores. Monolito modular con DDD y TDD, en Next.js con TypeScript y Supabase (PostgreSQL, Auth, Storage). El diseño completo está en `docs/`.

## Estado

Solo hay documentación: el diseño está escrito y en revisión, y todavía no hay código. Cuando el usuario pida implementar, arrancar por la Fase 0 de `docs/01-arquitectura.md` (sección 24) y completar «Comandos» en este archivo.

`next dev` (16.3 o superior) genera sus propias reglas para agentes en `AGENTS.md`. Si eso pasa, conservar este archivo y agregar las de Next.js al final.

## Qué leer antes de cada tarea

| Antes de… | Leer |
|---|---|
| nombrar un concepto del negocio, en código, texto o interfaz. Los identificadores van sin tildes | `GLOSSARY.md` |
| crear carpetas, módulos o capas; abrir una transacción; escribir o ejecutar un test | `docs/01-arquitectura.md` |
| escribir una regla de negocio (`RN-*`), un agregado, un estado o un error de dominio | `docs/02-diseno-entidades.md` |
| crear o cambiar una tabla, una migración, una política RLS o una vista | `docs/03-der.md` |
| implementar un caso de uso (`UC-*`), un permiso o una entrada del menú | `docs/04-uml.md` |
| armar una pantalla, un componente, un color o un ícono | `docs/05-diseno-de-interfaz.md` y `docs/systemdesign.md` |
| preguntarse por qué algo está hecho así | `docs/adr/` |

## Reglas que cruzan todo el proyecto

1. **Test primero.** Cada regla `RN-*` y cada caso de uso `UC-*` se implementan con un test que lleva ese código en el nombre, escrito antes del código y visto fallar.
2. **Dominio puro.** `src/domain` y `src/application` se mantienen sin imports de Next.js, React, Supabase ni Drizzle.
3. **Permiso antes que datos.** Todo caso de uso verifica permiso y alcance del usuario antes de leer o escribir.
4. **Preguntar antes de inventar.** Si los documentos no cubren un caso de negocio, consultar al usuario. Lo que decida va al glosario, a `02-diseno-entidades.md` o a un ADR, en el mismo cambio.
5. **Una sola fuente de verdad.** Un cambio de decisión se registra en un ADR (nuevo, o con su estado cambiado) y el documento que lo describe se actualiza en el mismo commit. Si el código y un documento se contradicen, se corrigen juntos.

## Decisiones que van contra la costumbre

- Claves primarias `bigint identity`; `uuid` solo en `usuarios.id` (ADR 0006).
- Dinero en centavos y tasas en milésimas de punto, siempre enteros (`01-arquitectura.md`, sección 15).
- Fechas calendario como texto `YYYY-MM-DD`, sin zona horaria (`01-arquitectura.md`, sección 15).
- La aplicación se conecta con el rol `rrhh_app`; las migraciones, como dueño (`03-der.md`, sección 10).
- Un precio cerrado nunca se modifica y una planilla pagada es inmutable (ADR 0003 y ADR 0004).

## Skills

`tdd`, `domain-modeling`, `codebase-design`, `supabase-postgres-best-practices`, `supabase`, `supabase-server`, `vercel-react-best-practices`, `modern-web-guidance`, `webapp-testing`, `deploy-to-vercel`, `vercel-cli-with-tokens`, `env-vars`.

## Comandos

Todavía no existen. Al crear el proyecto, reemplazar esta línea por los comandos de lint, tipos, tests, migraciones y ejecución local.
