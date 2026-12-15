---
status: proposed
---

# Fecha: `DD/MM/YYYY` en la interfaz, ISO en el backend

Toda fecha calendario se muestra y se ingresa siempre como `DD/MM/YYYY` en la interfaz (por ejemplo, `03/03/2027`), sin hora ni zona horaria. Ese es solo el formato de presentación en español de Argentina (`docs/05-diseno-de-interfaz.md`, sección 4.7). En el backend —dominio, aplicación, persistencia y base— la fecha es texto ISO `YYYY-MM-DD` (`Fecha` en `docs/02-diseno-entidades.md` y fila «Fecha calendario» de la sección 15 de `docs/01-arquitectura.md`), guardada en columnas `date` (`docs/03-der.md`, sección 1). La conversión entre ambos formatos ocurre únicamente en la capa de presentación: al renderizar una fecha y al convertir el ingreso del usuario en una `Fecha`.

## Considered options

- **`DD/MM/YYYY` en todas las capas.** Descartado: en el backend obligaría a parsear antes de comparar o calcular, se pierde el orden lexicográfico de las cadenas (`YYYY-MM-DD` ordena cronológicamente) y se pelea con el tipo `date` de PostgreSQL y con lo que Drizzle espera.
- **ISO `YYYY-MM-DD` también en la interfaz.** Descartado: no es el formato en que una persona en español de Argentina lee ni ingresa una fecha.
- **Un formato por capa (elegido).** Presentación localizada para la persona, formato canónico ISO para el sistema.

## Consequences

- `Fecha` se compara siempre en ISO: las comparaciones y la aritmética de `domain/shared/Fecha.ts` asumen `YYYY-MM-DD`, y Postgres acepta ese formato sin conversión.
- Ninguna pantalla puede mostrar una fecha ISO cruda ni pedir un ingreso en otro formato. El control de fecha muestra e ingresa `DD/MM/YYYY` y entrega el valor ISO al formulario. Los errores de ingreso inválido se anuncian en términos de `DD/MM/YYYY`.
- **Actualización (TK-104):** el ingreso usa controles propios, no los nativos del navegador, para no depender de su idioma:
  - `DatePicker`: campo visible enmascarado `DD/MM/AAAA` con calendario en español accesible, validación de fechas imposibles (como `29/02/2027`) y `min`/`max`; entrega ISO `YYYY-MM-DD` en un campo oculto del formulario. Reemplaza todos los `input type="date"` y los campos de texto libres de feriados y porcentajes de días especiales.
  - `MonthPicker`: muestra «Marzo 2027», permite elegir mes y año en un selector en español y entrega `YYYY-MM` en un campo oculto. Reemplaza todos los `input type="month"`.
  Las acciones de servidor aceptan ISO y `DD/MM/AAAA` por compatibilidad. Ningún campo editable de fecha o mes queda como texto libre ni depende del idioma del navegador; los errores de ingreso inválido se anuncian en términos de `DD/MM/AAAA`.
- El mes y el año sin día se muestran como «Marzo 2027»; no son una `Fecha` y no llevan conversión (`docs/05-diseno-de-interfaz.md`, sección 4.7).
- Las pruebas del dominio usan fechas ISO; la conversión en la capa de presentación se prueba aparte, con ida y vuelta `DD/MM/YYYY` ↔ ISO e incluidas las fechas imposibles (por ejemplo, `29/02/2027`).
