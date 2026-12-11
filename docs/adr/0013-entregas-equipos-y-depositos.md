# ADR 0013: Entregas, equipos y depósitos separados del legajo

- Estado: aceptado (TK-19, issue #19)
- Fecha: 2026-12-11

## Contexto

El legajo necesita registrar qué recibió cada empleado (ropa, calzado, accesorios, equipos), qué conserva, qué debe devolver y cuándo renovar, controlando existencias por depósito y variante en el mismo circuito.

## Decisión

- Contexto nuevo **Entregas y equipos**, independiente de los datos personales y vinculado por `empleado_id`. Dominio puro, sin Next.js/Drizzle/Supabase; persistencia por funciones `private.*` transaccionales con RLS (ADR 0001, 0005).
- Existencias por depósito + artículo + variante, derivadas de un libro de movimientos y materializadas en `existencias` con bloqueo `FOR UPDATE`; el saldo no se edita a mano (RN-EQU-01, RN-EQU-11).
- Una entrega es múltiple y atómica, con clave de idempotencia por empleado (RN-EQU-02). Los equipos unitarios se identifican por código interno único y estado, nunca asignados a dos empleados (RN-EQU-04).
- Identificación (cantidad vs. unidad), devolución y renovación son independientes por artículo; cada línea guarda la copia aplicada (RN-EQU-03).
- La baja muestra pendientes pero no bloquea; no hay entregas posteriores al egreso (RN-EQU-07).
- Renovación en meses calendario con fin de mes; el reemplazo anticipado mantiene la fecha salvo reinicio explícito (RN-EQU-08, RN-EQU-09).
- Permisos nuevos `equipos:administrar/operar/leer`: operan Admin y RRHH; jefe y empleado solo leen con su alcance. Finanzas no accede por `personal:leer`.

## Alternativas descartadas

- **Saldo único por artículo**: mezcla talles y depósitos; la demo del issue lo descarta.
- **Dos confirmaciones para traslados (despacho/recepción)**: se elige confirmación única con salida y entrada vinculadas (RN-EQU-12); si la operación real lo requiere, se revisa con un ADR nuevo.
- **Bloquear la baja con pendientes**: el issue acordó mostrarlos sin bloquear ni inventar devoluciones.
- **Constancia SRT 299/2011 como formulario nuevo**: se reutiliza el documento privado del legajo; el circuito formal con Higiene y Seguridad queda pendiente antes de producción.
