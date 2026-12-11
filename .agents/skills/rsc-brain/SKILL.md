---
name: rsc-brain
description: "Use whenever working in this RRHH project and the shared memory (brain) may matter: starting or resuming a task, asking what the project already decided, recording a decision/learning/failed attempt, compiling journal entries into wiki pages, or closing a work session. Trigger on mentions of rsc-brain, el brain, memoria compartida, 'qué sabe el brain sobre X', guardar en el brain, mem_context, mem_search, mem_save, brain_resolve, brain_propose, wiki del brain, or any request to remember something for future sessions/agents — even if the user does not name the MCP. Also use when a previous session's context is missing. Do not use for generic web/memory products or for other MCP servers (agentmemory, mempalace, etc.)."
metadata:
  project: rrhh
  brain: rrhh
---

# rsc-brain — memoria compartida del proyecto RRHH

rsc-brain es la memoria que persiste entre sesiones y agentes: las personas y los agentes guardan lo que aprenden, y todo agente la lee antes de trabajar. Este proyecto la usa para no re-explicar el negocio en cada sesión.

## Datos de este proyecto

- Servidor MCP: `rsc-brain`, configurado solo en este repo (`opencode.json`) apuntando a `http://127.0.0.1:8090/mcp` (Streamable HTTP, OAuth).
- Brain: slug `rrhh` (nombre «RRHH»). Si el repo todavía no está vinculado al brain en la web, `brain_resolve` no lo encuentra: en ese caso nombrar `rrhh` explícitamente en cada llamada.
- Herramientas: en OpenCode se llaman vía Code Mode como `tools["rsc-brain"].<tool>` (p. ej. `tools["rsc-brain"].mem_context(...)`); en otros clientes MCP llegan con su nombre directo (`mem_context`, `brain_resolve`, …). Una clave solo ve las herramientas que su permiso habilita.
- La documentación del repo (`docs/`, `GLOSSARY.md`) sigue siendo la fuente de verdad del diseño. El brain complementa: contexto, decisiones, intentos y aprendizajes. Si hay contradicción, prevalece el repo y se corrige el brain en el mismo cambio.

## Protocolo

### 1. Al empezar (resolver, contexto, sesión)

1. `brain_resolve` con las remotes del repo (`git remote get-url origin`). Si no hay brain vinculado, usar `brain: "rrhh"`.
2. `mem_context` con `brain` y una `task` que describa lo que se va a hacer: trae el propósito del brain, correcciones, páginas fijadas, el mapa de la wiki y el trabajo reciente. Leerlo antes de planificar.
3. `mem_session_start` con `purpose` (y `ref` con el ticket, p. ej. `TK-28`). Guardar el `session` devuelto y pasarlo a todas las llamadas siguientes de la sesión.

### 2. Antes de decidir (buscar)

`mem_search` con la pregunta de negocio o el código (`RN-*`, `UC-*`, un ADR, un ticket, una entidad). El brain suele saber cosas que no están en la conversación: decisiones pasadas, intentos que ya fallaron y preferencias de la persona. Para leer una página concreta: `brain_page` por dirección; para ver el mapa completo: `brain_map`; para los enlaces de una página: `brain_neighbors`.

### 3. Mientras se trabaja (guardar en el journal)

`mem_save` apenas ocurre algo que valga recordar — no al final, porque al cerrar la sesión ese detalle ya es borroso:

- Una **decisión** con su porqué (`type: "decision"`).
- Un **aprendizaje** o hallazgo (`"learning"` / `"fact"`), incluido lo que la persona corrige en el acto (nunca `"correction"`: ese tipo es solo de las personas).
- Un **intento fallido** y qué se probó (`"attempt"`), para que nadie lo repita.
- Una **preferencia** expresada (`"preference"`).

Una entrada útil es específica: qué se decidió o aprendió, por qué, y con qué evidencia. Usar un `topic` estable para lo que evoluciona (p. ej. `liquidacion/planilla`, `vacaciones/saldo`): guardar el mismo tema revisa la entrada en vez de duplicarla. Ante la duda, `mem_suggest_topic` propone una clave y muestra las existentes — reutilizar si encaja. Incluir `refs` (archivos, tickets, URLs) y `tags` cuando ayuden a encontrarla.

**Nunca guardar secretos**: nada de claves, contraseñas ni tokens. Lo privado se envuelve en `<private>…</private>`.

### 4. Al cerrar (resumen)

`mem_session_summary` con el `session` abierto: contar objetivo, qué se hizo, qué se descubrió, qué se decidió y qué queda pendiente. Escribir el resumen pensando en el próximo agente, no en este chat. Mencionar la sesión en el ticket de GitHub.

### 5. Compilar la wiki (cuando toca)

El journal es materia prima; la wiki es lo que el equipo conoce. Cuando haya entradas sin compilar que merezcan página:

1. `brain_compile_pack` (`maxChars` según lo que se quiera traer): trae entradas pendientes, correcciones, el mapa y la guía con un ejemplo de cada operación.
2. `brain_check` con las operaciones planeadas: avisa antes de enviar (títulos duplicados, enlaces rotos, contradicciones abiertas) y trae las páginas vecinas para leerlas.
3. `brain_propose` con operaciones `create`/`edit` que **citen** las entradas de origen (cada operación lleva sus `sources` con `entryId`). Por defecto se aplica al instante y un curator la revisa después («Review later»); las partes sobre páginas protegidas, contra una corrección o en un brain «Ask first» quedan en espera, y las escritas sobre una revisión vieja vuelven para rehacerlas. Leer siempre la respuesta parte por parte (`applied` / `held` / `returned`).
4. Si `mem_context` trae un pedido de limpieza diaria, corregir lo que lista su reporte y enviarlo con `"maintenance": true`.

## Errores y límites

- Todo error del brain dice qué pasó y cómo proceder (`howToProceed`): seguir esa indicación antes de inventar otra cosa.
- Un brain que la clave no puede usar responde como si no existiera.
- Si el MCP no está conectado o el servidor no responde: seguir con la documentación del repo, anotarlo en el ticket, no bloquear la tarea. Al volver, guardar lo aprendido igual.
- Claves y permisos: una clave solo ve las herramientas permitidas (`brain_write`, `brain_review` y `brain_decide` solo si un curator habilitó esa clave para escribir la wiki). No pedir ni guardar tokens en archivos del proyecto.

## Ejemplo

> Usuario: «¿Qué sabe el brain sobre cómo se bloquea una línea de planilla?»
>
> 1. `brain_resolve(["https://github.com/estebanyofre/rrhh.git"])` → sin vincular; se usa `brain: "rrhh"`.
> 2. `mem_context({ brain: "rrhh", task: "líneas bloqueadas de planilla" })` y `mem_session_start({ brain: "rrhh", purpose: "…" })`.
> 3. `mem_search({ q: "línea bloqueada planilla", brains: ["rrhh"] })` → encuentra la página `adr/0009-lineas-bloqueadas-con-datos-faltantes` y la regla `RN-LIQ-19`.
> 4. Responder citando la página y la regla; si en el trabajo surge una decisión nueva, `mem_save` con su `topic` y, al terminar, `mem_session_summary`.
