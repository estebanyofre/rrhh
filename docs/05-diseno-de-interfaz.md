# Diseño de interfaz

Diseño de UX/UI de la aplicación. La dirección visual es la de [`systemdesign.md`](systemdesign.md) (analítica, ligera, cercana), aplicada al alcance real de este sistema y a su pila técnica.

## 1. Decisiones principales

| Tema | Decisión |
|---|---|
| Dirección visual | **Analítica.** Tablero de inicio como pantalla emblema, tarjetas de indicadores en pasteles, pantallas administrativas neutras |
| Pila de interfaz | Next.js con React, Tailwind CSS, primitivas accesibles de shadcn/ui, iconos `lucide-react`, gráficos con Recharts |
| Identidad | La dan los tokens de diseño de este documento. shadcn/ui aporta comportamiento accesible, sin estilo propio |
| Paleta | La del prompt, con seis valores corregidos porque no cumplían el propio requisito de accesibilidad (sección 4.1) |
| Alcance | Los módulos que existen en este sistema. Reclutamiento, desempeño y capacitaciones quedan para una versión posterior |
| Navegación | La de `04-uml.md`. El menú se arma según los permisos del usuario |
| Estado | Propuesto, para revisar antes de implementar |

Las referencias a Angular del prompt no aplican: el framework es Next.js con React (ADR 0001). El propio prompt pide respetar la arquitectura existente.

## 2. Qué módulos del prompt existen acá

| El prompt propone | En este sistema | Tratamiento |
|---|---|---|
| Dashboard y Analytics | **Inicio** e **Indicadores** | Se diseñan completos. Es el corazón visual |
| Empleados | **Empleados** y **Legajo** | Completo, con historia y recibos |
| Departamentos, equipos, organigrama | **Unidades de negocio** | Solo la gestión. El organigrama queda para otra versión |
| Vacaciones, ausencias, calendario | **Vacaciones** y **Faltas** | Completo, con calendario |
| Asistencia (fichaje, presentes, horas extras) | No hay fichaje. El sistema registra faltas de días completos, horarios, horas adicionales y una propuesta estimada de horas | Sin asistencia real; el cálculo es una estimación |
| Reportes y People Analytics | **Indicadores**: sueldos, disciplina y vacaciones | Solo los indicadores que definen los datos |
| Reclutamiento, desempeño, capacitaciones | No existen | Fuera de alcance |

## 3. Principios de experiencia

1. **El estado se reconoce antes de leerse.** Cada estado del dominio tiene un color, un ícono y un texto. Nunca solo un color.
2. **El dinero siempre con contexto.** Todo importe dice de qué es y a qué parte pertenece (relación de dependencia o monotributo).
3. **La historia nunca se pierde.** Los precios, las categorías y las asignaciones se muestran como línea de tiempo, no como un valor suelto.
4. **Nada se rompe sin avisar.** Lo que bloquea se marca antes de que se intente la acción, y el aviso dice cómo resolverlo.
5. **Cada elemento hace algo.** Sin tarjetas ni botones decorativos.
6. **Lo irreversible pide confirmación.** Enviar, pagar y anular abren un diálogo que explica la consecuencia.
7. **Cada persona ve lo suyo.** La interfaz de un jefe y la de un empleado no son la de RRHH con cosas ocultas: son más cortas.
8. **Serio, no gris.** El peso visual está en los números y en los pasteles. El resto es neutro.

## 4. Sistema de diseño

### 4.1 Color

#### Base

| Token | Valor | Uso |
|---|---|---|
| `bg` | `#FAFAF8` | Fondo general |
| `surface` | `#FFFFFF` | Tarjetas y paneles |
| `surface-2` | `#F5F6F4` | Encabezados de tabla, áreas secundarias |
| `surface-3` | `#EEF0EE` | Contenedores dentro de tarjetas |
| `border` | `#E8EAE8` | Bordes decorativos y divisores |
| `border-control` | `#7F868C` | Bordes de controles de formulario |
| `text` | `#252A2E` | Texto principal |
| `text-2` | `#5C6369` | Texto secundario |
| `text-3` | `#62696F` | Texto de apoyo y leyendas |
| `text-disabled` | `#A0A6AA` | Solo texto deshabilitado e íconos decorativos |
| `dark` | `#20252B` | Botones principales, panel de acceso |

#### Pasteles

| Token | Valor | Significado |
|---|---|---|
| `lavender` | `#D8CCF5` | Analítica e indicadores |
| `soft-purple` | `#BCA9EB` | Series de gráficos |
| `mint` | `#C7EBDD` | Aprobado, justificado, pagado |
| `soft-green` | `#A8D9C4` | Crecimiento y progreso |
| `sky-blue` | `#C8E5F5` | Información |
| `soft-blue` | `#A9CCE8` | Métricas secundarias |
| `coral` | `#F4C4B7` | Alertas suaves |
| `soft-pink` | `#F2D3E0` | Personas |
| `butter` | `#F6E6AF` | Pendiente |
| `peach` | `#F5D7C1` | Indicador adicional |

#### Colores de contraste

El prompt pide cumplir WCAG 2.2 AA y, a la vez, fija valores que no lo cumplen. Se mantuvieron los tonos y se ajustaron los valores.

| Tono | Valor del prompt | Contraste sobre blanco | Valor adoptado | Contraste adoptado |
|---|---|---|---|---|
| Púrpura (acento) | `#8065C7` | 4,56:1, cumple | `#8065C7` | Se usa como acento, no como texto pequeño |
| Púrpura (texto) | — | — | `#51368F` | 9,23:1 sobre blanco; 6,10:1 sobre lavanda |
| Azul | `#527DB8` | 4,21:1, no cumple | `#3D68A0` | 5,70:1 |
| Verde | `#438F73` | 3,88:1, no cumple | `#2E7256` | 5,74:1 |
| Coral | `#D77F6D` | 2,94:1, no cumple | `#AD4E3A` | 5,35:1 |
| Naranja | `#C98A42` | 2,92:1, no cumple | `#8F5A17` | 5,76:1 |
| Rosa | `#C77D9B` | 3,07:1, no cumple | `#A04A6B` | 5,70:1 |

Los mismos ajustes valen para los textos neutros:

| Texto | Valor del prompt | Sobre el fondo | Valor adoptado | Sobre el fondo |
|---|---|---|---|---|
| Secundario | `#727A80` | 4,18:1, no cumple | `#5C6369` | 5,84:1 |
| De apoyo | `#A0A6AA` | 2,36:1, no cumple | `#62696F` | 5,33:1 |

Todos los valores adoptados superan 4,5:1 también sobre `surface-2` y `surface-3`. El borde `#E8EAE8` del prompt da 1,21:1: sirve para dividir, no para delimitar un control, y por eso los controles usan `border-control`.

#### Reglas de uso

- **Distribución:** 70 % neutros, 20 % pasteles, 10 % contraste.
- **Texto sobre pastel:** siempre `text` (mínimo 6,9:1). Nunca blanco sobre pastel.
- **Texto pequeño e íconos significativos:** siempre un color de contraste. Nunca un pastel.
- **Bordes e íconos decorativos:** pueden ser `border` o `text-disabled`.
- **Una fila de pasteles por pantalla.** El resto de tarjetas va en blanco.
- **Colores con función**, nunca al azar: verde para lo resuelto a favor, amarillo para lo pendiente, coral para la alerta, azul para la información, lavanda para la analítica, rosa para las personas.

#### Color por estado del dominio

| Concepto | Estado | Fondo | Ícono |
|---|---|---|---|
| Falta | Sin justificar | `coral` | `circle-help` |
| Falta | Pendiente de revisión | `butter` | `hourglass` |
| Falta | Justificada | `mint` | `circle-check` |
| Falta | Rechazada | `coral` | `circle-x` |
| Sanción | Vigente | `coral` | `shield-alert` |
| Sanción | Vencida | `surface-3` | `history` |
| Sanción | Anulada | `surface-3` | `ban` |
| Solicitud de vacaciones | Solicitada | `butter` | `hourglass` |
| Solicitud de vacaciones | Aprobada | `mint` | `circle-check` |
| Solicitud de vacaciones | Rechazada | `coral` | `circle-x` |
| Solicitud de vacaciones | Cancelada | `surface-3` | `ban` |
| Planilla | Borrador | `sky-blue` | `file-pen` |
| Planilla | Enviada a Finanzas | `butter` | `send` |
| Planilla | Pagada | `mint` | `circle-check` |
| Línea de planilla | OK | `surface-2` | `circle-check` |
| Línea de planilla | Con advertencia | `butter` | `triangle-alert` |
| Línea de planilla | Bloqueada | `coral` | `octagon-alert` |
| Empleado | Activo | `mint` | `circle-check` |
| Empleado | Con baja | `surface-3` | `log-out` |

Otros significados fijos:

| Concepto | Color |
|---|---|
| Nivel de sanción: leve, media, grave, gravísima | `butter`, `peach`, `coral`, y coral sólido con texto blanco |
| Forma de pago: dependencia, mixta, monotributo | `soft-blue`, `lavender`, `peach` |
| Modalidad: mensual, horaria | `lavender`, `sky-blue` |
| Concepto: aporte, contribución, bonificación, descuento | `soft-blue`, `peach`, `mint`, `coral` |
| Perfil: Admin, RRHH, Finanzas, Jefe, Empleado | púrpura sólido, `soft-blue`, `soft-green`, `peach`, `soft-pink` |
| Tendencia a la baja, a la suba | `#2E7256`, `#AD4E3A` según si es buena o mala, con flecha |

La última fila importa: en una planilla, que baje el ausentismo es bueno y que baje el costo también puede serlo. La flecha marca la dirección; el color, si es bueno o malo. Cada indicador declara cuál es.

#### Gráficos

- Líneas, marcas y etiquetas en colores de contraste. Áreas y barras en pasteles.
- Orden de series: `lavender`, `soft-blue`, `soft-green`, `butter`, `soft-pink`, `peach`, `sky-blue`, `soft-purple`, `mint`, `coral`.
- Sin degradados. Sin gráficos decorativos: cada gráfico sale de un dato real.
- Cada gráfico lleva una alternativa en tabla ("Ver datos") para lectores de pantalla.

### 4.2 Tipografía

- **Familia:** Inter, cargada con `next/font` desde el propio servidor. Sin peticiones a terceros.
- **Cifras:** todas las columnas de importes y métricas usan cifras tabulares, alineadas a la derecha.

| Elemento | Tamaño | Peso | Alto de línea |
|---|---|---|---|
| Título de página | 28 px | 650 | 1,2 |
| Título de sección | 20 px | 600 | 1,3 |
| Título de tarjeta | 15 px | 600 | 1,4 |
| Cifra de indicador | 32 px | 650 | 1,1 |
| Texto | 14 px | 400 | 1,5 |
| Secundario | 13 px | 400 | 1,5 |
| Leyenda | 12 px | 400 | 1,4 |

El mínimo es de 12 px. El prompt admite leyendas de 11 px; se descartó por legibilidad.

### 4.3 Iconografía

- Solo SVG, con `lucide-react`. Sin emojis, sin caracteres como íconos, sin fuentes de íconos, sin imágenes.
- Tamaño 16 px dentro de textos y tablas, 18 px en menús y botones, 20 px en tarjetas de indicador. Trazo uniforme de 1,5.
- Un ícono por acción, siempre el mismo. Se centralizan en un componente `Icon` que recibe un nombre del dominio, no un componente de la librería.

| Acción o concepto | Ícono |
|---|---|
| Inicio | `layout-dashboard` |
| Indicadores | `chart-column` |
| Empleados | `users` |
| Categorías | `layers` |
| Unidades de negocio | `building-2` |
| Depósitos | `warehouse` |
| Artículos y equipos | `boxes` |
| Renovaciones | `refresh-cw` |
| Movimientos de stock | `arrow-right-left` |
| Faltas | `calendar-x` |
| Sanciones | `gavel` |
| Configuración de disciplina | `sliders-horizontal` |
| Solicitudes (vacaciones) | `plane` |
| Calendario | `calendar-days` |
| Configuración de vacaciones | `settings` |
| Planillas | `file-spreadsheet` |
| Mis recibos | `receipt-text` |
| Horas | `clock` |
| Horas adicionales | `clock-plus` |
| Conceptos y tasas | `percent` |
| Empresa | `landmark` |
| Usuarios | `user-cog` |
| Crear | `plus` |
| Buscar | `search` |
| Exportar | `download` |
| Adjuntar | `paperclip` |
| Enviar a Finanzas | `send` |
| Pagar | `banknote` |
| Anular | `ban` |
| Devolver | `undo-2` |
| Historial | `history` |
| Cerrar sesión | `log-out` |
| Ayuda | `circle-help` |

Los nombres son orientativos. Varios íconos de Lucide cambiaron de nombre entre versiones; se verifican contra la versión instalada al empezar la implementación.

El icono de la app (el de la pestaña del navegador) vive en `src/app/icon.svg` y es la misma marca de la barra lateral: cuadrado `lavender` (`#D8CCF5`) con el glifo `users` en púrpura de contraste (`#51368F`), dibujado un poco más grande que en la barra para que se lea a 16 px. Es un único SVG escalable, sin PNG ni variantes por tamaño.

### 4.4 Espaciado, forma y profundidad

| Token | Valores |
|---|---|
| Espaciado (base 4 px) | 4, 8, 12, 16, 20, 24, 32, 40, 48, 64 |
| Relleno de página | 24 px en portátil, 32 px en escritorio |
| Separación entre tarjetas | 16 px en una fila, 24 px entre filas |
| Relleno de tarjeta | 20 px en tarjetas compactas, 24 px en las de indicador |
| Ancho máximo del contenido | 1440 px, centrado |
| Radio | Tarjeta 18 px. Control 10 px. Diálogo 20 px. Insignia y avatar, completos |
| Sombra de tarjeta | `0 1px 2px rgba(32,37,43,0.04)` |
| Sombra al pasar el cursor | `0 4px 12px rgba(32,37,43,0.06)` |
| Sombra de diálogo | `0 16px 48px rgba(32,37,43,0.12)` |

### 4.5 Movimiento

| Interacción | Duración |
|---|---|
| Pasar el cursor | 150 ms |
| Transición de estado | 200 ms |
| Abrir un diálogo | 220 ms |
| Aparición de tarjetas | 300 ms, con desfase máximo de 40 ms entre tarjetas |

Curva `cubic-bezier(0.2, 0, 0, 1)`. Con `prefers-reduced-motion` se desactivan desplazamientos y animaciones de entrada.

### 4.6 Componentes

**Base, primera versión**

| Componente | Variantes y estados |
|---|---|
| `Button` | Primario (`dark`), secundario (blanco con borde), terciario (sin fondo), destructivo (coral sólido). Default, hover, activo, foco, deshabilitado, cargando |
| `IconButton` | Mismos estados, con `aria-label` obligatorio |
| `FormField` | Etiqueta visible, ayuda, error. Agrupa a `Input`, `Select`, `Textarea`, `DatePicker`, `MonthPicker`, `Checkbox` |
| `Input`, `Textarea` | Con prefijo de ícono. Error en texto, no solo en color |
| `SearchInput` | Con atajo, botón de limpiar y estado sin resultados |
| `BuscadorEmpleado` | Combobox accesible para elegir un empleado: busca en el servidor por nombre, apellido o legajo (parcial, sin distinguir tildes), pagina, muestra carga, sin coincidencias y error con reintento, conserva la selección actual y se recorre con flechas, `Enter` y `Escape`. Deja el id elegido en un campo oculto; el servidor revalida permiso, alcance y elegibilidad al buscar y al guardar |
| `Select` | Selector nativo estilizado |
| `DatePicker` | Control propio de fecha: campo visible enmascarado `DD/MM/AAAA` y calendario en español, sin depender del idioma del navegador. Valida fechas imposibles, respeta `min`/`max`, permite escribir o elegir del calendario y entrega ISO `YYYY-MM-DD` en un campo oculto. Teclado (`ArrowDown` abre el calendario; `Escape` lo cierra y devuelve el foco) y lector de pantalla con etiquetas en español |
| `MonthPicker` | Control propio de mes y año: muestra «Marzo 2027», abre una grilla anual en español, respeta `min`/`max` y entrega `YYYY-MM` en un campo oculto. Teclado y lector de pantalla con etiquetas en español |
| `Switch` | Activar y desactivar catálogos |
| `Dialog`, `ConfirmDialog` | El de confirmación explica la consecuencia de la acción |
| `Sheet` | Detalle lateral en escritorio. Pantalla completa en móvil |
| `Tabs`, `Tooltip`, `DropdownMenu` | — |
| `Toast` | Éxito, error. Anunciado por región `aria-live` |
| `Alert` | Información, éxito, atención, error |
| `Badge` | Neutro, pastel, sólido |
| `Avatar`, `AvatarGroup` | Iniciales sobre pastel. Imagen opcional |
| `Breadcrumb`, `Pagination`, `Separator` | — |
| `Stepper` | Pasos de la planilla y de una falta |

**De datos, primera versión**

| Componente | Qué muestra |
|---|---|
| `KpiCard` | Título, cifra, tendencia, mini gráfico e ícono. Blanca, pastel o de acento |
| `TrendIndicator` | Flecha, porcentaje y texto "frente al período anterior" |
| `Sparkline` | Línea mínima en SVG, dibujada en el servidor, sin JavaScript |
| `ProgressBar` | Proporción sobre un total: saldos, reparto entre formas de pago |
| `AnalyticsCard` | Título, gráfico, nota al pie y "Ver datos" |
| `DataTable` | Ordenamiento, filas expandibles, paginación. En móvil se vuelve lista |
| `EmptyState` | Ícono, título, texto y una acción |
| `Skeleton` | Carga de tarjetas y tablas |
| `ActivityTimeline` | Historia con fechas: precios, asignaciones, auditoría |
| `CalendarView` | Mes con eventos por día y leyenda |
| `StateBadge` | Estado del dominio con color, ícono y texto |
| `RiskScale` | Escala de niveles de sanción con su peso |
| `EmployeeCard`, `EmployeeHeader` | Fila de listado y cabecera del legajo |

**Para más adelante:** `MultiSelect`, `DateRangePicker`, `Accordion`, `KanbanBoard` y `RadioGroup`. El filtro de períodos usa valores predefinidos, que cubren la necesidad sin un selector de rango.

**De listado y formularios, primera versión**

| Componente | Qué resuelve |
|---|---|
| `EncabezadoListado` + `BotonNuevo` | Título, conteo y acción de alta alineada con el título |
| `BarraFiltros`, `FiltroTexto`, `FiltroSelect` | Búsqueda libre y filtros que viajan en la URL |
| `AccionesFila` | Enlace a editar o ver, más las acciones destructivas de la fila |
| `BotonConfirmacion` | Diálogo que explica la consecuencia, pide el motivo si hace falta y confirma |

### 4.7 Formatos

| Dato | Formato | Ejemplo |
|---|---|---|
| Importe | `$ 1.234.567,89` | Con leyenda "pesos" donde pueda confundir |
| Porcentaje | `11,5 %` | |
| Fecha | `DD/MM/YYYY` | `03/03/2027` |
| Mes y año | `Marzo 2027` | |
| Antigüedad | `4 años y 2 meses` | |
| Días | `14 días` | |

Todo en español de Argentina. Toda fecha se muestra y se ingresa siempre en formato `DD/MM/YYYY`. Ese formato es solo de presentación: el valor que llega al servidor es la fecha ISO `YYYY-MM-DD` (ADR 0008). Los campos de fecha usan el `DatePicker` propio y los de mes y año, el `MonthPicker` propio; no se usan los selectores nativos del navegador, cuyo formato visible depende del idioma configurado. Los textos de la interfaz se centralizan en un diccionario de mensajes para poder sumar idiomas más adelante.

## 5. Arquitectura de información

### 5.1 Estructura

- **Barra lateral.** 256 px desplegada, 72 px contraída. Fondo `surface`, borde derecho, navegación en grupos que se expanden. La sección activa lleva una pastilla lavanda con ícono púrpura. Contraída, muestra ayudas al pasar el cursor. Abajo: usuario, perfil y "Mi perfil". El estado se recuerda por usuario.
- **Encabezado.** 64 px. A la izquierda, el nombre de la empresa activa y las migas de pan. Si el usuario tiene más de una empresa, ese nombre es un botón **Cambiar empresa** (`building-2`) que abre la página de elección (`/empresas`); nunca se ven dos empresas a la vez. A la derecha: búsqueda, acción rápida y menú del usuario. Las notificaciones llegan en la fase 7; hasta entonces el lugar lo ocupa el conteo de pendientes, que enlaza al Inicio.
- **Contenido.** Fondo `bg`, ancho adaptable hasta 1440 px.

### 5.2 Menú

Cada entrada se muestra según un permiso.

| Grupo | Entrada | Ruta | Se ve con |
|---|---|---|---|
| Resumen | Inicio | `/` | Todos |
| Resumen | Indicadores | `/indicadores` | Algún `reportes:*` |
| Personal | Empleados | `/personal/empleados` | `personal:leer` |
| Personal | Categorías | `/personal/categorias` | `categorias:administrar` |
| Disciplina | Faltas | `/disciplina/faltas` | `disciplina:leer` |
| Disciplina | Sanciones | `/disciplina/sanciones` | `disciplina:leer` |
| Disciplina | Configuración | `/disciplina/configuracion` | `disciplina:administrar` |
| Vacaciones | Solicitudes | `/vacaciones/solicitudes` | `vacaciones:solicitar` o `vacaciones:aprobar` |
| Vacaciones | Calendario | `/vacaciones/calendario` | `vacaciones:leer` |
| Vacaciones | Saldos, escala y cobertura | `/vacaciones/configuracion` | `vacaciones:administrar` |
| Liquidación | Planillas | `/liquidacion/planillas` | `planilla:generar` o `planilla:devolver` |
| Liquidación | Horas | `/liquidacion/horas` | `horas:cargar` |
| Liquidación | Horas adicionales | `/liquidacion/horas-adicionales` | `horas:cargar` |
| Liquidación | Feriados y no laborables | `/liquidacion/feriados` | `feriados:administrar` |
| Liquidación | Conceptos y tasas | `/liquidacion/conceptos` | `conceptos:administrar` |
| Administración | Empresa | `/administracion/empresa` | `organizacion:administrar` |
| Administración | Unidades de negocio | `/administracion/unidades` | `organizacion:administrar` |
| Administración | Usuarios | `/administracion/usuarios` | `usuarios:administrar` |

Un empleado ve un menú corto, sin grupos: **Inicio, Mi legajo, Mis faltas, Mis vacaciones, Mis recibos y Mi perfil**. Es el mismo sistema con menos entradas, no uno distinto.

### 5.3 Patrón de listados y formularios

Toda pantalla que muestra una colección sigue el mismo esqueleto. No es una preferencia estética: hace predecible dónde se busca, dónde se agrega y cómo se modifica o se da de baja un registro.

1. **Encabezado.** El título y el conteo van a la izquierda. La acción de alta (`Nuevo empleado`, `Nueva unidad`, `Registrar falta`, etc.) va a la derecha, alineada con la altura del título y visible sin desplazarse.
2. **Filtros.** Siempre hay una búsqueda de texto libre y los filtros propios del módulo. La búsqueda cubre los campos representativos del listado: nombre, código, legajo, DNI, correo, motivo o tipo. Los filtros viven en la URL (`?buscar=…&estado=…`) para poder compartir o recargar la pantalla sin perderlos. "Limpiar filtros" vuelve a la URL base. En móvil, los filtros se apilan.
3. **Contenido.** Tabla en escritorio y tarjetas en móvil. La primera columna enlaza al detalle cuando existe. Si no hay resultados por los filtros, el estado vacío lo dice y ofrece limpiarlos; si no hay datos, ofrece la acción de alta.
4. **Acciones de fila.** Cada fila muestra "Editar" y la acción de baja que admita el dominio. Si el registro es de solo lectura, "Editar" se reemplaza por "Ver detalle". Las acciones llevan texto, no solo ícono, y tienen un área táctil de al menos 36 px.
5. **Confirmación.** Las acciones que dan de baja, desactivan, anulan o borran abren un `ConfirmDialog`. El texto explica la consecuencia, aclara si el registro se conserva y, cuando el caso de uso lo exige, pide el motivo. Nunca se borra un registro histórico: se usa la acción equivalente del dominio.
6. **Alta y edición.** "Nuevo" y "Editar" navegan a una ruta propia (`/…/nueva` o `/…/[id]/editar`), no abren un formulario dentro del listado. El formulario es de una columna y termina con **Guardar** y **Cancelar**. Cancelar vuelve al listado sin guardar. Los errores se muestran junto al campo y el envío queda deshabilitado mientras se guarda.
7. **Permisos.** El botón de alta y las acciones de fila solo se muestran si el usuario tiene el permiso correspondiente. La pantalla y el caso de uso vuelven a verificarlo: ocultar el botón no es autorización.

| Recurso | Acción de edición | Acción de baja | Qué pasa |
|---|---|---|---|
| Unidades de negocio | Editar nombre | Desactivar | La unidad queda inactiva; conserva código e historial |
| Usuarios | Editar perfil y alcance | Activar o desactivar | Se conserva el registro y se corta o restaura el acceso |
| Empleados | Editar datos | Dar de baja | Se registra fecha y motivo; el legajo y su historia se conservan |
| Categorías | Editar precio | Desactivar | Se conserva el historial de precios y no se puede asignar a nuevos empleados |
| Faltas | Ver detalle | Borrar | Solo antes del cierre del período; se borran también sus certificados |
| Sanciones | Ver detalle en el legajo | Anular | Exige motivo y es definitivo; la sanción no se borra |

Las excepciones a "Editar" se explican solas: una falta se justifica o se revisa en su detalle y una sanción no se modifica, se anula. En esos casos la acción principal de la fila es "Ver detalle".

## 6. Pantallas

### 6.1 Inicio

Es la pantalla emblema. Responde "¿qué pasa hoy con la gente?" y guía hacia lo que hay que hacer.

**Cabecera.** Saludo según la hora y nombre, fecha y una línea de contexto. A la derecha, selector de período (mes en curso) y de unidad de negocio. Un jefe no elige: ve su unidad.

```
+-------------+--------------------------------------------------------------+
|  Barra      |  Personal / Empleados / Legajo 312     [Buscar]  [Nuevo] (o) |
|  lateral    +--------------------------------------------------------------+
|             |  Buenas tardes, Esteban            Periodo: [Marzo 2027 v] |
|  Resumen    |  Esto pasa hoy con tu gente.        Unidad:  [Todas v]      |
|   Inicio *  |                                                              |
|  Personal   |  +-----------+ +-----------+ +-----------+ +-----------+      |
|  Disciplina |  | Activos   | | Costo     | | Ausentis- | | Por       |      |
|  Vacaciones |  | 128   ^2  | | $42,3 M ^ | | mo 3,1% v | | revisar 3 |      |
|  Liquidacion|  | ~~~~~~~   | | ~~~~~~~   | | ~~~~~~~   | |           |      |
|  Admin.     |  +-----------+ +-----------+ +-----------+ +-----------+      |
|             |                                                              |
|  (usuario)  |  +---------------------------+ +---------------------------+  |
|             |  | Evolucion del personal    | | Distribucion por unidad   |  |
|             |  |  (lineas, 12 meses)       | |  (anillo + leyenda)       |  |
|             |  +---------------------------+ +---------------------------+  |
|             |                                                              |
|             |  +---------------------------+ +---------------------------+  |
|             |  | Pendientes de accion      | | Proximos                  |  |
|             |  |  * 3 faltas por revisar   | |  * vacaciones que empiezan|  |
|             |  |  * 2 solicitudes          | |  * cumpleanos del mes     |  |
|             |  +---------------------------+ +---------------------------+  |
+-------------+--------------------------------------------------------------+
```

**Fila 1, tarjetas de indicador.** Cuatro o cinco, cada una en un pastel, con cifra, tendencia y mini gráfico. Se arman según los permisos:

| Tarjeta | Color | Contenido | Requiere |
|---|---|---|---|
| Empleados activos | `soft-pink` | Cantidad y diferencia del período | `personal:leer` |
| Costo laboral del período | `lavender` | Importe y variación | `reportes:sueldos` |
| Ausentismo | `sky-blue` | Tasa y variación | `reportes:disciplina` |
| Faltas por revisar | `coral` si hay, `mint` si no | Cantidad. Enlaza a la revisión | `faltas:revisar` |
| Planilla del período | `soft-blue` | Estado. Enlaza a la planilla | `planilla:generar` o `planilla:pagar` |

**Fila 2, gráficos.** "Evolución del personal" (líneas de activos, incorporaciones y bajas a 12 meses) y "Distribución por unidad de negocio" (anillo). Con permiso de sueldos, un tercero: "Masa salarial por unidad" (barras).

**Fila 3, acción y personas.** "Pendientes de acción" es una lista en la que cada ítem enlaza a resolverlo:

| Ítem | Enlaza a | Requiere |
|---|---|---|
| Faltas esperando revisión | Faltas, filtradas por pendiente | `faltas:revisar` |
| Solicitudes de vacaciones por aprobar | Solicitudes pendientes | `vacaciones:aprobar` |
| Líneas bloqueadas en la planilla en borrador | La planilla, filtrada por bloqueadas | `planilla:generar` |
| Empleados con datos de pago incompletos | Empleados, filtro "datos incompletos" | `personal:escribir` |
| Saldos del último período sin calcular | Saldos | `vacaciones:administrar` |

"Pendientes" vacío muestra "Nada pendiente". Al lado, "Próximos": vacaciones que empiezan en los próximos 14 días, cumpleaños del mes y aniversarios de ingreso.

**Para un empleado**, la pantalla se reemplaza por su versión personal: saldo de vacaciones con el botón de solicitar, sus últimas faltas con la acción de justificar cuando corresponde, y sus últimos recibos.

### 6.2 Indicadores

Análisis con filtros. Es la pantalla a la que llevan las tarjetas del Inicio.

- **Barra de filtros fija.** Período (mes, trimestre, año), unidad de negocio, categoría, forma de pago, nivel de sanción y tipo de falta. Botones "Restablecer" y "Exportar CSV".
- **Pestañas por bloque:** Sueldos, Disciplina y Vacaciones. Cada una solo aparece con su permiso.
- **Cada bloque:** fila de indicadores con tendencia, dos gráficos y una tabla por unidad de negocio. Cada columna lleva la definición del indicador.

| Bloque | Indicadores |
|---|---|
| Sueldos | Costo laboral, neto a pagar, aportes, contribuciones, parte monotributista, sueldo medio y mediano por categoría |
| Disciplina | Tasa de ausentismo, faltas y días, proporción de justificadas, índice de riesgo disciplinario, sanciones vigentes, empleados en riesgo |
| Vacaciones | Días pendientes, días programados a 90 días, solicitudes sin aprobar |

Dos reglas propias de esta pantalla:

- Los grupos con menos empleados que el umbral muestran "—" en los importes, con la leyenda "Grupo demasiado chico para mostrar importes".
- "Empleados en riesgo" solo muestra nombres a quien puede ver la disciplina de esa unidad.

### 6.3 Empleados

**Listado.** Título con conteo ("128 empleados · 2 dados de baja este mes") y botón "Nuevo empleado". Barra con búsqueda (nombre, legajo o DNI) y filtros: unidad, categoría, estado, modalidad y datos de pago incompletos. Alternancia entre tabla y tarjetas.

| Columna | Contenido |
|---|---|
| Empleado | Avatar con iniciales, nombre y número de legajo |
| Categoría | Nombre e insignia de modalidad |
| Unidad de negocio | — |
| Forma de pago | Insignia |
| Ingreso | Fecha y antigüedad |
| Estado | Insignia |

Cada fila abre el legajo. En móvil, cada empleado es una tarjeta con avatar, categoría, unidad y estado.

Las filas de quien tiene `personal:escribir` suman **Editar** y **Dar de baja**. La baja se registra en una pantalla propia con fecha y motivo, y vuelve al legajo; no se borra nada. La tabla y las tarjetas muestran los mismos datos y las mismas acciones.

### 6.4 Legajo

La ficha de una persona. Reúne datos, historia y todo lo que le ocurrió.

```
+--------------------------------------------------------------------------+
|  Personal / Empleados / Martinez, Laura                     [Editar] [...] |
|   (LM)  Laura Martinez  . Legajo 0042                                    |
|          Administracion . Categoria: Administrativo . Mixta 50/50        |
|          Activa desde 01/03/2023 . 4 años                                 |
+--------------------------------------------------------------------------+
|  Resumen | Datos | Historia | Documentos | Faltas | Sanciones | Vacaciones | Recibos |
+--------------------------------------------------------------------------+
|  +---------------------+  +---------------------+  +-------------------+ |
|  | Antiguedad          |  | Faltas del ano      |  | Vacaciones        | |
|  | 4 años y 2 meses    |  | 6  . 4 justificadas |  | 14 dias a favor   | |
|  +---------------------+  +---------------------+  +-------------------+ |
|  Historia reciente (ActivityTimeline)                                     |
|   01/01/2027  Precio de la categoria: $ 980.000 (antes $ 900.000)        |
|   01/07/2026  Categoria: Administrativo (antes Asistente)                |
|   01/04/2026  Unidad: Administracion (antes Comercial)                   |
+--------------------------------------------------------------------------+
```

**Cabecera.** Avatar, nombre, legajo, categoría, unidad, forma de pago, estado y antigüedad. Acciones: editar, cambiar categoría, cambiar unidad, cargar documento, invitar a la autogestión y registrar baja.

**Pestañas.** Se muestran según permisos.

| Pestaña | Contenido |
|---|---|
| Resumen | Antigüedad, ausencias del año, sanciones vigentes y saldo de vacaciones. Historia reciente |
| Datos | Personales, contacto, domicilio y datos de pago |
| Historia | Línea de tiempo completa: unidades, categorías y precios de su categoría |
| Documentos | Lista con vista previa y descarga |
| Horario | Vigencias del horario con su ciclo, jornada por día, reglas mensuales y excepciones (UC-41, M2.1). Sin horario configurado lo dice y recuerda que las horas se cargan a mano (RN-HOR-09). `personal:escribir` ve el enlace **Configurar horario** |
| Faltas | Sus faltas, con estado y acciones |
| Sanciones | Sus sanciones, nivel y vencimiento |
| Vacaciones | Saldos y solicitudes |
| Entregas y equipos | Entregas con su tipo (inicial, renovación programada, reemplazo anticipado), equipos asignados, pendientes de devolución y próxima renovación. Con `equipos:operar`, enlace a registrar entrega y formulario de devolución por línea (TK-19) |
| Recibos | Líneas de planillas pagadas. Requiere `planilla:leer` |

**Horas adicionales** (`/liquidacion/horas-adicionales`, UC-42, M2.2). Formulario de alta: empleado, fecha DD/MM/AAAA, modo **Minutos** (1 a 1440) o **Tramo** (desde–hasta en HH:MM; terminar antes de empezar cruza medianoche) y motivo obligatorio. Al guardar se ve el listado del legajo: fecha, modo, cantidad y motivo; la carga idéntica por reintento se rechaza con un mensaje concreto y sin duplicar la fila (RN-HOR-11). Menú Liquidación → Horas adicionales, con `horas:cargar` (un jefe ve su unidad). En la propuesta de horas se clasifica por el recargo vigente y puede estimar importe en categoría horaria; todavía no entra como importe en la planilla hasta M4 (RN-HOR-12, RN-LIQ-26).

**Editor de horario** (`/personal/empleados/[id]/horario`, UC-41). Secciones apiladas: **Vigencia y ciclo** (fecha desde en DD/MM/AAAA, semanas del ciclo de 1 a 26 en selector, motivo opcional); **Jornada por día del ciclo** (una grilla por semana del ciclo con los siete días; cada día suma tramos desde/hasta con controles de hora HH:MM y queda «Sin jornada» si no tiene tramos; el texto recuerda que el intervalo entre tramos es pausa y que un tramo que termina antes de empezar cruza medianoche); **Reglas mensuales** (día de la semana + ocurrencia 1º a 5º + tramo, con aviso de reemplazo de la regla semanal de esa fecha); **Excepciones por fecha** (fecha DD/MM/AAAA, «Sin jornada (feriado)» o tramo propio); **Vista previa por fecha** (rango desde/hasta y tabla de fecha, jornada y minutos con total, calculada antes de guardar). Guardar muestra «Guardando…», confirma el éxito o el error concreto sin perder la definición, y crea una nueva vigencia cerrando la abierta el día previo (RN-HOR-01).

**Acceso desde alta y edición.** El alta de empleado ofrece **Crear legajo** (flujo previo) y **Crear legajo y configurar horario**, que lleva al editor del legajo recién creado; tras guardar en el flujo previo, el mensaje de éxito enlaza **Configurar horario**. La pantalla de edición del legajo enlaza **configurar el horario** junto al título. El detalle del legajo mantiene la pestaña Horario con su enlace (UC-13).

"Recibos" y la historia de precios solo se muestran a quien puede ver sueldos. Un jefe ve la ficha sin importes.

**Entregas y equipos** (TK-19, UC-47 a UC-52). Las pantallas principales son solo grillas con Agregar / Modificar / Borrar (con confirmación); cada alta o edición vive en su propia pantalla. Menú Personal → **Depósitos** (`/equipos/depositos`): grilla de depósitos con existencias y grilla de existencias por artículo y variante con total, búsqueda y filtros. **Movimientos de stock** (`/equipos/movimientos`): libro de movimientos de solo lectura (no se editan: se corrigen con un ajuste con motivo) y alta en `/equipos/movimientos/nuevo` (ingreso, ajuste o traslado). **Artículos y equipos** (`/equipos/articulos`): grilla del catálogo con unidad, seguimiento, devolución y plazo en meses; búsqueda de equipos identificados por empleado, legajo, código interno, serie, IMEI o patente; altas de artículo y de equipo en pantallas propias. **Renovaciones** (`/equipos/renovaciones`): próximas y vencidas con enlace al legajo y a la entrega. Desde el legajo, **Registrar entrega** precarga empleado y fecha de hoy (DD/MM/AAAA), permite varias líneas, muestra saldo del depósito elegido, unidad y si hay devolución; en reemplazo anticipado exige motivo, muestra la fecha original y el recuadro **Reiniciar plazo** desactivado, con la fecha resultante antes de confirmar. La baja muestra los pendientes sin bloquear (RN-EQU-07). Formularios navegables por teclado y adaptables a móvil; un error de stock no obliga a recargar todo el formulario.

### 6.5 Categorías

**Listado en tarjetas.** Código, nombre, modalidad, precio vigente en cifra grande y cantidad de empleados asignados. Arriba, búsqueda por código o nombre y filtros por modalidad y estado. Cada tarjeta suma **Editar** y **Desactivar**; desactivar pide confirmación y conserva el historial.

**Editar.** Pantalla propia con el nombre editable y, si hay un precio abierto, el importe y la fecha desde precargados para corregir el precio vigente, con **Guardar** y **Cancelar**. El código y la modalidad no se modifican; un precio cerrado o ya usado en una planilla no se puede corregir. Si el precio vigente ya se usó, importe y vigencia se muestran deshabilitados con el aviso «Precio protegido: este importe ya se usó en una planilla y no se puede corregir», el nombre se guarda igual por separado y se ofrece **Agregar nuevo precio** hacia el formulario del historial, en la misma categoría. La vigencia corregida se ingresa como DD/MM/AAAA (primer día del mes), igual que la fecha de pago. Para un importe nuevo con vigencia propia está «Nuevo precio» en el historial, donde el precio anterior nunca se reescribe: se cierra su vigencia y empieza la del nuevo.

**Detalle.** Tres indicadores (precio actual, empleados, último cambio), un gráfico escalonado del historial de importes y la tabla del historial: desde, hasta, importe, motivo y quién lo cargó. Cada precio usado por una línea de planilla —en cualquier estado, incluido borrador— se muestra como «Precio protegido» (no se corrige ni se borra); si es el precio vigente, se ofrece **Agregar nuevo precio** con enlace al formulario. Debajo, la lista de empleados con la categoría.

**"Nuevo precio".** Diálogo con importe, fecha de inicio como DD/MM/AAAA (primer día del mes, igual que en la edición) y motivo. Si el mes es anterior al último período pagado, aparece un aviso dentro del diálogo: "Este cambio es anterior al último sueldo pagado. Las planillas ya pagadas no cambian; carga un ajuste en la próxima." La advertencia se mantiene y no bloquea el alta: «pagado» es el estado `PAGADA` (el cierre); una planilla enviada no cuenta como período pagado.

**Horas extra y presentismo de la categoría (TK-67).** Desde el detalle, dos configuraciones con vigencia e historial, sin pisar la anterior: la del presentismo (forma, base, efecto ante faltas injustificadas —pérdida total o prorrateo por días u horas— y ejemplo de cálculo) y la de horas extra en pantalla propia (`/personal/categorias/[id]/horas-extra`, UC-73, `categorias:administrar`): un solo **Criterio** por vigencia —**Diario** o **Mensual**, nunca ambos—, **Umbral en minutos** según el alcance, **Rige desde** y motivo opcional. El **Divisor de horas** solo se pide en categorías de modalidad mensual, con la ayuda «independiente del umbral: el valor hora se deriva dividiendo el básico por este divisor»; una categoría por hora no lleva divisor. Guardar cierra la configuración anterior el día previo a la nueva vigencia.

**Franja nocturna de la categoría (TK-68).** Desde el detalle, **Franja nocturna** abre el historial y el formulario de vigencia (`/personal/categorias/[id]/franja-nocturna`, UC-77). Las horas de inicio y fin parten de 21:00 y 06:00; el formulario explica que se puede ampliar esa cobertura, no reducirla. Guardar cierra la franja anterior el día previo. En el detalle de Horas trabajadas se muestra la clasificación de jornada nocturna con su franja aplicada y se distingue la estimación basada en el horario.

### 6.6 Faltas

**Vista de lista y vista de calendario.** Filtros por estado, tipo y mes; la búsqueda libre cubre empleado y tipo. El botón "Registrar falta" abre una pantalla propia con **Guardar** y **Cancelar**.

- **Lista:** empleado, fechas y días, tipo, estado, certificados y acciones. "Ver detalle" abre la falta; "Borrar" solo aparece con `faltas:revisar`, pide confirmación y elimina también los certificados.
- **Calendario mensual:** cada día con ausencias lleva una ficha por persona, con el color de su estado. Al pasar el cursor se ven los nombres. Respeta los mismos filtros que la lista.

**Detalle, en un panel lateral.** Empleado, fechas, tipo y los pasos del estado: Sin justificar, Pendiente, Resuelta. La justificación y los certificados se ven como galería con vista previa. Los certificados se abren en un visor ampliado.

**Jornada programada de la falta (M2.2).** En el detalle, quien puede revisar (`faltas:revisar`) ve el cruce con el horario: días de trabajo afectados y minutos de falta, y separado los que tienen efecto en el sueldo según la condición guardada (RN-FAL-04); la tabla por fecha muestra tramos, minutos y si descuenta, y las fechas sin jornada se listan como no productoras de horas faltadas (RN-FAL-11 a RN-FAL-13).

| Quién | Qué puede hacer en el detalle |
|---|---|
| Empleado | Presentar o ampliar la justificación y adjuntar certificados |
| Jefe de unidad | Registrar, y aprobar o rechazar la justificación de su unidad |
| RRHH | Todo, incluida presentar la justificación de cualquier falta de su empresa, y borrar si el período no se pagó |

Rechazar pide motivo en el mismo panel; si falta, el mensaje de error en español se anuncia en el panel (nunca el aviso nativo del navegador). Al guardar la revisión se muestra «Revisión guardada.» fuera del formulario —que el refresco reemplaza al cambiar el estado—, de modo que la confirmación persiste en pantalla (TK-49). Si la falta cae en un período ya pagado, las acciones aparecen deshabilitadas con el motivo.

**Configuración de disciplina** (`/disciplina/configuracion`, `disciplina:administrar`). Dos listados compactos separados, «Tipos de falta» y «Niveles de sanción»: cada fila muestra código, nombre, estado y sus valores (descuento/certificado o peso/vigencia) con **Editar**. Editar abre el editor del registro en la misma pantalla —una excepción documentada al patrón de pantalla propia de la sección 5.3, porque son catálogos cortos sin historial navegable (ADR 0011)— con **Guardar** y **Cancelar** visibles. Mientras guarda, el envío queda deshabilitado; si guarda, el editor se cierra y la fila confirma «Cambios guardados.»; si falla, el error concreto se muestra en el editor y los valores ingresados se conservan. Cancelar descarta sin guardar. En tipos de falta, las dos opciones independientes se rotulan «Descuenta sueldo si la falta no está justificada» y «Exige certificado al justificar». Cambiar esas opciones aplica a faltas nuevas: las ya registradas conservan las condiciones con las que se registraron (ADR 0011).

### 6.7 Sanciones

**Listado.** Empleado, nivel, fecha del hecho, vencimiento y estado. Búsqueda por empleado, motivo o nivel, y filtros por nivel y por estado (vigentes o anuladas). Arriba, la escala de riesgo con el peso de cada nivel. "Registrar sanción" abre una pantalla propia con **Guardar** y **Cancelar**.

**Detalle.** Título y descripción, nivel, fecha del hecho y de aplicación, vencimiento con el tiempo restante, falta asociada con enlace y evidencias.

**Anular** solo lo ve RRHH. Abre una confirmación que dice que no se puede deshacer y pide motivo.

### 6.8 Vacaciones

**Solicitudes.** Pestañas: Pendientes, Aprobadas, Historial. El empleado suma "Nueva solicitud": un formulario con las fechas, el saldo que descuenta y un contador en vivo ("10 días pedidos · quedan 4"). Si el saldo no alcanza, el botón se deshabilita y el formulario explica por qué antes de enviar. Admin y RRHH eligen primero el empleado con el buscador (M1.1) y cargan con el mismo formulario; la carga queda pendiente en la pestaña Pendientes de quien revisa, sin aprobación directa (M1.4). Sin empleado elegido, el estado vacío invita a elegir uno («Elegí un empleado para ver sus saldos y solicitudes.») y no anticipa un error de saldos; ese error («No se encontraron los saldos de ese empleado.») aparece solo tras elegir a alguien sin saldos (TK-49). Rechazar una solicitud pide el motivo en el diálogo: si falta, la app muestra «Ingresá el motivo del rechazo.» anunciado como alerta, sin aviso nativo del navegador.

**Calendario.** Un mes, con una fila por empleado o con fichas por día. Aprobadas en `soft-green`, solicitadas en `butter`. Filtros por unidad. Al pie, una franja con la cantidad de personas ausentes por día, para ver de un vistazo los días con poca cobertura.

**Saldos.** Tabla por empleado y período: días que corresponden, usados y pendientes, con una barra de progreso. Acción "Calcular saldos del período".

**Escala de antigüedad.** Pestaña propia en «Saldos y escala». Una fila por tramo muestra el rango de antigüedad, el tope inclusive y los días corridos. El primer tramo empieza en cero y cada inicio se calcula a partir del tope anterior; el último se muestra sin tope. Agregar divide el último tramo y quitar uno con tope amplía el siguiente. Los cambios se pueden descartar o guardar en conjunto.

**Cobertura (M3.1).** Sección propia en la configuración de vacaciones: grupos manuales con nombre, cobertura mínima e integrantes; alta, edición y baja quedan auditadas. Al elegir fechas en una solicitud y al revisar una aprobación se muestra una advertencia no bloqueante cuando una jornada programada quedaría bajo el mínimo —grupo, fechas, disponibles y mínimo— sin nombrar empleados fuera del alcance. Las vacaciones aprobadas cuentan; las pendientes advierten. Ninguna advertencia deshabilita Guardar ni Aprobar.

### 6.9 Planillas

La pantalla más densa del sistema. Debe seguir siendo legible.

**Listado.** Un período por fila: mes, pasos de estado, empleados, neto a pagar y alertas. Botón "Generar período".

**Detalle de una planilla.**

```
+--------------------------------------------------------------------------+
|  Liquidacion / Planillas / Marzo 2027                                    |
|  (o)-------------( )-------------( )  [Recalcular] [Enviar a Finanzas]   |
|  Borrador      Enviada         Pagada                                    |
|  ! 4 lineas bloqueadas  .  2 con advertencia             [Ver bloqueadas]|
+--------------------------------------------------------------------------+
|  +--------------+ +--------------+ +--------------+ +--------------+     |
|  | Neto a pagar | | Rel. depend. | | Monotributo  | | Costo laboral|     |
|  | $41.802.150  | | $30.120.000  | | $11.682.150  | | $48.970.310  |     |
|  +--------------+ +--------------+ +--------------+ +--------------+     |
+--------------------------------------------------------------------------+
|  [Todas] [Por unidad v]   [ ] Solo con alertas        Buscar empleado      |
|  Empleado          Categoria       Forma     Aportes    Neto RD      Mono  |
|  Martinez Laura    Administrativo 50/50     157.250     767.750     925.000 |
|  Gomez Pedro       Operador       100/0     272.000   1.328.000           0 |
|! Diaz Sofia        Operario (hora)0/100            -           -          - |
|     v Datos incompletos: falta el CUIT/CUIL                            |
|     v Sin horas cargadas en el periodo                                 |
+--------------------------------------------------------------------------+
|  Totales por unidad                                                    v  |
+--------------------------------------------------------------------------+
```

- **Pasos de estado y acciones.** Cada estado habilita las suyas:

| Estado | Acciones |
|---|---|
| Borrador | Recalcular, cargar ajustes, cambiar la forma de pago de una línea, enviar a Finanzas |
| Enviada a Finanzas | Exportar, devolver (Finanzas y RRHH), confirmar pago (Finanzas) |
| Pagada | Exportar. Todo lo demás de solo lectura |

- **Fila de totales.** Cuatro tarjetas blancas con cifras grandes: neto a pagar, parte en relación de dependencia, parte monotributista y costo laboral.
- **Barra de alertas.** Cantidad de líneas bloqueadas y con advertencia, con un acceso que las filtra.
- **Tabla de líneas.** Empleado, categoría, forma de pago, bruto, aportes, neto en relación de dependencia, monotributo, neto a pagar y estado. La fila expande el desglose de conceptos, el precio usado y las alertas.

**Enviar a Finanzas** se deshabilita mientras haya líneas bloqueadas, y el botón dice cuántas quedan. También se deshabilita mientras haya propuestas de presentismo pendientes (M4.2), indicando cuántas quedan por decidir, en especial las que exigen revisión obligatoria. **Confirmar pago** abre una confirmación: "Después de confirmar, la planilla no se puede modificar." En móvil, cada línea es una tarjeta con importes y estado.

**Presentismo en borrador (M4.2, revisado en TK-67).** Cuando una propuesta pendiente reduce el premio, tiene faltas pendientes o volvió a pendiente tras un recálculo, la fila muestra en rojo **Revisar presentismo** sin necesidad de abrir el desglose. Al abrirlo, la línea muestra la regla, el premio completo, las faltas computadas por estado, el importe sugerido y el estado, con las acciones para **aplicar la reducción** o **rechazarla y pagar el premio íntegro** (y revertir mientras la planilla esté en borrador). La decisión se audita; si un recálculo cambia el importe, el premio completo o la elegibilidad, la propuesta vuelve a pendiente con aviso y la revisión reaparece.

### 6.10 Horas y conceptos

- **Horas trabajadas (M2.3, `/liquidacion/horas`).** Selector de período y buscador de empleado. Resumen por empleado con modalidad y categoría, estado (`Pendiente de confirmar`, `Confirmada`, `Corregida`, `Sin horario · manual`), propuesta estimada separada de la carga guardada y marca de desfasada cuando la propuesta cambió. El detalle muestra por fecha minutos programados, pagables, el motivo de no pagable, vacaciones/feriado, adicionales y propuesta; en una fecha del calendario de la empresa los pagables son solo los tramos confirmados (o 0) y el motivo lo explica («FERIADO: se paga aparte», «Confirmación de feriado no visible» sin permiso de feriados), para que no se confunda con la jornada normal (TK-103 ronda 2, RN-LIQ-27); además, las horas adicionales por categoría de recargo y su importe propuesto cuando hay precio horario. Con criterio de horas extra vigente en la categoría (TK-67, UC-73), el detalle distingue además las **horas normales de las extra** —por fecha y por recargo, con el excedente atribuido desde que se cruza el umbral— sobre el trabajo efectivo; con criterio diario, si no hay detalle por día la pantalla lo indica en vez de clasificar el total. Todo se identifica como estimación: no acredita asistencia real. La confirmación o corrección pide horas (0 = cero confirmado), motivo obligatorio y botón **Guardar horas**; si el período está pagado, la pantalla es de solo lectura. Un jefe solo ve su unidad.
- **Feriados y días no laborables (TK-68, ampliado TK-103, `/liquidacion/feriados`).** Menú Liquidación → **Feriados y no laborables**, con `feriados:administrar` (también enlazada desde Horas trabajadas). Administración y RRHH cargan fecha, nombre y tipo de día —con la casilla **Se paga aunque no se trabaje**, habilitada solo en un día no laborable y mostrada en el listado como insignia «Se paga si no trabaja»—, corrigen los datos admitidos y confirman o corrigen tramos por legajo en un feriado nacional o en un día no laborable. La opción **Confirmo que no trabajó** se distingue de **Sin confirmar**. La pantalla indica que el pago se calcula al generar la planilla según los porcentajes configurados (UC-101, con enlace a esa configuración en Conceptos y tasas). La **confirmación masiva** (UC-76) elige un día y una lista de empleados —con «Seleccionar todos»—, pide motivo obligatorio y ofrece «Reemplazar confirmaciones existentes»; confirma la jornada programada sin la excepción del día en una sola operación y muestra confirmados, salteados sin jornada y salteados por ya confirmados. La **importación** (UC-102) busca los feriados del año actual o el siguiente y previsualiza una tabla (fecha DD/MM/YYYY, nombre, tipo; lo ya cargado deshabilitado como «Ya cargado» y lo nuevo seleccionado por defecto), con los avisos de la fuente, para importar solo los elegidos; si la fuente falla avisa «No se pudo consultar la fuente de feriados; podés cargarlos manualmente.» La pantalla aclara que la fuente es comunitaria (argentinadatos.com) y que conviene revisar trasladables y puentes.
- **Feriados trabajados en el borrador (TK-68, ampliado TK-103).** Administración y RRHH con acceso al borrador pueden revisar las confirmaciones con empleado, fecha, feriado y minutos de esa fecha. El listado es informativo, sin importes propios: el pago entra como detalle separado de la línea al generar (RN-LIQ-55) y se ve en el desglose de la línea y en la hoja «Días especiales» del Excel. No se muestra en planillas enviadas ni pagadas.
- **Recargos de horas (UC-43).** Configuración por empresa y tipo de día —hábil, sábado, domingo, feriado— con tasa en porcentaje, vigencia desde DD/MM/YYYY y motivo; las fechas se ingresan como `DD/MM/YYYY` y hoy solo se ofrece el recargo vigente. La pantalla advierte que los valores iniciales del art. 201 están sujetos a validación del contador. Requiere `conceptos:administrar`; la propuesta solo necesita `horas:cargar` para consultarlos.
- **Porcentajes de pago de días especiales (UC-101, TK-103).** Sección propia en **Conceptos y tasas** (`/liquidacion/conceptos#porcentajes-dias-especiales`), con `conceptos:administrar`, junto al presentismo y con el mismo estilo (no existe pantalla de recargos de horas en la interfaz). Una fila por caso con nombre claro —**Feriado trabajado (adicional)**, **Feriado no trabajado (modalidad horaria)**, **Día no laborable trabajado (adicional)** y **Día no laborable no trabajado con pago**—, porcentaje vigente, vigente desde DD/MM/YYYY e historial. El formulario de nueva vigencia pide caso, porcentaje en % (0–200 %, hasta tres decimales; internamente en milésimas), vigente desde DD/MM/YYYY y motivo, con errores junto a cada campo. La sección advierte «Los valores iniciales (art. 166 y 167 LCT) deben ser validados por el contador».
- **Conceptos y tasas (M4.1, `/liquidacion/conceptos`).** Listado con búsqueda y filtros por tipo, etapa de aplicación y estado. Cada fila muestra código, nombre, tipo, etapa, forma y valor vigente; el detalle muestra vigencias y ofrece **Nueva tasa**. **Nuevo concepto** pide código único, nombre, tipo, sentido cuando corresponda, alcance por empleado o por categoría, etapa (bruto/neto), base, forma fija o porcentual, vigencia y orden de aplicación, con errores junto a cada campo y confirmación. El alta no aplica el concepto a nadie hasta asignarlo.
- **Presentismo (M4.2, revisado en TK-67).** Por categoría y vigencia —accesible desde el detalle de la categoría y desde esta pantalla—: monto fijo o porcentaje sobre salario básico/bruto, efecto ante las faltas injustificadas (pérdida total o prorrateo por días u horas) y un ejemplo de cálculo antes de guardar. Las vigencias anteriores a TK-67 conservan su criterio sin reescribirse. La revisión y decisión por empleado viven en el borrador de la planilla (sección 6.9).

### 6.11 Administración

- **Empresa.** Los datos comerciales y el logo de la única empresa, en una pantalla propia del grupo Administración. Formulario de una columna con nombre (obligatorio), nombre de fantasía, razón social y CUIT, terminado en **Guardar** y **Cancelar**; debajo, el logo con vista previa, carga o reemplazo y quitado con confirmación. Si todavía no hay empresa, la misma pantalla da el alta y lo dice: con esos datos se habilitan los legajos.
- **Unidades de negocio.** Listado con código, nombre, cantidad de empleados activos y estado. Búsqueda por código o nombre, y filtro por estado. Acciones: editar el nombre y desactivar con confirmación. La edición y el alta son pantallas propias con **Guardar** y **Cancelar**.
- **Usuarios.** Tabla con avatar, nombre, correo, perfil, alcance, estado, último acceso y doble factor («Activo» o «Sin activar», UC-71). Búsqueda por nombre o correo, filtros por perfil y estado. Acciones: invitar, modificar, activar o desactivar (solo Admin), restablecer contraseña (Admin y RRHH, UC-60) y **Restablecer doble factor** con confirmación cuando la persona lo tiene activo (Admin y RRHH, UC-71): explica que la persona deberá activar de nuevo su app y que sus dispositivos recordados dejan de servir. Al elegir el perfil Jefe de unidad, el formulario exige al menos una unidad. "Invitar usuario" y "Editar perfil y alcance" son pantallas propias con **Guardar** y **Cancelar**; activar o desactivar pide confirmación. Restablecer contraseña pide confirmación explicando que la contraseña es global y que el enlace se muestra una sola vez para compartirlo con la persona.

### 6.12 Autogestión

El empleado entra por un menú corto y ve solo lo suyo:

| Pantalla | Contenido |
|---|---|
| Mi legajo | Sus datos de contacto, editables. Sus documentos |
| Mis faltas | Sus faltas. Justificar y adjuntar certificados |
| Mis vacaciones | Saldos, solicitudes, nueva solicitud y cancelación |
| Mis recibos | Sus líneas de planillas pagadas, con el desglose de conceptos |
| Mi perfil | Nombre, correo y cierre de sesión |
| Seguridad (`/miperfil/seguridad`) | Doble factor propio: activarlo con el QR de la app y los códigos de respaldo, regenerarlos, ver y revocar los dispositivos recordados y desactivarlo (UC-65, UC-68 a UC-70) |

### 6.14 Plataforma y elección de empresa (TK-39)

- **Elección de empresa (`/empresas`).** Sin el layout de empresa. Lista las empresas con membresía activa (nombre, perfil en esa empresa) para entrar, y las invitaciones pendientes con **Aceptar** y **Rechazar** (UC-58), mostrando quién invitó y con qué perfil. Con una sola membresía activa y sin pendientes no se muestra: se entra directo. Sin membresías, el estado «Todavía no tenés acceso a ninguna empresa» con cómo pedirlo.
- **Plataforma (`/plataforma`, solo super admin).** Panel mínimo, fuera del menú de empresa: tarjetas con totales (empresas, usuarios distintos, membresías activas) y una tabla por empresa —nombre, estado (activa/suspendida), usuarios activos, empleados y último acceso— sin datos de negocio ni nombres de personas. Acciones: **Nueva empresa** (`/plataforma/empresas/nueva`: nombre de la empresa y primer administrador), **Suspender**/**Reactivar** con confirmación. Una empresa sin primer administrador (invitación fallida o pendiente) lo muestra en su fila y ofrece reenviar o cancelar la invitación.
- **Empresa suspendida.** Si la empresa activa se suspende, la siguiente pantalla vuelve a `/empresas` con el aviso «Esta empresa está suspendida» sobre esa tarjeta, sin perder el acceso a las demás.
- **Usuarios de plataforma (`/plataforma/usuarios`, solo super admin, TK-43).** Tabla con empresa, usuario (avatar, nombre y correo), perfil, unidades, estado, último acceso y doble factor («Activo» o «Sin activar», UC-72). Filtros: empresa, búsqueda por nombre o correo, perfil y estado; sin resultados, mensaje con «Limpiar filtros». Acciones por fila: **Editar** (pantalla propia con nombre, apellido, perfil y unidades de esa membresía, **Guardar** y **Cancelar**), **Activar** o **Desactivar** con confirmación, **Restablecer contraseña** (UC-64, reutiliza el diálogo de UC-60: el enlace se muestra una sola vez) y **Cancelar invitación** solo si la membresía está pendiente, y **Restablecer doble factor** con confirmación cuando la persona lo tiene activo (UC-72), con el mismo texto que en la empresa. El perfil Jefe de unidad exige al menos una unidad de esa empresa. La propia seguridad del super admin vive en **Seguridad** (`/plataforma/seguridad`), con el mismo contenido que en Mi perfil.

### 6.13 Acceso y páginas de estado

- **Acceso.** Dos paneles: a la izquierda `dark` con una ilustración propia en SVG (barras y una línea en pasteles); a la derecha, la tarjeta con correo, contraseña y errores bajo el campo. Debajo del formulario, el enlace «¿Olvidaste tu contraseña?» lleva a la pantalla propia de recuperación (UC-59): pide solo el correo y responde siempre con el mismo aviso genérico, exista o no la cuenta (RN-AUT-16). Incluye la pantalla de aceptar una invitación y crear la contraseña, y la de restablecer la contraseña desde un enlace (`/auth/aceptar?type=recovery`, UC-59/UC-60), con textos según el motivo del enlace.
- **Verificación del doble factor (`/login/verificar`).** Pantalla propia, con el mismo aspecto que el acceso: pide el código de seis dígitos de la app autenticadora, la casilla «Recordar este dispositivo por 30 días» y el enlace «Usar un código de respaldo», que cambia el campo al código de respaldo (UC-66, UC-67). Sin jerga técnica: nunca «TOTP» ni «aal». Con la sesión pendiente, los layouts mandan acá y ninguna otra pantalla es accesible hasta verificar o cerrar sesión (RN-AUT-22).
- **Seguridad en Mi perfil (`/miperfil/seguridad`; el super admin, `/plataforma/seguridad`).** Una columna con tarjetas: estado del doble factor; si no está activo, activar con el QR, el secreto para cargarlo a mano y la confirmación con el primer código (UC-65); los 10 códigos de respaldo se muestran **una sola vez** al activar o al regenerarlos, con el aviso de guardarlos en un lugar seguro (UC-65, UC-68); dispositivos recordados con nombre, creación, vencimiento y último uso, y revocar con confirmación (UC-69); y desactivar con confirmación, explicando que vuelve a pedir solo la contraseña (UC-70).
- **Sin permiso.** Ícono `lock`, explicación de a quién pedir acceso y enlace al Inicio. Nunca un error genérico.
- **No encontrado.** Ícono `file-question` y enlace al Inicio.

## 7. Estados de pantalla

Toda pantalla contempla los mismos estados.

| Estado | Cómo se ve |
|---|---|
| Cargando | Esqueleto con la forma del contenido real. Nunca un giro solo |
| Vacío | Ícono, título, texto y una acción. "Todavía no hay empleados" con el botón "Crear el primero" |
| Sin resultados de búsqueda o filtro | Texto que repite el filtro y un botón "Limpiar filtros" |
| Error | Texto con el identificador del error y botón "Reintentar" |
| Sin permiso | Sección 6.13 |
| Guardando | Botón en estado cargando; los demás campos se bloquean |

Los estados vacíos de formularios dependientes explican el paso anterior: "Para generar la planilla cargá primero las horas de marzo" enlaza a Horas.

## 8. Responsive

| Tamaño | Barra lateral | Indicadores | Gráficos | Tablas | Formularios |
|---|---|---|---|---|---|
| Móvil, hasta 767 px | Cajón que se abre desde el botón de menú | Una columna | Un por fila, altura reducida | Lista de tarjetas | Una columna |
| Tableta, 768 a 1023 px | Contraída, o cajón | Dos columnas | Dos por fila | Tabla con columnas principales | Dos columnas |
| Portátil, 1024 a 1279 px | Desplegada | Tres o cuatro | Dos por fila | Completa | Dos columnas |
| Escritorio, 1280 px o más | Desplegada | Cuatro o cinco | Dos o tres por fila | Completa, con desglose | Dos columnas |

Cada tabla declara cuáles son sus columnas principales para tamaños chicos. La barra de filtros se vuelve un botón "Filtros" con el conteo de activos. Las acciones primarias se fijan al pie.

## 9. Accesibilidad

WCAG 2.2 AA. Puntos concretos de este diseño:

- **Contraste.** Todos los textos superan 4,5:1 y los bordes de controles 3:1 (sección 4.1).
- **Nunca solo color.** Cada estado lleva ícono y texto.
- **Foco visible.** Anillo púrpura de 2 px con separación. El elemento con foco no queda tapado por la barra fija.
- **Teclado.** Diálogos atrapan el foco y lo devuelven. Los menús se recorren con flechas.
- **Formularios.** Etiqueta visible en cada campo. El error se anuncia y se asocia al campo.
- **Tamaño de objetivo.** Mínimo 24 por 24 px. En móvil, 44 px.
- **Tablas.** Encabezados asociados a las celdas. Las cifras se alinean a la derecha y se anuncian con su unidad.
- **Avisos.** Se anuncian en una región en vivo, sin interrumpir.
- **Movimiento.** Se respeta la preferencia de reducirlo.
- **Idioma.** `lang="es-AR"` en el documento.

## 10. Datos de demostración

Para diseñar y probar con datos realistas antes de que exista la base:

- Tres unidades de negocio, cinco categorías (tres mensuales y dos horarias) y catorce empleados con nombres inventados, con altas y bajas a lo largo de un año.
- Dos o tres cambios de precio por categoría, en meses distintos, para que las líneas de tiempo y los avisos retroactivos tengan qué mostrar.
- Doce meses de planillas pagadas, generadas con el mismo cálculo del sistema. Así los indicadores cuadran entre sí.
- Faltas en todos los estados, sanciones en los cuatro niveles y solicitudes de vacaciones en cada estado.
- Un usuario de cada perfil, con su alcance.

Los datos viven separados de los componentes, para reemplazarlos por los reales sin tocar la interfaz. Ninguna pantalla muestra una función que no exista.

## 11. Temas y configuración

- Todos los colores pasan por tokens con nombre por función (`surface`, `text-2`, `state-pending`). Ningún componente usa un valor directo.
- Tema claro por defecto. El tema oscuro se deja preparado: al ser los tokens semánticos, alcanza con redefinirlos.
- Se deja preparado, sin desarrollar: densidad visual, personalización de colores e idioma de la interfaz.

## 12. Trazabilidad con el prompt

| Sección del prompt | Tratamiento |
|---|---|
| 1 y 2. Rol, objetivo y dirección | Aplicado. Analítica como dirección principal |
| 3. Colores | Aplicado con seis valores corregidos y tres agregados (`border-control`, `text-disabled`, púrpura de texto) |
| 4. Tipografía | Aplicado. Mínimo de 12 px en lugar de 11 px |
| 5. Iconografía SVG | Aplicado. Lucide en su variante para React |
| 6. Layout | Aplicado sin selector de organización. Notificaciones para la fase 7 |
| 7. Tarjetas analíticas | Aplicado. Regla de una fila de pasteles por pantalla |
| 8. Dashboard | Aplicado a Inicio e Indicadores. Sin embudo de contratación ni compromiso |
| 9. Empleados | Aplicado. Sin evaluaciones ni objetivos |
| 10, 13, 14 y 15. Reclutamiento, organigrama, desempeño, capacitaciones | Fuera del alcance de esta versión |
| 11. Vacaciones y ausencias | Aplicado a Vacaciones y a Faltas |
| 12. Asistencia | Fuera del alcance. El sistema no registra fichaje |
| 16. Reportes | Aplicado a los indicadores que definen los datos |
| 17. Componentes | Aplicado. Cinco quedan para más adelante |
| 18 a 24. Botones, tablas, formularios, responsive, movimiento, estados, accesibilidad | Aplicado |
| 25. Tecnologías | Adaptado: Next.js con React en lugar de Angular. Misma separación por capas de `01-arquitectura.md` |
| 26 y 27. Datos de demostración y navegación | Aplicado |
| 28. Temas | Claro implementado. Oscuro y configuración preparados |
| 29 a 32. Calidad, metodología, criterios, cierre | Aplicado en la sección 13 |

## 13. Cómo se valida el diseño

Criterios de aceptación, medibles:

1. Ningún valor de color fuera de los tokens.
2. Ningún ícono que no sea SVG de Lucide.
3. Medición automática de contraste sin errores AA en las pantallas principales.
4. Navegación completa con teclado en Empleados, Legajo, Faltas, Vacaciones y Planilla.
5. Las cinco pantallas anteriores revisadas en móvil, tableta, portátil y escritorio.
6. Cada pantalla con sus estados de carga, vacío, error y sin permiso.
7. Los datos de demostración dan indicadores que coinciden con las planillas de las que salen.

**Orden de trabajo con el diseño.** Sigue las fases de `01-arquitectura.md`:

| Fase | Diseño |
|---|---|
| 0 | Tokens, tipografía, iconografía y componentes base |
| 1 | Barra lateral, encabezado, acceso y páginas de estado |
| 2 | Empleados, Legajo y Categorías |
| 3 y 4 | Faltas, Sanciones y Vacaciones, con el calendario |
| 5 | Planilla, Horas y Conceptos |
| 6 | Tarjetas de indicador, gráficos, Inicio e Indicadores |
| 7 | Revisión responsive y de accesibilidad completa |
