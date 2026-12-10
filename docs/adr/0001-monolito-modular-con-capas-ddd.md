---
status: accepted
---

# Monolito modular con capas de DDD

El sistema es una sola aplicación Next.js dividida en contextos (identidad, organización, personal, disciplina, vacaciones, liquidación e indicadores), cada uno con capas `domain`, `application` e `infrastructure`. No son microservicios ni una app de Next.js con la lógica repartida entre páginas y acciones de servidor: la planilla exige consistencia transaccional fuerte entre varios contextos, el equipo es chico y una sola unidad de despliegue evita red, colas de mensajes y despliegues coordinados.

## Considered options

- **Microservicios.** Descartados. Cada planilla lee personal, disciplina y vacaciones y escribe liquidación; separarlos obligaría a distribuir una transacción que hoy es una sola.
- **Lógica en páginas y acciones de servidor.** Descartado. Las reglas de negocio dejarían de poder probarse sin navegador y se repetirían entre pantallas.

## Consequences

- Los límites entre capas se hacen cumplir con ESLint (`no-restricted-imports`) y con un test de arquitectura, no con revisión manual.
- Un contexto solo habla con otro a través de la interfaz de su módulo.
- `src/domain` no tiene dependencias de framework y se prueba en milisegundos.
