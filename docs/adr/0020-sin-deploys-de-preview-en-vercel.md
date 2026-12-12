# ADR 0020: Sin deploys de preview automáticos en Vercel

- Estado: aceptado (TK-63, issue #63)
- Fecha: 2026-12-12

## Contexto

El 12/12/2026 Vercel pausó la cuenta (plan Hobby) por `FAIR_USE_LIMITS_EXCEEDED`, con `vercelCiCpuTime` como recurso excedido: el tiempo de CPU de compilación. En los 30 días previos hubo 76 deploys: 41 de preview y 35 de producción. Con el flujo de una rama por ticket, cada push a `{type}/TK-*` disparaba un build completo de Next.js, y el plan gratuito no alcanza para ese ritmo.

## Decisión

- `vercel.json` define `git.deploymentEnabled` con `"**": false` y `"main": true`: Vercel compila solo `main` (producción) y no genera previews por rama. Se usa `**` y no `*` porque los nombres de rama llevan barra (`feat/TK-56-...`).
- La validación de cada rama sigue en GitHub Actions (lint, tipos, tests, migraciones y build), que no consume el cupo de Vercel.
- Si hace falta una preview puntual, se genera a mano con `vercel deploy` desde la rama.

## Alternativas descartadas

- **Pasar a Vercel Pro**: levanta el límite, pero agrega un costo mensual para un sistema interno de uso reducido.
- **Esperar a que termine la pausa sin cambiar nada**: se reactiva el 11/01/2027, pero el mismo flujo volvería a superar el cupo.
- **Ignored Build Step para cambios solo de documentación**: reduce los builds de `main`, pero no se necesita por ahora. Queda como opción si el cupo vuelve a ser un problema.

## Consecuencias

- Ya no hay dirección de prueba por rama ni comentario de Vercel en los PR. El entorno Staging de `docs/01-arquitectura.md` pasa a ser un deploy manual.
- Los builds de Vercel se reducen a uno por merge a `main`.
- Un error de build propio de Vercel (variables de entorno, configuración del hosting) ya no se detecta antes del merge; se detecta en `main`. El job `build` de GitHub Actions cubre los errores de compilación.
