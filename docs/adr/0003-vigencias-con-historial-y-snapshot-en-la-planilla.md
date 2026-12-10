---
status: accepted
---

# Vigencias con historial y copia congelada en la planilla

Los importes de las categorías, las tasas de los conceptos y la categoría y la unidad de negocio de cada empleado se guardan como vigencias desde–hasta que nunca se pisan. Además, cada línea de planilla guarda una copia de todos los datos con que se calculó y apunta a la versión exacta del precio (`categoria_precio_id`). Guardamos las dos cosas, y no solo una, porque la foránea solo da la trazabilidad y la copia solo da el valor: si algún día se corrigiera un precio viejo, la foránea seguiría apuntando bien, pero a un importe distinto del que se pagó.

## Considered options

- **Solo el importe actual en la categoría.** Descartado: no hay forma de responder "cuánto se le pagó a este empleado en marzo y con qué precio".
- **Solo la foránea al precio.** Descartado por la razón de arriba.
- **Pisar el importe y guardarlo aparte cuando cambia.** Descartado: deja dos fuentes de la verdad y ninguna restricción de base que las ponga de acuerdo.

## Consequences

- Cuatro tablas tienen la misma forma: `vigente_desde`, `vigente_hasta`, un índice único parcial para la vigente y una restricción de exclusión contra solapamientos. Un trigger impide modificar una vigencia ya cerrada.
- El precio de una categoría cambia siempre el día 1 de un mes, para que la vigencia y el período de liquidación coincidan.
- Un cambio retroactivo sobre un período ya pagado no se aplica a esa planilla: se avisa y se resuelve con un ajuste en la siguiente.
