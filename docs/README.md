# Documentación de diseño

Sistema de RRHH: personal, categorías y sueldos, faltas, sanciones, vacaciones, planilla de sueldos e indicadores.

Stack: Next.js con TypeScript, Supabase (PostgreSQL, Auth y Storage). Estilo: monolito modular con DDD, construido con TDD.

## Documentos

| Archivo | Contenido |
|---|---|
| [`manual/README.md`](manual/README.md) | Manual de usuario: acceso, navegación, pantallas y flujos de trabajo. |
| [`../AGENTS.md`](../AGENTS.md) | Guía para agentes: qué leer antes de cada tarea y las reglas que cruzan todo el proyecto. Los agentes de código lo cargan solo al abrir el proyecto. |
| [`../GLOSSARY.md`](../GLOSSARY.md) | Lenguaje ubicuo. Es el vocabulario obligatorio en código, documentos y conversación. Léalo primero. |
| [`01-arquitectura.md`](01-arquitectura.md) | Stack, capas, estructura de carpetas, flujos, transacciones, autenticación, autorización, pruebas y despliegue. |
| [`02-diseno-entidades.md`](02-diseno-entidades.md) | Modelo de dominio por contexto: agregados, entidades, value objects, reglas de negocio, estados y puertos. |
| [`03-der.md`](03-der.md) | Modelo de datos en PostgreSQL: tablas, columnas, claves, restricciones, índices, triggers, RLS y vistas de indicadores. |
| [`04-uml.md`](04-uml.md) | Casos de uso por perfil, matriz de permisos, secuencias de los flujos críticos y diagramas de estado y de actividades. |
| [`05-diseno-de-interfaz.md`](05-diseno-de-interfaz.md) | Diseño de UX/UI: tokens, componentes, navegación, pantallas, estados, responsive y accesibilidad. Aplica la dirección visual de `systemdesign.md`. |
| [`06-plan-de-implementacion.md`](06-plan-de-implementacion.md) | Plan de implementación: ocho hitos y sus tickets, con dependencias, reglas que cubren y criterios de aceptación. |
| [`07-plan-de-mejoras-operativas.md`](07-plan-de-mejoras-operativas.md) | Plan propuesto para horarios, disciplina, vacaciones, categorías, horas, conceptos y presentismo. |
| [`adr/`](adr/) | Decisiones difíciles de revertir y el motivo de cada una. |
| [`diagramas/casos-de-uso.puml`](diagramas/casos-de-uso.puml) | Diagrama de casos de uso en PlantUML. |
| [`systemdesign.md`](systemdesign.md) | Referencia de diseño UX/UI: dirección visual, paleta, tipografía, iconografía y componentes. Es un prompt de diseño, no una especificación cerrada. Ver «Diseño visual». |

## Orden de lectura

1. `GLOSSARY.md`, para acordar el vocabulario.
2. `01-arquitectura.md`, para la forma general.
3. `02-diseno-entidades.md`, para las reglas de negocio.
4. `03-der.md`, `04-uml.md` y `05-diseno-de-interfaz.md`, como referencia de datos, flujos y pantallas.
5. `06-plan-de-implementacion.md` para el plan original y `07-plan-de-mejoras-operativas.md` para los próximos cambios.
6. `adr/`, cuando surja la pregunta "¿por qué lo hicieron así?".

## Cómo ver los diagramas

- Los diagramas de los archivos `.md` están en Mermaid. GitHub los renderiza solo. En VS Code se ven con la extensión "Markdown Preview Mermaid Support".
- El diagrama de casos de uso está en PlantUML. Se ve con la extensión "PlantUML" de VS Code o en [plantuml.com](https://www.plantuml.com/plantuml).

## Convenciones

- **Idioma:** los términos de negocio van en español, sin tildes en los identificadores (`Categoria`, `UnidadNegocio`, `Planilla`). Los nombres de las capas técnicas van en inglés (`domain`, `application`, `infrastructure`).
- **Reglas de negocio:** se numeran `RN-<contexto>-<número>` (por ejemplo `RN-CAT-03`). Cada regla tiene al menos un test con el mismo código.
- **Casos de uso:** se numeran `UC-<número>` y se listan en `04-uml.md`.
- **Decisiones:** se numeran en `adr/` y empiezan con estado `proposed` hasta que se confirmen.

## Diseño visual

`systemdesign.md` es la dirección visual del sistema: estética de tablero de analítica, paleta de neutros y pasteles, tipografía Inter o Manrope, e iconografía SVG con Lucide. Se aplica a través de [`05-diseno-de-interfaz.md`](05-diseno-de-interfaz.md), que la adapta en tres puntos y deja asentado cada uno:

- **Framework.** El sistema usa Next.js con React (ADR 0001). El propio prompt pide respetar la arquitectura existente, así que sus referencias a Angular no aplican. Tailwind, variables CSS y Lucide sí.
- **Alcance.** Los módulos de reclutamiento, desempeño, capacitaciones, organigrama y control de asistencia no forman parte de la primera versión. Ver «Fuera de alcance» en `01-arquitectura.md`.
- **Accesibilidad.** El prompt exige WCAG 2.2 AA, pero seis de sus colores no lo cumplían. Se mantuvieron los tonos y se ajustaron los valores. El detalle está en la sección 4.1 del diseño de interfaz.

## Estado

La implementación está construida siguiendo estos documentos y el plan de `06-plan-de-implementacion.md`. Los ADR 0001 a 0006 están `accepted`; los posteriores se aceptan a medida que el usuario los aprueba. Lo que falta es la publicación (T1.4) y la preparación para el uso real con datos reales (T7.3).
