---
status: proposed
---

# Patrón único de listados con formularios en pantalla aparte

Todas las pantallas que muestran una colección comparten el mismo esqueleto: encabezado con el título, el conteo y la acción de alta; barra de filtros con una búsqueda de texto libre y los filtros del módulo; tabla en escritorio y tarjetas en móvil; acciones de editar y de baja en cada fila; y formularios de alta y edición en una ruta propia con **Guardar** y **Cancelar**.

La alternativa era dejar cada módulo con su propio estilo, como estaban unidades y usuarios, que mezclaban listado, edición y alta en la misma pantalla mediante parámetros de la URL. Eso obliga a recordar dónde se hace cada cosa y hace que el listado cambie de forma cuando se abre un formulario. La pantalla aparte también permite enlazar el alta y la edición, mantener el estado del listado y usar el botón Atrás del navegador con un significado claro.

Las acciones destructivas no se ejecutan desde el listado: abren un diálogo que explica la consecuencia y pide confirmación. Cuando el caso de uso lo exige, el diálogo también pide el motivo (por ejemplo, la anulación de una sanción). Validar el permiso en el caso de uso sigue siendo obligatorio; ocultar un botón no autoriza nada.

El patrón se adapta al dominio y no lo reemplaza. Los registros históricos o inmutables no se borran: las unidades, los usuarios y las categorías se desactivan; los empleados se dan de baja con fecha y motivo; las sanciones se anulan con un motivo y las faltas solo se borran mientras su período no esté pagado. Por eso la columna de acciones muestra la operación que el dominio permite, no siempre un "borrar" literal. Cuando el registro es de solo lectura, la acción principal es "Ver detalle".

Consecuencias:

- Los componentes `EncabezadoListado`, `BarraFiltros` y `AccionesFila` se reutilizan en todos los listados; `BotonConfirmacion` concentra la confirmación y el manejo del error.
- Los filtros viajan en la URL. La búsqueda es siempre de texto libre y cubre los campos representativos de cada listado.
- Cada alta o edición nueva debe crear su ruta y no un formulario embebido en el listado.
- Todo cambio futuro en este patrón se refleja en `docs/05-diseno-de-interfaz.md`, sección 5.3.
