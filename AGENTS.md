# RRHH

Sistema interno de RRHH: legajos, categorías y sueldos, faltas, sanciones, vacaciones, planilla de sueldos e indicadores. Monolito modular con DDD y TDD, en Next.js con TypeScript y Supabase (PostgreSQL, Auth, Storage). El diseño completo está en `docs/`.

## Estado

Ya hay código en `src/` (Next.js con TypeScript y Supabase). El plan de implementación está en `docs/06-plan-de-implementacion.md`: según ese plan, `T0.1` a `T7.2` están completados y `T7.3` queda pendiente. Al retomar, ejecutar los tickets en el orden de dependencias y detenerse al final de cada hito para mostrar la demo.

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
- **Mantenerlo actualizado con las últimas decisiones:** apenas se tome, cambie o revierta una decisión — en el chat, en el ticket, en un ADR o en el código — guardarla en el brain en esa misma sesión, no dejarla solo en el chat o para «después». Si reemplaza a una anterior, guardar con el mismo `topic` estable para revisarla en vez de duplicarla, y relacionarla con la entrada vieja (`mem_relate`: `supersedes` o `contradicts`) cuando corresponda; si la decisión quedó reflejada en una página compilada de la wiki, actualizar esa página en el mismo cambio o dejarlo explícito como pendiente en el resumen de sesión y en el ticket.
- **Al cerrar:** `mem_session_summary` con objetivo, hecho, descubierto, decidido y pendiente, y mencionar la sesión en el ticket. Antes de cerrar, verificar con `mem_search` que sobre cada tema decidido la última entrada sea la vigente: si una decisión nueva convive con una vieja sin relación, corregirla (mismo `topic` o `mem_relate`) en esa misma sesión.
- **Compilar la wiki:** cuando haya entradas sin compilar que merezcan página, o una página compilada haya quedado desactualizada frente a una decisión nueva, `brain_compile_pack` y `brain_propose` citando las entradas; leer las advertencias (`brain_check`) antes de proponer.
- **Si el MCP no responde:** seguir con la documentación del repo y anotarlo en el ticket; no bloquear la tarea.

## Flujo de trabajo con tickets de GitHub

Todo cambio se registra y se sigue en un ticket de GitHub, en este orden:

1. **Ticket antes del cambio.** Antes de tocar el repositorio se crea un ticket que describe el problema y el cambio. Si el cambio corresponde a un ticket del plan (`T0.1`…), el título lleva ese código y el cuerpo, su plan completo.
2. **Plan completo en el ticket.** El ticket contiene el plan: los pasos en orden y cómo se verifica el resultado, como lista de tareas. Si falta o está incompleto, se genera y se publica en el ticket antes de implementar.
3. **Una rama por ticket.** La implementación va en una rama `{type}/TK-{numero}-{titulo}`, por ejemplo `docs/TK-2-flujo-de-trabajo`: `{numero}` es el número del ticket, `{type}` es `feat`, `fix`, `docs`, `refactor`, `test` o `chore`, y `{titulo}` va en minúsculas, sin tildes y con guiones. `main` queda solo para integrar.
4. **Avance continuo en el ticket.** A medida que se completa cada tarea del plan: marcarla en el ticket y agregar un comentario breve con qué se hizo, qué se verificó y qué sigue. Si algo cambia el plan (alcance, orden, bloqueos o decisiones), actualizar también la lista de tareas del cuerpo del ticket en ese momento, no al final. Al pausar, comentar qué falta, qué bloquea y cuál es el próximo paso; al retomar, leer el ticket (plan y comentarios) y continuar en la misma rama.
5. **Push a la rama al finalizar.** Al terminar el ticket: commitear el cambio del ticket en su rama `{type}/TK-{numero}-{titulo}` y subir todo a esa misma rama (`git push`), verificando que quedó publicado. Dejar en el ticket un comentario de cierre con la verificación corrida, el commit o la rama subida y qué queda pendiente. Commitear solo los archivos del ticket: revisar `git status` antes para no arrastrar trabajo ajeno sin commitear.
6. **PR opcional.** Si se abre una pull request, se vincula al ticket.

### Cómo crear un ticket (plantilla obligatoria)

Ningún cambio se implementa sin un ticket creado con la plantilla de abajo, completa. Si falta una sección o está incompleta, se genera y se publica en el ticket **antes** de tocar el repositorio. La misma plantilla existe como issue template de GitHub (`.github/ISSUE_TEMPLATE/ticket.md`) para precargarla al crear el ticket; si difieren, manda esta sección.

Reglas de contenido:

- **Problema y solución van separados.** El problema describe lo que pasa hoy, con evidencia (error, captura, pasos para reproducirlo) y su impacto por perfil/alcance; la solución describe el comportamiento esperado. Una solución disfrazada de problema no vale.
- **Lo que no se decide en los documentos se pregunta.** Si la solución exige una decisión de negocio no cubierta, el ticket la deja explícita como pregunta al usuario; su respuesta se registra en el mismo cambio (glosario, `02-diseno-entidades.md` o ADR, regla 4).
- **El plan es una lista de tareas ordenadas y verificables**, test-first (regla 1): cada paso se puede tildar al terminar y dice cómo se verifica. Si el alcance, el orden o las decisiones cambian durante la implementación, la lista del cuerpo se actualiza en ese momento (punto 4 del flujo).
- **Toda prueba que no aplica se declara.** Si un nivel de prueba no corresponde, se escribe «no aplica» con el porqué; omitirlo equivale a no probarlo. Una prueba cuenta como aprobada solo con su evidencia (salida del comando o CI en verde) comentada en el ticket y los criterios de aceptación tildados uno por uno.

```markdown
## Problema
<Qué pasa hoy, con evidencia: error, captura o pasos para reproducirlo.
Impacto: quién lo sufre (perfil y alcance) y cada cuánto. Sin proponer la solución.>

## Contexto y antecedentes
- Documentos leídos: <rutas, según la tabla «Qué leer antes de cada tarea»>
- Brain (mem_search de RN-*/UC-*/ADR/TK relacionados): <hallazgos y entradas>
- Tickets y ADR relacionados: <TK-…, ADR …>

## Solución propuesta
<Comportamiento esperado al terminar el ticket.
Dentro del alcance: … Fuera del alcance: …
Alternativas descartadas y por qué: …
Decisiones de negocio pendientes de respuesta del usuario: … o «ninguna»>

## Reglas y casos de uso afectados
- RN-*: <nuevas o modificadas, con su código> o «ninguna»
- UC-*: <nuevos o modificados, con su código> o «ninguno»
- Permisos y alcance que se verifican: …
- Base de datos: <migración, RLS o vista afectadas> o «sin cambio de esquema»
- Interfaz: <pantallas y entradas de menú afectadas> o «sin cambio»

## Plan de implementación
- [ ] Tareas en orden, cada una verificable. La primera es escribir el test
      (con el código RN-*/UC-* en el nombre), verlo fallar y recién ahí implementar.
- [ ] <Paso a paso por capa: dominio, aplicación, infraestructura/esquema, interfaz>
- [ ] <Migraciones si corresponden; regenerar el seed con db:seed:generar si tocan permisos>
- [ ] Documentación actualizada en el mismo cambio: <GLOSSARY.md, docs/01 a 05, ADR, manual>
- [ ] Brain: decisión/aprendizaje guardados con mem_save y sesión vinculada.
Depende de: <TK-…> · Tamaño: chico / medio / grande

## Criterios de aceptación
- [ ] <Cada criterio verificable y cerrado, incluido el caso sin permiso o fuera de alcance>

## Pruebas que se deben hacer y aprobar
- Unitarias: <archivo y código RN-*/UC-*> — `npm run test -- <ruta>`, vistas fallar antes de implementar.
- De componentes: <archivo> o «no aplica porque…».
- Integración / SQL: `npm run test:integration` / `npm run db:test`, o «no aplica porque…».
- Manuales / E2E: <recorrido paso a paso, pantalla y perfil/alcance con el que se prueba, resultado esperado>.
- Verificación completa: `npm run check` y `npm run build` en verde.
Aprobada = criterios tildados y evidencia (salida de comandos o CI) en un comentario del ticket.
Sin esa evidencia, el ticket no se da por terminado.

## Riesgos y rollback
<Datos que se tocan, compatibilidad de migraciones, protecciones de planillas
pagadas y precios cerrados, orden en producción (migraciones antes que deploy).
Cómo se revierte si algo sale mal.>

## Cierre previsto
- [ ] Commit en la rama del ticket y push verificado a esa misma rama.
- [ ] Comentario de cierre: verificación corrida, commit o rama, sesión del brain y pendientes.
```

El **título** del ticket es corto y descriptivo (sin el número de secuencia de GitHub, que comparten issues y PRs: verificar el número real devuelto al crearlo antes de nombrar la rama). Si el cambio corresponde a un ticket del plan (`T0.1`…), el título lleva ese código y el cuerpo suma su plan completo, como hasta ahora.

## Decisiones que van contra la costumbre

- Claves primarias `bigint identity`; `uuid` solo en `usuarios.id` (ADR 0006).
- Dinero en centavos y tasas en milésimas de punto, siempre enteros (`01-arquitectura.md`, sección 15).
- Fechas calendario: texto ISO `YYYY-MM-DD` (`Fecha`) en el backend y `date` en la base; en la interfaz se muestran y se ingresan siempre como `DD/MM/YYYY`, sin hora ni zona (`01-arquitectura.md`, sección 15; ADR 0008).
- La aplicación se conecta con el rol `rrhh_app`; las migraciones, como dueño (`03-der.md`, sección 10).
- Un precio cerrado nunca se modifica y una planilla pagada es inmutable (ADR 0003 y ADR 0004).

## Skills

`tdd`, `domain-modeling`, `codebase-design`, `supabase-postgres-best-practices`, `supabase`, `supabase-server`, `vercel-react-best-practices`, `modern-web-guidance`, `webapp-testing`, `deploy-to-vercel`, `vercel-cli-with-tokens`, `env-vars`, `rsc-brain`.

## Comandos

Requiere Node 24 o superior. `npm run dev` ejecuta en local; `npm run build`, el build de producción. `npm run check` corre lint, tipos y tests unitarios (para un test puntual: `npm run test -- <ruta>`). `npm run db:start` levanta Supabase local; `npm run db:reset` reaplica migraciones y seed; `npm run db:test` (`supabase test db`) ejecuta los tests SQL con pgTAP; `npm run db:local:habilitar-login` habilita el login de `rrhh_app` en local si quedó `NOLOGIN` tras un reset. `npm run db:seed:generar` regenera `supabase/seed.sql` desde la matriz de permisos; no se edita a mano. `npm run test:integration` exige `DATABASE_URL_TEST`, `DATABASE_URL_TEST_RRHH`, `SUPABASE_TEST_URL`, `SUPABASE_TEST_KEY` y `SUPABASE_TEST_ADMIN_KEY` para una instancia local de pruebas; la segunda conexión usa `rrhh_app` y requiere habilitarlo temporalmente. No imprimir las credenciales.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
