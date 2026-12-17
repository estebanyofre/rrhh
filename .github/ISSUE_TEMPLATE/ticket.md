---
name: Ticket TK
about: Plantilla obligatoria para crear tickets del proyecto RRHH (ver AGENTS.md, «Cómo crear un ticket»).
title: ""
labels: []
assignees: []
---

<!--
Plantilla obligatoria (AGENTS.md, «Flujo de trabajo con tickets de GitHub»).
Completar todas las secciones antes de implementar. Lo que no aplique se declara
con el porqué; omitir una sección equivale a no cumplirla.
-->

## Problema

<Qué pasa hoy, con evidencia: error, captura o pasos para reproducirlo.
Impacto: quién lo sufre (perfil y alcance) y cada cuánto. Sin proponer la solución.>

## Contexto y antecedentes

- Documentos leídos: <rutas, según la tabla «Qué leer antes de cada tarea» de AGENTS.md>
- Brain (`mem_search` de RN-*/UC-*/ADR/TK relacionados): <hallazgos y entradas>
- Tickets y ADR relacionados: <TK-…, ADR …>

## Solución propuesta

<Comportamiento esperado al terminar el ticket.
Dentro del alcance: …
Fuera del alcance: …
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
- [ ] <Migraciones si corresponden; regenerar el seed con `db:seed:generar` si tocan permisos>
- [ ] Documentación actualizada en el mismo cambio: <GLOSSARY.md, docs/01 a 05, ADR, manual>
- [ ] Brain: decisión/aprendizaje guardados con `mem_save` y sesión vinculada.

Depende de: <TK-…> · Tamaño: chico / medio / grande

## Criterios de aceptación

- [ ] <Cada criterio verificable y cerrado, incluido el caso sin permiso o fuera de alcance>

## Pruebas que se deben hacer y aprobar

- Unitarias: <archivo y código RN-*/UC-*> — `npm run test -- <ruta>`, vistas fallar antes de implementar.
- De componentes: <archivo> o «no aplica porque…».
- Integración / SQL: `npm run test:integration` / `npm run db:test`, o «no aplica porque…».
- Manuales / E2E: <recorrido paso a paso, pantalla y perfil/alcance con el que se prueba, resultado esperado>.
- Verificación completa: `npm run check` y `npm run build` en verde.

Aprobada = criterios tildados y evidencia (salida de comandos o CI) en un comentario del ticket. Sin esa evidencia, el ticket no se da por terminado.

## Riesgos y rollback

<Datos que se tocan, compatibilidad de migraciones, protecciones de planillas
pagadas y precios cerrados, orden en producción (migraciones antes que deploy).
Cómo se revierte si algo sale mal.>

## Cierre previsto

- [ ] Commit en la rama del ticket y push verificado a esa misma rama.
- [ ] Comentario de cierre: verificación corrida, commit o rama, sesión del brain y pendientes.
