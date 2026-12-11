# RRHH

Sistema interno de RRHH: legajos, categorías y sueldos, faltas, sanciones, vacaciones, planilla de sueldos e indicadores. Monolito modular con DDD y TDD, en Next.js con TypeScript y Supabase (PostgreSQL, Auth, Storage). El diseño completo está en `docs/`.

## Estado

Solo hay documentación y todavía no hay código. El plan de implementación está en `docs/06-plan-de-implementacion.md`, listo para revisar. Cuando el usuario lo apruebe y pida iniciar, ejecutarlo ticket por ticket en el orden de dependencias, detenerse al final de cada hito para mostrar la demo, y completar «Comandos» en este archivo al crear el proyecto.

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
| arrancar la implementación, o retomarla después de una pausa | `docs/06-plan-de-implementacion.md` |
| empezar cualquier tarea, o retomar el trabajo de otra sesión | brain `rrhh` de rsc-brain: `mem_context` según la tarea y `mem_search` de antecedentes; abrir sesión al empezar (ver «Memoria compartida») |

## Reglas que cruzan todo el proyecto

1. **Test primero.** Cada regla `RN-*` y cada caso de uso `UC-*` se implementan con un test que lleva ese código en el nombre, escrito antes del código y visto fallar.
2. **Dominio puro.** `src/domain` y `src/application` se mantienen sin imports de Next.js, React, Supabase ni Drizzle.
3. **Permiso antes que datos.** Todo caso de uso verifica permiso y alcance del usuario antes de leer o escribir.
4. **Preguntar antes de inventar.** Si los documentos no cubren un caso de negocio, consultar al usuario. Lo que decida va al glosario, a `02-diseno-entidades.md` o a un ADR, en el mismo cambio.
5. **Una sola fuente de verdad.** Un cambio de decisión se registra en un ADR (nuevo, o con su estado cambiado) y el documento que lo describe se actualiza en el mismo commit. Si el código y un documento se contradicen, se corrigen juntos.

## Memoria compartida (rsc-brain)

El proyecto usa rsc-brain como memoria compartida entre agentes y personas. El servidor MCP `rsc-brain` está configurado solo para este proyecto en `opencode.json` (`http://127.0.0.1:8090/mcp`) y el brain es `rrhh`. La documentación del repo (`docs/`, `GLOSSARY.md`) sigue siendo la fuente de verdad del diseño: el brain guarda contexto, decisiones y aprendizajes, y no la reemplaza. El detalle operativo está en la skill `rsc-brain`.

- **Al empezar una tarea:** resolver el brain (`brain_resolve` con `git remote get-url origin`; si el repo todavía no está vinculado en la web, nombrar `rrhh` explícitamente), leer el contexto (`mem_context` con la tarea) y abrir una sesión (`mem_session_start`) para guardar en ella.
- **Antes de decidir:** buscar en el brain (`mem_search`) reglas, decisiones y antecedentes (`RN-*`, `UC-*`, ADR, tickets). Si el brain contradice un documento del repo, prevalece el documento y se corrige el brain en el mismo cambio (regla 5).
- **Mientras se trabaja:** guardar con `mem_save` cada decisión con su porqué, aprendizaje, intento fallido y corrección de la persona, con un `topic` estable para lo que evoluciona (así se revisa en vez de duplicar). Nunca guardar secretos.
- **Al cerrar:** `mem_session_summary` con objetivo, hecho, descubierto, decidido y pendiente, y mencionar la sesión en el ticket.
- **Compilar la wiki:** cuando haya entradas sin compilar que merezcan página, `brain_compile_pack` y `brain_propose` citando las entradas; leer las advertencias (`brain_check`) antes de proponer.
- **Si el MCP no responde:** seguir con la documentación del repo y anotarlo en el ticket; no bloquear la tarea.

## Flujo de trabajo con tickets de GitHub

Todo cambio se registra y se sigue en un ticket de GitHub, en este orden:

1. **Ticket antes del cambio.** Antes de tocar el repositorio se crea un ticket que describe el problema y el cambio. Si el cambio corresponde a un ticket del plan (`T0.1`…), el título lleva ese código y el cuerpo, su plan completo.
2. **Plan completo en el ticket.** El ticket contiene el plan: los pasos en orden y cómo se verifica el resultado, como lista de tareas. Si falta o está incompleto, se genera y se publica en el ticket antes de implementar.
3. **Una rama por ticket.** La implementación va en una rama `{type}/TK-{numero}-{titulo}`, por ejemplo `docs/TK-2-flujo-de-trabajo`: `{numero}` es el número del ticket, `{type}` es `feat`, `fix`, `docs`, `refactor`, `test` o `chore`, y `{titulo}` va en minúsculas, sin tildes y con guiones. `main` queda solo para integrar.
4. **Avance en el ticket.** Cada tarea terminada se marca en el ticket. Al pausar, se comenta qué falta, qué bloquea y cuál es el próximo paso; al retomar, se lee el ticket y se continúa en la misma rama.
5. **PR opcional.** Si se abre una pull request, se vincula al ticket.

## Decisiones que van contra la costumbre

- Claves primarias `bigint identity`; `uuid` solo en `usuarios.id` (ADR 0006).
- Dinero en centavos y tasas en milésimas de punto, siempre enteros (`01-arquitectura.md`, sección 15).
- Fechas calendario: texto ISO `YYYY-MM-DD` (`Fecha`) en el backend y `date` en la base; en la interfaz se muestran y se ingresan siempre como `DD/MM/YYYY`, sin hora ni zona (`01-arquitectura.md`, sección 15; ADR 0008).
- La aplicación se conecta con el rol `rrhh_app`; las migraciones, como dueño (`03-der.md`, sección 10).
- Un precio cerrado nunca se modifica y una planilla pagada es inmutable (ADR 0003 y ADR 0004).

## Skills

`tdd`, `domain-modeling`, `codebase-design`, `supabase-postgres-best-practices`, `supabase`, `supabase-server`, `vercel-react-best-practices`, `modern-web-guidance`, `webapp-testing`, `deploy-to-vercel`, `vercel-cli-with-tokens`, `env-vars`, `rsc-brain`.

## Comandos

`npm run dev` ejecuta en local. `npm run check` corre lint, tipos y tests unitarios. `npm run db:start` levanta Supabase local; `npm run db:reset` reaplica migraciones y seed; `npm run db:test` ejecuta los tests SQL con pgTAP. `npm run db:seed:generar` regenera `supabase/seed.sql` desde la matriz de permisos; no se edita a mano. `npm run test:integration` exige `DATABASE_URL_TEST`, `DATABASE_URL_TEST_RRHH`, `SUPABASE_TEST_URL`, `SUPABASE_TEST_KEY` y `SUPABASE_TEST_ADMIN_KEY` para una instancia local de pruebas; la segunda conexión usa `rrhh_app` y requiere habilitarlo temporalmente. No imprimir las credenciales. `supabase test db` ejecuta los tests SQL locales.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
