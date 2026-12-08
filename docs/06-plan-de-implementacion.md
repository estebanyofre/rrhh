# Plan de implementación

Plan para construir el sistema, ticket por ticket. Sale de [`01-arquitectura.md`](01-arquitectura.md) (sección 24), y respeta las reglas de [`02-diseno-entidades.md`](02-diseno-entidades.md) y el diseño de [`05-diseno-de-interfaz.md`](05-diseno-de-interfaz.md).

## 1. Cómo leer el plan

- **Hito:** un punto donde se te muestra algo funcionando y se pide tu OK para seguir.
- **Ticket:** un recorrido completo de punta a punta (base, casos de uso, pantalla y tests). Terminado, se puede probar solo. No hay tickets de "una sola capa".
- **Depende de:** los tickets que tienen que estar terminados antes.
- **Tamaño:** relativo, para ordenar el trabajo. Chico, medio o grande. No es un plazo.
- **Criterios de aceptación:** se verifican uno por uno antes de dar el ticket por terminado.

## 2. Qué revisar y decidir antes de iniciar

Marcá lo que ya está. Lo que falte lo resolvemos antes del primer ticket.

- [ ] **Las seis decisiones de arquitectura** (`adr/0001` a `0006`). Están en estado `proposed`; al aprobarlas pasan a `accepted`.
- [ ] **La paleta ajustada y el Inicio** de `05-diseno-de-interfaz.md`.
- [ ] **El hosting.** El plan asume Vercel. Si es otro, se cambia antes del Hito 1.
- [ ] **`docs/systemdesign.md`.** Está dado de baja del repositorio desde el commit `5bc5c14`. Tres documentos lo citan. Hay que restituirlo o quitar las citas.
- [ ] **Los seis valores por defecto** asumidos en el diseño: Drizzle, planilla con aportes y contribuciones, cinco perfiles, categorías compartidas, horas cargadas por RRHH, y vacaciones de 14, 21, 28 y 35 días.
- [ ] **El inicio de sesión:** correo y contraseña.

No bloquean el inicio, pero sí el uso real:

- Las tasas de aportes y contribuciones, a validar con el contador antes del Hito 5.
- Las reglas de vacaciones, a validar con el convenio antes del Hito 4.

## 3. Cómo se trabaja cada ticket

1. Se toma el próximo ticket cuyas dependencias estén terminadas.
2. Se escribe primero el test, con el código de la regla en el nombre, y se lo ve fallar.
3. Se implementa lo mínimo para que pase, y se refactoriza en verde.
4. Corren lint, tipos, tests unitarios, tests de integración y build.
5. Se actualizan los documentos que el ticket toque, en el mismo commit.
6. Se hace una revisión con el skill `code-review` y se publica el cambio.

Dónde se prueba cada cosa:

| Qué | Cómo |
|---|---|
| Reglas de negocio | Tests unitarios, sin base de datos |
| Casos de uso | Tests con repositorios en memoria |
| Repositorios, restricciones y RLS | Tests contra Supabase local, con el rol `rrhh_app` |
| Recorridos críticos | Un recorrido de punta a punta con Playwright |

Cada hito agrega sus datos de demostración al seed, para que las pantallas se diseñen con datos reales desde el inicio.

## 4. Hitos y tickets

### Hito 0 · Esqueleto

**Demo:** el pipeline de integración continua en verde, y una página que lista las unidades de negocio leídas de la base local a través de todas las capas.

#### T0.1 · Andamio del proyecto

**Hace posible:** tener la aplicación de Next.js dentro del repositorio, con su configuración y sus comandos.
**Depende de:** nada. **Tamaño:** medio. **Cubre:** secciones 6, 7, 19 y 20 de la arquitectura.

- [ ] Next.js con App Router y TypeScript estricto, creado dentro del repositorio sin pisar `docs/`.
- [ ] Tailwind, primitivas de shadcn/ui, tipografía Inter y los tokens de color del diseño (sección 4.1), como variables CSS.
- [ ] Vitest y Testing Library configurados.
- [ ] Scripts de lint, tipos, tests, build y ejecución local, registrados en «Comandos» de `AGENTS.md`.
- [ ] Un test de arquitectura que falla si `domain` o `application` importan de frameworks.
- [ ] Si `next dev` genera reglas para agentes, se conservan las de `AGENTS.md` y se agregan las nuevas al final.

#### T0.2 · Base de datos y migraciones

**Hace posible:** levantar Supabase en local y aplicar cambios de esquema de forma repetible.
**Depende de:** T0.1. **Tamaño:** medio. **Cubre:** secciones 1, 9, 10 y 11 del DER.

- [x] `supabase start` levanta el stack local con Docker.
- [x] Migraciones iniciales: extensiones, tipos enumerados, `empresas` y `unidades_negocio`.
- [x] Rol `rrhh_app` con sus permisos, la función genérica de auditoría y las funciones de apoyo de RLS en el esquema `private`.
- [x] RLS activa en las dos tablas, con políticas.
- [x] Unidad de trabajo que abre la transacción y fija `app.usuario_id`.
- [x] Prueba de concepto resuelta: cómo se generan y se nombran las migraciones desde Drizzle. El resultado se registra en el ADR 0002.

#### T0.3 · Lista de unidades de negocio

**Hace posible:** entrar a `/administracion/unidades` y ver las unidades que hay en la base.
**Depende de:** T0.2. **Tamaño:** chico. **Cubre:** primera aplicación de RN-AUT-03 y RN-AUT-04.

Es la bala trazadora: pasa por esquema, migración, repositorio, caso de uso, pantalla y las tres capas de test. Todos los tickets siguientes repiten este camino.

- [ ] Test unitario del caso de uso con repositorio en memoria.
- [ ] Test de integración del repositorio y de RLS con el rol `rrhh_app`.
- [ ] El test de integración verifica que ese rol no es superusuario, no tiene `BYPASSRLS` y no es dueño de tablas.
- [ ] Test de componente de la pantalla.
- [ ] La pantalla usa los tokens de diseño y se ve en móvil.

#### T0.4 · Integración continua

**Hace posible:** que cada push verifique todo solo.
**Depende de:** T0.3. **Tamaño:** chico.

- [ ] En cada push: lint, tipos, tests unitarios, Supabase local con migraciones, tests de integración y build.
- [ ] El pipeline falla si un test falla, y queda registrado en el pull request.

### Hito 1 · Acceso y primera publicación

**Demo:** el sitio publicado con su URL, inicio de sesión real contra Supabase, y usuarios y unidades de negocio gestionables.

#### T1.1 · Layout e inicio de sesión

**Hace posible:** entrar con correo y contraseña y ver el esqueleto de la aplicación.
**Depende de:** T0.4. **Tamaño:** medio. **Cubre:** UC-01 · RN-AUT-01 a 04.

- [ ] `/login` con estados de carga, error y acceso por invitación.
- [ ] Barra lateral, encabezado y navegación, con las entradas filtradas por permisos (sección 5.2 del diseño).
- [ ] Cada petición carga el usuario, su perfil, sus permisos y su alcance.
- [ ] `RN-AUT-02`: un usuario inactivo es rechazado aunque tenga la sesión abierta.
- [ ] `RN-AUT-03` y `RN-AUT-04`: sin permiso o fuera de alcance, `AUT-SIN-PERMISO` o `AUT-FUERA-DE-ALCANCE`, antes de leer datos.
- [ ] Páginas de "sin permiso" y "no encontrado".
- [ ] Seed: un usuario de cada perfil.

#### T1.2 · Usuarios

**Hace posible:** invitar usuarios, asignarles perfil y alcance, y desactivarlos.
**Depende de:** T1.1. **Tamaño:** medio. **Cubre:** UC-02, UC-03, UC-04 · RN-AUT-05, 06, 07.

- [ ] Invitar crea el usuario en Supabase Auth y su fila en `usuarios`.
- [ ] `RN-AUT-06`: RRHH no puede asignar `ADMIN`; recibe `AUT-PERMISO-INSUFICIENTE`.
- [ ] `RN-AUT-05`: un jefe de unidad queda siempre con al menos una unidad.
- [ ] Desactivar no borra nada, y el usuario deja de entrar.

#### T1.3 · Gestionar unidades de negocio

**Hace posible:** crear, editar y desactivar unidades.
**Depende de:** T0.3 y T1.1. **Tamaño:** chico. **Cubre:** UC-05 · RN-ORG-01 a 05.

- [ ] `RN-ORG-01`: código duplicado dentro de la empresa, rechazado.
- [ ] `RN-ORG-02`: desactivar, en lugar de borrar.
- [ ] `RN-ORG-03`: no se desactiva una unidad con empleados. La validación se escribe acá y su test se agrega cuando existan empleados (Hito 2).

#### T1.4 · Primera publicación

**Hace posible:** entrar al sistema desde internet.
**Depende de:** T1.3. **Tamaño:** medio. **Lo que hacés vos:** iniciar sesión en Supabase y en Vercel, crear el proyecto en Supabase e importar el repositorio en el hosting.

- [ ] Proyecto en Supabase, y migraciones aplicadas con `supabase db push`.
- [ ] Repositorio importado en el hosting, con las variables de entorno de la sección 21 de la arquitectura.
- [ ] Un script de arranque, que se ejecuta una vez, crea el primer usuario `ADMIN`.
- [ ] Cada push a `main` se publica solo, y cada pull request tiene su propia dirección de prueba.
- [ ] Se entra con ese usuario desde la URL publicada.

### Hito 2 · Personal y categorías

**Demo:** categorías con su historial de precios, y legajos con su historia de unidad y de categoría.

#### T2.1 · Categorías con su primer precio

**Hace posible:** crear una categoría indicando modalidad e importe inicial, y verla en el listado.
**Depende de:** T1.3. **Tamaño:** medio. **Cubre:** UC-10 · RN-CAT-01, 02, 05, 06, 09.

- [ ] Migraciones de `categorias`, `categoria_precios` y `formas_pago`, con la carga inicial de las tres formas de pago.
- [ ] Índice único del precio vigente y restricción contra solapamientos.
- [ ] Trigger que impide modificar un precio cerrado.
- [ ] `RN-CAT-01` y `RN-CAT-06`: código duplicado e importe no positivo, rechazados.
- [ ] `RN-CAT-09`: no se desactiva una categoría con empleados. La validación se escribe acá y su test se agrega en T2.3.

#### T2.2 · Cambiar el precio de una categoría

**Hace posible:** cargar un nuevo importe y ver el historial como línea de tiempo.
**Depende de:** T2.1. **Tamaño:** medio. **Cubre:** UC-11 · RN-CAT-03, 04, 07, 08.

- [ ] `RN-CAT-03`: la fecha tiene que ser el primer día de un mes.
- [ ] `RN-CAT-04`: el nuevo precio empieza después del vigente, y el vigente termina el día anterior, en la misma transacción.
- [ ] `RN-CAT-07`: corregir o borrar un precio usado por una planilla devuelve `CAT-PRECIO-EN-USO`. Su test completo se agrega en T5.4.
- [ ] `RN-CAT-08`: aviso de cambio retroactivo. Se habilita en T5.7, cuando existe el último período pagado.

#### T2.3 · Crear empleado

**Hace posible:** dar de alta un legajo con su unidad y su categoría desde el primer día.
**Depende de:** T2.2. **Tamaño:** grande. **Cubre:** UC-06 · RN-EMP-01 a 05, 10.

- [ ] Migraciones de `empleados`, `empleado_unidad_negocio` y `empleado_categorias`, con sus restricciones de unicidad y solapamiento.
- [ ] Empleado y sus dos asignaciones iniciales en una sola transacción.
- [ ] `RN-EMP-02`: DNI duplicado devuelve `EMP-DNI-DUPLICADO`.
- [ ] `RN-EMP-05`: siempre hay una sola asignación vigente de unidad y una sola de categoría.
- [ ] `RN-EMP-10`: DNI, CUIL, CUIT y CBU con su cantidad de dígitos.
- [ ] El formulario se divide en secciones y se ve en una columna en móvil.

#### T2.4 · Listado y legajo

**Hace posible:** buscar empleados y ver la ficha de uno.
**Depende de:** T2.3. **Tamaño:** grande. **Cubre:** UC-13 · RN-AUT-04, 08.

- [ ] Búsqueda por nombre, legajo y DNI, con filtros por unidad, categoría y estado.
- [ ] Vista de tabla y vista de tarjetas.
- [ ] Ficha con sus pestañas y su historia reciente.
- [ ] Un jefe de unidad ve solo los empleados de sus unidades; un empleado, solo su legajo. Verificado en el caso de uso y en RLS.
- [ ] Test de `RN-CAT-09` y de `RN-ORG-03` ahora que existen empleados.

#### T2.5 · Historia del legajo

**Hace posible:** editar datos, cambiar de unidad o de categoría, y registrar la baja.
**Depende de:** T2.4. **Tamaño:** medio. **Cubre:** UC-07, UC-08, UC-09, UC-12 · RN-EMP-06 a 09, 11, 12.

- [ ] `RN-EMP-06` y `RN-EMP-07`: cambiar de unidad o de categoría cierra la asignación anterior y abre una nueva.
- [ ] `RN-EMP-08`: la baja cierra las asignaciones en la fecha de egreso.
- [ ] `RN-EMP-12`: con baja, no se le registran faltas ni sanciones posteriores. Su test se completa en el Hito 3.
- [ ] La pestaña "Historia" muestra la línea de tiempo completa.
- [ ] Al registrar la baja se calcula el saldo de vacaciones. Se conecta en T4.2.

#### T2.6 · Documentos del legajo

**Hace posible:** adjuntar documentos a un legajo y descargarlos.
**Depende de:** T2.4. **Tamaño:** medio. **Cubre:** UC-14 · sección 14 de la arquitectura.

- [ ] Bucket privado `legajo-documentos` y subida con validación de tipo y tamaño.
- [ ] Si la transacción falla, el archivo subido se borra.
- [ ] Descarga por enlace firmado, generado en el servidor.

#### T2.7 · Invitar un empleado a la autogestión

**Hace posible:** que un empleado tenga usuario y vea solo lo suyo.
**Depende de:** T1.2 y T2.4. **Tamaño:** chico. **Cubre:** UC-15 · RN-AUT-08, 09.

- [ ] Un legajo se vincula a lo sumo a un usuario.
- [ ] El menú del empleado es el corto, sin grupos.
- [ ] `RN-AUT-08`: un jefe que también es empleado accede a sus propios datos con los permisos de `EMPLEADO`. El caso de los recibos se verifica en T5.8.

### Hito 3 · Disciplina

**Demo:** una falta registrada, justificada con un certificado y aprobada; y una sanción vigente con su vencimiento.

#### T3.1 · Tipos de falta y niveles de sanción

**Hace posible:** ajustar los dos catálogos.
**Depende de:** T2.4. **Tamaño:** chico. **Cubre:** UC-16 · RN-SAN-08.

- [ ] Carga inicial de los catálogos propuestos.
- [ ] `RN-SAN-08`: un nivel en uso no se borra; se desactiva.

#### T3.2 · Registrar falta

**Hace posible:** registrar una falta y verla en la lista y en el calendario.
**Depende de:** T3.1. **Tamaño:** medio. **Cubre:** UC-17 · RN-FAL-01 a 03.

- [ ] `RN-FAL-01`: rango de fechas válido y no futuro.
- [ ] `RN-FAL-03`: dos faltas del mismo empleado no se superponen, también a nivel de la base.
- [ ] Un jefe registra solo en su unidad.
- [ ] Vista de calendario mensual.

#### T3.3 · Justificar con certificado

**Hace posible:** que el empleado presente la justificación de su falta y adjunte el certificado.
**Depende de:** T3.2. **Tamaño:** medio. **Cubre:** UC-18 · RN-FAL-05, 08.

- [ ] `RN-FAL-05`: la justificación exige el texto y, si el tipo lo pide, un certificado.
- [ ] `RN-FAL-08`: un empleado solo justifica faltas propias y no cambia tipo ni fechas.
- [ ] El certificado se previsualiza y se descarga.

#### T3.4 · Revisar la justificación

**Hace posible:** aprobar o rechazar una justificación.
**Depende de:** T3.3. **Tamaño:** medio. **Cubre:** UC-19 · RN-FAL-06, 07, 10.

- [ ] `RN-FAL-07`: rechazar exige motivo; una falta rechazada acepta nueva justificación; una justificada no cambia.
- [ ] La base rechaza un cambio de estado que no esté en el diagrama.
- [ ] Borrar una falta mientras su período no esté pagado. La verificación del período se completa en T5.7.

#### T3.5 · Sanciones

**Hace posible:** registrar una sanción, verla y anularla.
**Depende de:** T3.1. **Tamaño:** medio. **Cubre:** UC-20, UC-21 · RN-SAN-01 a 07.

- [ ] `RN-SAN-03`: el vencimiento se calcula al crear y no cambia.
- [ ] `RN-SAN-04`: "vencida" se calcula por fecha y no se guarda.
- [ ] `RN-SAN-05`: anular exige motivo, lo hace solo RRHH y no se puede deshacer.
- [ ] `RN-SAN-06`: un jefe sanciona solo a empleados de sus unidades.
- [ ] Las pestañas "Faltas" y "Sanciones" del legajo muestran lo de ese empleado.

### Hito 4 · Vacaciones

**Demo:** un empleado pide vacaciones, su jefe las aprueba, y el calendario muestra quién está ausente.

#### T4.1 · Escala y cálculo de días

**Hace posible:** editar la escala y calcular los días que corresponden.
**Depende de:** T2.4. **Tamaño:** medio. **Cubre:** UC-22 · RN-VAC-01 a 04.

- [ ] `RN-VAC-01`: la escala no se solapa, a nivel de la base.
- [ ] `RN-VAC-02` a `RN-VAC-04`: cálculo puro con tests de tabla (año completo, año parcial, cambio de antigüedad).

#### T4.2 · Saldos

**Hace posible:** calcular y ver los saldos de un período.
**Depende de:** T4.1. **Tamaño:** medio. **Cubre:** UC-23 · RN-VAC-12.

- [ ] Un saldo por empleado y período, con barra de progreso.
- [ ] `RN-VAC-12`: un saldo con solicitudes aprobadas no se recalcula.
- [ ] Al registrar una baja se calcula el saldo del período en curso.

#### T4.3 · Solicitar vacaciones

**Hace posible:** que un empleado pida días y vea cuántos le quedan.
**Depende de:** T4.2. **Tamaño:** medio. **Cubre:** UC-24 · RN-VAC-05 a 07.

- [ ] `RN-VAC-05`: solo se piden días de un período que ya se puede usar.
- [ ] `RN-VAC-06` y `RN-VAC-07`: al menos un día, y los días son los corridos entre las fechas.
- [ ] El contador en vivo y el botón deshabilitado si el saldo no alcanza.

#### T4.4 · Aprobar, rechazar y cancelar

**Hace posible:** resolver una solicitud y cancelarla.
**Depende de:** T4.3. **Tamaño:** medio. **Cubre:** UC-25, UC-26 · RN-VAC-08 a 11.

- [ ] `RN-VAC-08`: no se aprueba si los días superan el saldo, con el saldo bloqueado durante la verificación.
- [ ] `RN-VAC-09`: dos aprobadas del mismo empleado no se superponen.
- [ ] `RN-VAC-11`: el empleado cancela solo antes del inicio; RRHH, siempre. Los días vuelven al saldo.

#### T4.5 · Calendario

**Hace posible:** ver en un mes quién está de vacaciones.
**Depende de:** T4.4. **Tamaño:** medio. **Cubre:** UC-27.

- [ ] Vista mensual con filtros por unidad.
- [ ] Franja con la cantidad de personas ausentes por día.

### Hito 5 · Liquidación

**Demo:** la planilla de un mes generada, revisada, enviada a Finanzas, exportada a Excel y cerrada como pagada.

#### T5.1 · Conceptos y tasas

**Hace posible:** cargar aportes y contribuciones con sus tasas y su historial.
**Depende de:** T2.4. **Tamaño:** medio. **Cubre:** UC-28 · RN-LIQ-04, 05.

- [ ] Carga inicial de los conceptos, sin tasas.
- [ ] `RN-LIQ-04`: una sola tasa vigente por concepto, sin solapamientos, y la cerrada no se modifica.
- [ ] `RN-LIQ-05`: aviso de tasa retroactiva. Se habilita en T5.7.

#### T5.2 · Horas trabajadas

**Hace posible:** cargar las horas del período de los empleados por hora.
**Depende de:** T2.4. **Tamaño:** chico. **Cubre:** UC-29 · RN-LIQ-03.

- [ ] Una carga por empleado y período.
- [ ] Un jefe carga solo su unidad.

#### T5.3 · Motor de cálculo

**Hace posible:** calcular una línea de planilla a partir de los datos del empleado.
**Depende de:** T5.1 y T5.2. **Tamaño:** grande. **Cubre:** RN-LIQ-06 a 20.

Es la única pieza sin pantalla: una función pura con tests de tabla.

- [ ] Un caso por cada regla, del mensual completo al horario con faltas.
- [ ] Los totales son siempre la suma de los rubros ya redondeados.
- [ ] Nada se calcula sobre la parte monotributista.
- [ ] Cada condición de bloqueo y de advertencia tiene su caso.

#### T5.4 · Generar la planilla

**Hace posible:** generar la planilla de un período y revisarla.
**Depende de:** T5.3 y T3.4. **Tamaño:** grande. **Cubre:** UC-30 · RN-LIQ-01, 07, 08, 19 a 22.

- [ ] Una planilla por período.
- [ ] Entra todo empleado con al menos un día activo, con la categoría y el precio del primer día trabajado.
- [ ] Cada línea congela sus datos y apunta a la versión del precio usada.
- [ ] La base impide escribir líneas de una planilla que no está en borrador.
- [ ] La pantalla muestra los pasos de estado, los totales, la barra de alertas y la tabla con su desglose.
- [ ] Tests que quedaron pendientes: `RN-CAT-07` con un precio usado, y las faltas pendientes de revisión como bloqueo.

#### T5.5 · Ajustes y forma de pago por línea

**Hace posible:** corregir una línea a mano antes de enviar.
**Depende de:** T5.4. **Tamaño:** medio. **Cubre:** UC-31 · RN-LIQ-08, 15.

- [ ] Un ajuste suma o resta un importe fijo, solo a la parte en relación de dependencia.
- [ ] Recalcular conserva los ajustes.
- [ ] Cambiar la forma de pago de una línea recalcula sus partes.

#### T5.6 · Enviar, devolver y exportar

**Hace posible:** mandar la planilla a Finanzas, devolverla y llevarla a Excel.
**Depende de:** T5.5. **Tamaño:** medio. **Cubre:** UC-32, UC-33, UC-35 · RN-LIQ-23, 24.

- [ ] `RN-LIQ-23`: no se envía con líneas bloqueadas, y el botón dice cuántas hay.
- [ ] `RN-LIQ-24`: enviada es de solo lectura; devolver exige motivo.
- [ ] Excel con una hoja por unidad, los totales y la lista de pago.

#### T5.7 · Confirmar pago

**Hace posible:** cerrar una planilla como pagada.
**Depende de:** T5.6. **Tamaño:** medio. **Cubre:** UC-34 · RN-LIQ-25 · cierra RN-CAT-08, RN-LIQ-05, RN-FAL-09.

- [ ] `RN-LIQ-25`: la base rechaza cualquier cambio sobre una planilla pagada.
- [ ] Aviso de cambio retroactivo de precio y de tasa sobre un período pagado.
- [ ] Las faltas de un período pagado no se modifican ni se borran.
- [ ] La confirmación explica que no se puede deshacer.

#### T5.8 · Mis recibos

**Hace posible:** que un empleado vea sus líneas de planillas pagadas.
**Depende de:** T5.7. **Tamaño:** chico. **Cubre:** UC-38.

- [ ] Solo las de planillas pagadas, y solo las propias, también en RLS.

### Hito 6 · Indicadores

**Demo:** el Inicio con tarjetas y pendientes, y la pantalla de Indicadores con filtros.

#### T6.1 · Vistas de indicadores

**Hace posible:** consultar los indicadores con una sola consulta por grupo.
**Depende de:** T5.7 y T4.5. **Tamaño:** medio. **Cubre:** sección 12 del DER · RN-KPI-01 a 03.

- [ ] Las cinco vistas, con `security_invoker`.
- [ ] Tests de integración: con los datos de demostración, cada indicador da el valor esperado.
- [ ] Un jefe obtiene solo su unidad.

#### T6.2 · Inicio

**Hace posible:** ver de un vistazo qué pasa y qué hay que hacer.
**Depende de:** T6.1. **Tamaño:** grande. **Cubre:** sección 6.1 del diseño.

- [ ] Tarjetas según los permisos del usuario, con tendencia y mini gráfico.
- [ ] "Pendientes de acción", cada ítem con su enlace.
- [ ] "Próximos".
- [ ] Versión personal para el empleado.

#### T6.3 · Pantalla de indicadores

**Hace posible:** filtrar por período y unidad y comparar.
**Depende de:** T6.1. **Tamaño:** grande. **Cubre:** UC-36 · RN-KPI-04, 05.

- [ ] Tres bloques, cada uno solo con su permiso.
- [ ] `RN-KPI-04`: los grupos chicos muestran "—" en los importes.
- [ ] Cada gráfico con su tabla de datos.

#### T6.4 · Exportar indicadores

**Hace posible:** llevarse los indicadores a CSV.
**Depende de:** T6.3. **Tamaño:** chico. **Cubre:** UC-37.

### Hito 7 · Cierre

**Demo:** el sistema revisado y listo para el uso real.

#### T7.1 · Revisión de diseño y accesibilidad

**Depende de:** T6.2 y T6.3. **Tamaño:** medio. **Cubre:** secciones 8, 9 y 13 del diseño.

- [ ] Los siete criterios de aceptación del diseño, verificados uno por uno.
- [ ] Cada pantalla revisada en móvil, tableta, portátil y escritorio.

#### T7.2 · Recibos en PDF y notificaciones

**Depende de:** T6.4. **Tamaño:** medio.

- [ ] Recibo descargable por línea.
- [ ] Correo al invitar un usuario y al aprobar o rechazar vacaciones.

#### T7.3 · Preparación para uso real

**Depende de:** T7.1. **Tamaño:** medio. **Lo que hacés vos:** cargar los datos reales y las tasas validadas.

- [ ] Asesores de Supabase sin advertencias.
- [ ] Copias de seguridad y umbral de privacidad configurados.
- [ ] Datos de demostración fuera de producción.
- [ ] Una pasada completa con un mes real, antes del primer cierre.

## 5. Lo que queda fuera de este plan

Siguen fuera del alcance de la primera versión: SAC, horas extras, licencias, feriados, exportaciones impositivas, más de una empresa, y los módulos del prompt que no existen en este sistema.

## 6. Cómo se inicia

1. Revisá la lista de la sección 2 y decime qué está aprobado.
2. Decime «iniciar». Arranco por T0.1 y sigo el orden de dependencias.
3. Al terminar cada hito me detengo, te muestro la demo y espero tu OK.
4. T1.4 necesita de tu lado lo que indica el ticket. Si querés ver el sitio en internet antes, se puede publicar el esqueleto vacío al final del Hito 0.
