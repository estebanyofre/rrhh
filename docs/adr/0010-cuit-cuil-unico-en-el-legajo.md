---
status: accepted
---

# Un solo CUIT/CUIL en el legajo

Para una persona empleada, el CUIT y el CUIL son el mismo número de once dígitos. Tenerlos en dos campos obligaba a cargarlo dos veces y permitía que el legajo de una misma persona llevara dos números distintos.

El legajo guarda un único campo opcional, `cuit_cuil`, único si se completa, tanto en `empleados` como congelado en cada línea de planilla. El alta y la edición piden un solo campo, «CUIT/CUIL (11 dígitos)». El CUIT de la empresa (`empresas.cuit`) no cambia: la empresa no es una persona empleada.

Consecuencias:

- RN-EMP-10 valida un solo documento: el CUIT/CUIL tiene 11 dígitos si se completa.
- RN-LIQ-19 deja de distinguir la parte en relación de dependencia de la monotributista para este dato. Sin CUIT/CUIL la línea queda bloqueada con `SIN_CUIT_CUIL`, porque toda forma de pago incluye al menos una de las dos partes y el número sirve para ambas.
- El duplicado se informa como `EMP-CUIT-CUIL-DUPLICADO`.
- En los datos anteriores a esta decisión, si un legajo o una línea traía ambos valores distintos, se conserva el que estaba en el campo CUIL.
