# Documentación de diseño

Sistema de RRHH: personal, categorías y sueldos, faltas, sanciones, vacaciones, planilla de sueldos e indicadores.

Stack: Next.js con TypeScript, Supabase (PostgreSQL, Auth y Storage). Estilo: monolito modular con DDD, construido con TDD.

## Documentos

| Archivo | Contenido |
|---|---|
| [`../GLOSSARY.md`](../GLOSSARY.md) | Lenguaje ubicuo. Es el vocabulario obligatorio en código, documentos y conversación. Léalo primero. |
| [`01-arquitectura.md`](01-arquitectura.md) | Stack, capas, estructura de carpetas, flujos, transacciones, autenticación, autorización, pruebas y despliegue. |
| [`02-diseno-entidades.md`](02-diseno-entidades.md) | Modelo de dominio por contexto: agregados, entidades, value objects, reglas de negocio, estados y puertos. |
| [`03-der.md`](03-der.md) | Modelo de datos en PostgreSQL: tablas, columnas, claves, restricciones, índices, triggers, RLS y vistas de indicadores. |
| [`04-uml.md`](04-uml.md) | Casos de uso por perfil, matriz de permisos, secuencias de los flujos críticos y diagramas de estado y de actividades. |
| [`adr/`](adr/) | Decisiones difíciles de revertir y el motivo de cada una. |
| [`diagramas/casos-de-uso.puml`](diagramas/casos-de-uso.puml) | Diagrama de casos de uso en PlantUML. |
| [`systemdesign.md`](systemdesign.md) | Referencia de diseño UX/UI: dirección visual, paleta, tipografía, iconografía y componentes. Es un prompt de diseño, no una especificación cerrada. Ver «Diseño visual». |

## Orden de lectura

1. `GLOSSARY.md`, para acordar el vocabulario.
2. `01-arquitectura.md`, para la forma general.
3. `02-diseno-entidades.md`, para las reglas de negocio.
4. `03-der.md` y `04-uml.md`, como referencia de datos y de flujos.
5. `adr/`, cuando surja la pregunta "¿por qué lo hicieron así?".

## Cómo ver los diagramas

- Los diagramas de los archivos `.md` están en Mermaid. GitHub los renderiza solo. En VS Code se ven con la extensión "Markdown Preview Mermaid Support".
- El diagrama de casos de uso está en PlantUML. Se ve con la extensión "PlantUML" de VS Code o en [plantuml.com](https://www.plantuml.com/plantuml).

## Convenciones

- **Idioma:** los términos de negocio van en español, sin tildes en los identificadores (`Categoria`, `UnidadNegocio`, `Planilla`). Los nombres de las capas técnicas van en inglés (`domain`, `application`, `infrastructure`).
- **Reglas de negocio:** se numeran `RN-<contexto>-<número>` (por ejemplo `RN-CAT-03`). Cada regla tiene al menos un test con el mismo código.
- **Casos de uso:** se numeran `UC-<número>` y se listan en `04-uml.md`.
- **Decisiones:** se numeran en `adr/` y empiezan con estado `proposed` hasta que se confirmen.

## Diseño visual

`systemdesign.md` fija la dirección visual: estética de tablero de analítica, paleta de neutros y pasteles, tipografía Inter o Manrope, e iconografía SVG con Lucide. Tres cosas se leen con cuidado:

- **El framework es Next.js con React** (decisión del proyecto, ADR 0001). El propio documento pide respetar la arquitectura existente, así que sus referencias a Angular no aplican. Tailwind, variables CSS y Lucide sí.
- **Los módulos de reclutamiento, desempeño, capacitaciones y organigrama** no forman parte de la primera versión. Ver «Fuera de alcance» en `01-arquitectura.md`.
- **La navegación del sistema es la de** `04-uml.md`, sección 9.

## Estado

Documentos de diseño previos a la implementación. Todavía no hay código. Las decisiones que dependen de una confirmación del negocio están marcadas como `proposed` en los ADR y como "a validar" en el texto.
