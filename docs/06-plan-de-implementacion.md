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

- [x] **Las seis decisiones de arquitectura** (`adr/0001` a `0006`). Aprobadas por el usuario; su estado es ahora `accepted`.
- [x] **La paleta ajustada y el Inicio** de `05-diseno-de-interfaz.md`. Implementados: tokens en `src/app/globals.css` e Inicio de T6.2.
- [x] **El hosting.** Confirmado Vercel por el usuario; la publicación es T1.4.
- [x] **`docs/systemdesign.md`.** Restituido en el repositorio; las citas desde `05-diseno-de-interfaz.md` y `AGENTS.md` resuelven.
- [x] **Los seis valores por defecto** asumidos en el diseño: Drizzle, planilla con aportes y contribuciones, cinco perfiles, categorías compartidas, horas cargadas por RRHH, y vacaciones de 14, 21, 28 y 35 días. Aprobados por el usuario; la escala inicial nace con cada empresa por el trigger `inicializar_escala_antiguedad` (TK-46, ADR 0017), con backfill para las empresas que ya existían sin escala; la migración `20261209203000_escala_vacaciones_por_defecto.sql` cubrió solo a las existentes al aplicarse.
- [x] **El inicio de sesión:** correo y contraseña (Supabase Auth, T1.1).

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

- [x] Next.js con App Router y TypeScript estricto, creado dentro del repositorio sin pisar `docs/`.
- [x] Tailwind, primitivas de shadcn/ui, tipografía Inter y los tokens de color del diseño (sección 4.1), como variables CSS.
- [x] Vitest y Testing Library configurados.
- [x] Scripts de lint, tipos, tests, build y ejecución local, registrados en «Comandos» de `AGENTS.md`.
- [x] Un test de arquitectura que falla si `domain` o `application` importan de frameworks (`tests/arquitectura/dependencias.test.ts`).
- [x] Si `next dev` genera reglas para agentes, se conservan las de `AGENTS.md` y se agregan las nuevas al final (bloque `nextjs-agent-rules` en `AGENTS.md`).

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

- [x] Test unitario del caso de uso con repositorio en memoria.
- [x] Test de integración del repositorio y de RLS con el rol `rrhh_app`.
- [x] El test de integración verifica que ese rol no es superusuario, no tiene `BYPASSRLS` y no es dueño de tablas.
- [x] Test de componente de la pantalla.
- [x] La pantalla usa los tokens de diseño y se ve en móvil.

#### T0.4 · Integración continua

**Hace posible:** que cada push verifique todo solo.
**Depende de:** T0.3. **Tamaño:** chico.

- [x] En cada push: lint, tipos, tests unitarios, Supabase local con migraciones, tests de integración y build.
- [x] El pipeline falla si un test falla, y queda registrado en el pull request.

### Hito 1 · Acceso y primera publicación

**Demo:** el sitio publicado con su URL, inicio de sesión real contra Supabase, y usuarios y unidades de negocio gestionables.

#### T1.1 · Layout e inicio de sesión

**Hace posible:** entrar con correo y contraseña y ver el esqueleto de la aplicación.
**Depende de:** T0.4. **Tamaño:** medio. **Cubre:** UC-01 · RN-AUT-01 a 04.

- [x] `/login` con estados de carga, error y acceso por invitación. El enlace recibido en Mailpit abre `/auth/aceptar`, permite crear la contraseña y luego iniciar una sesión nueva.
- [x] Barra lateral, encabezado y navegación, con las entradas filtradas por permisos (sección 5.2 del diseño). Cada módulo agrega su entrada al habilitar su ruta.
- [x] Cada petición privada carga el usuario, su perfil, sus permisos y su alcance.
- [x] `RN-AUT-02`: un usuario inactivo es rechazado aunque tenga la sesión abierta.
- [x] `RN-AUT-03` y `RN-AUT-04`: sin permiso o fuera de alcance, `AUT-SIN-PERMISO` o `AUT-FUERA-DE-ALCANCE`, antes de leer datos.
- [x] Páginas de "sin permiso" y "no encontrado".
- [x] Seed local: un usuario de cada perfil y tres unidades de negocio. No aplicar este seed de demostración al proyecto publicado.

#### T1.2 · Usuarios

**Hace posible:** invitar usuarios, asignarles perfil y alcance, y desactivarlos.
**Depende de:** T1.1. **Tamaño:** medio. **Cubre:** UC-02, UC-03, UC-04 · RN-AUT-05, 06, 07.

- [x] `/administracion/usuarios` permite invitar con un perfil autorizado. Se verificó en Supabase local la creación en Auth y en `usuarios`, la recepción en Mailpit y el acceso posterior con el perfil asignado.
- [x] `RN-AUT-06`: RRHH no puede asignar `ADMIN`; recibe `AUT-PERMISO-INSUFICIENTE`.
- [x] ADMIN y RRHH pueden consultar el listado protegido con perfil, alcance, estado y último acceso.
- [x] UC-03: ADMIN modifica perfil y alcance desde el listado. PostgreSQL guarda ambos cambios en una transacción y vuelve a comprobar el permiso.
- [x] `RN-AUT-05`: un jefe de unidad queda siempre con al menos una unidad.
- [x] UC-04: solo ADMIN activa o desactiva desde Usuarios. Desactivar conserva el registro y corta el acceso en la siguiente petición, incluso con una sesión abierta.

#### T1.3 · Gestionar unidades de negocio

**Hace posible:** crear, editar y desactivar unidades.
**Depende de:** T0.3 y T1.1. **Tamaño:** chico. **Cubre:** UC-05 · RN-ORG-01 a 05.

- [x] `RN-ORG-01`: el alta rechaza códigos duplicados dentro de la empresa, incluso con intentos concurrentes. En `/administracion/unidades` se puede editar el nombre; el código se muestra como texto y `rrhh_app` no puede modificarlo.
- [x] `RN-ORG-02`: `/administracion/unidades` desactiva sin borrar. La unidad inactiva sigue en el listado y repetir la operación conserva el estado.
- [x] `RN-ORG-03`: PostgreSQL rechaza desactivar una unidad con asignaciones vigentes. La integración verifica que conserva el estado activo y que una asignación ya finalizada no bloquea la operación.

#### T1.4 · Primera publicación

**Hace posible:** entrar al sistema desde internet.
**Depende de:** T1.3. **Tamaño:** medio. **Lo que hacés vos:** iniciar sesión en Supabase y en Vercel, crear el proyecto en Supabase e importar el repositorio en el hosting.

- [x] Proyecto en Supabase, y migraciones aplicadas con `supabase db push` (88 migraciones en el proyecto alojado).
- [x] Repositorio importado en el hosting, con las variables de entorno de la sección 21 de la arquitectura (`DATABASE_URL` como `rrhh_app` vía pooler, `APP_URL`, `NEXT_PUBLIC_SUPABASE_*` y `SUPABASE_SECRET_KEY` por la integración; en Preview se agregaron las públicas y `DATABASE_URL`/`APP_URL`).
- [x] `npm run db:admin:crear` crea el primer usuario `ADMIN`. Verificado en un Supabase local sin seed: coinciden los UUID de Auth y PostgreSQL, el usuario puede iniciar sesión, y repetir el comando no crea ni cambia otro usuario.
- [x] Cada push a `main` se publica solo (proyecto conectado a GitHub). Los pull requests ya no tienen dirección de prueba automática: desde TK-63 se desactivaron las previews por rama para no superar el cupo gratuito (ADR 0020).
- [x] Se entra con ese usuario desde la URL publicada. Verificado por navegador en producción: el ADMIN creado ingresa y el Inicio carga con su contexto (perfil y permisos desde la base alojada, vía `rrhh_app`).

#### T1.5 · Patrón común de listados y formularios

**Hace posible:** que todas las pantallas con listado se busquen, se filtren, se den de alta y se editen siempre igual.
**Depende de:** T1.4. **Tamaño:** medio. **Cubre:** sección 5.3 del diseño y ADR 0007.

Se aplica sobre las pantallas ya construidas en T1.2, T1.3, T2.1, T2.2, T2.4, T2.5, T3.2 y T3.5.

- [x] Encabezado con título, conteo y botón de alta; filtros con búsqueda de texto libre y parámetros en la URL.
- [x] Acciones de fila para editar y para la baja que admita el dominio, con confirmación y motivo cuando corresponde.
- [x] Alta y edición en rutas propias (`nueva`, `[id]/editar` o `[id]/baja`) con **Guardar** y **Cancelar**.
- [x] Usuarios, unidades, empleados, categorías, faltas y sanciones usan el mismo patrón.
- [x] `docs/05-diseno-de-interfaz.md` (sección 5.3), `docs/04-uml.md` y el ADR 0007 actualizados.
- [x] Lint, tipos y tests unitarios en verde.

### Hito 2 · Personal y categorías

**Demo:** categorías con su historial de precios, y legajos con su historia de unidad y de categoría.

#### T2.1 · Categorías con su primer precio

**Hace posible:** crear una categoría indicando modalidad e importe inicial, y verla en el listado.
**Depende de:** T1.3. **Tamaño:** medio. **Cubre:** UC-10 · RN-CAT-01, 02, 05, 06, 09.

Avance: UC-10 valida permiso e importe y guarda la categoría y su primer precio en una transacción. Una prueba con `rrhh_app` confirma que PostgreSQL rechaza cero y negativos y no deja categorías sin precio cuando falla el alta. El recorrido local con RRHH verifica el alta desde `/personal/categorias` y que el listado muestra código, nombre, modalidad, importe y vigencia.

- [x] Migraciones de `categorias`, `categoria_precios` y `formas_pago`, con las tres formas de pago disponibles para empresas existentes y nuevas.
- [x] Índice único del precio vigente y restricción contra solapamientos. Ambos están en `20261208173654_categorias_y_primer_precio.sql` y se verificaron en el catálogo de PostgreSQL local.
- [x] Trigger que impide modificar, reabrir o borrar un precio cerrado, incluso al borrar su categoría. El cierre solo fija la fecha final.
- [x] `RN-CAT-01` y `RN-CAT-06`: código duplicado e importe no positivo, rechazados (unicidad empresa+código y check de importe en PostgreSQL, verificados en vivo).
- [x] `RN-CAT-09`: PostgreSQL y el detalle de la categoría rechazan la desactivación si hay asignaciones vigentes.

#### T2.2 · Cambiar el precio de una categoría

**Hace posible:** cargar un nuevo importe y ver el historial como línea de tiempo.
**Depende de:** T2.1. **Tamaño:** medio. **Cubre:** UC-11 · RN-CAT-03, 04, 07, 08.

- [x] `RN-CAT-03`: el caso de uso y PostgreSQL exigen el primer día de un mes.
- [x] `RN-CAT-04`: el nuevo precio empieza después del vigente, y el vigente termina el día anterior, en la misma transacción. La prueba local verifica el cierre en año bisiesto y la reversión si falla el precio nuevo. El recorrido con RRHH verifica el formulario y ambas vigencias en la línea de tiempo de `/personal/categorias/[id]`.
- [x] `RN-CAT-07`: corregir o borrar un precio abierto usado por una planilla devuelve `CAT-PRECIO-EN-USO`. `lineas_planilla_test.sql` verifica ambos intentos con un precio referenciado.
- [x] `RN-CAT-08`: al guardar un precio con vigencia anterior al último día pagado, se muestra un aviso.

#### T2.3 · Crear empleado

**Hace posible:** dar de alta un legajo con su unidad y su categoría desde el primer día.
**Depende de:** T2.2. **Tamaño:** grande. **Cubre:** UC-06 · RN-EMP-01 a 05, 10.

- [x] Migraciones de `empleados`, `empleado_unidad_negocio` y `empleado_categorias`, con sus restricciones de unicidad y solapamiento.
- [x] Empleado y sus dos asignaciones iniciales en una sola transacción. La prueba local confirma que, si se rechaza la categoría al final del alta, el legajo no queda guardado.
- [x] `RN-EMP-02`: DNI duplicado devuelve `EMP-DNI-DUPLICADO`.
- [x] `RN-EMP-05`: una sola asignación abierta por empleado para unidad y categoría, con restricciones de solapamiento en PostgreSQL.
- [x] `RN-EMP-10`: el alta valida DNI, CUIT/CUIL y CBU. Los datos opcionales se guardan junto con el legajo y las asignaciones; la integración local verifica los campos persistidos y el rechazo de longitudes inválidas.
- [x] `/personal/empleados/nuevo` tiene el formulario protegido de alta, dividido en secciones y en una columna. El recorrido local con RRHH verifica que guarda el legajo y ambas asignaciones desde la fecha de ingreso.

#### T2.4 · Listado y legajo

**Hace posible:** buscar empleados y ver la ficha de uno.
**Depende de:** T2.3. **Tamaño:** grande. **Cubre:** UC-13 · RN-AUT-04, 08.

Avance: `/personal/empleados` muestra tabla o tarjetas, busca por nombre, DNI o legajo y filtra por unidad, categoría y estado. `/personal/empleados/[id]` ofrece Resumen, Datos básicos e Historia reciente de asignaciones. Cada vista requiere `personal:leer` y acceso al legajo. Una prueba con `rrhh_app` confirma que los filtros, el detalle y la historia respetan el alcance del jefe y que un empleado solo abre su propio legajo.

- [x] Búsqueda por nombre, legajo y DNI, con filtros por unidad, categoría y estado.
- [x] Vista de tabla y vista de tarjetas.
- [x] Ficha con sus pestañas y su historia reciente.
- [x] Un jefe de unidad ve solo los empleados de sus unidades; un empleado, solo su legajo. Verificado en el caso de uso y en RLS.
- [x] Test de `RN-ORG-03` con empleados asignados.
- [x] Test de `RN-CAT-09`: una asignación vigente impide desactivar la categoría; una asignación finalizada no la bloquea.

#### T2.5 · Historia del legajo

Avance: UC-07 permite editar datos personales, de domicilio, contacto y banco desde el legajo. La integración verifica que se conservan el número de legajo, la fecha de ingreso y las asignaciones existentes.

UC-09 cierra la asignación anterior y abre la unidad nueva en una transacción. La prueba de integración verifica vigencias inclusivas, rechazo de solapamientos, concurrencia y reversión si falla la inserción. El recorrido local con RRHH verifica el formulario del legajo y las dos vigencias en Historia, incluso si el traslado todavía está programado.

UC-12 implementa y verifica el cambio transaccional de categoría, incluidos solapamientos, concurrencia y reversión. El recorrido local con RRHH verifica que el formulario del legajo guarda el cambio y muestra ambas vigencias en Historia.

**Hace posible:** editar datos, cambiar de unidad o de categoría, y registrar la baja.
**Depende de:** T2.4. **Tamaño:** medio. **Cubre:** UC-07, UC-08, UC-09, UC-12 · RN-EMP-06 a 09, 11, 12.

- [x] `RN-EMP-06` y `RN-EMP-07`: cambiar de unidad o de categoría cierra la asignación anterior y abre una nueva.
- [x] `RN-EMP-08`: desde Resumen, RRHH registra fecha y motivo de baja. La transacción cierra las asignaciones y el formulario vuelve a Historia. Queda pendiente el cálculo del saldo de vacaciones de UC-08.
- [x] `RN-EMP-12`: con baja, no se le registran faltas ni sanciones posteriores (`FAL-EMPLEADO-INACTIVO` y `SAN-EMPLEADO-INACTIVO` en PostgreSQL).
- [x] La pestaña "Historia" muestra la línea de tiempo completa.
- [x] Al registrar la baja se calcula el saldo de vacaciones. Se conecta en T4.2.

#### T2.6 · Documentos del legajo

**Hace posible:** adjuntar documentos a un legajo y descargarlos.
**Depende de:** T2.4. **Tamaño:** medio. **Cubre:** UC-14 · sección 14 de la arquitectura.

- [x] Bucket privado `legajo-documentos` y subida con validación de tipo y tamaño.
- [x] Si falla el guardado de metadatos, el caso de uso elimina el archivo subido; probado en Supabase local.
- [x] La pestaña Documentos permite adjuntar y descargar por enlace firmado. En el recorrido HTTP con Supabase local, RRHH adjuntó y descargó un PDF, el titular lo descargó sin opción de adjuntar y Finanzas no vio el archivo y recibió `404` al abrir directamente la descarga.

#### T2.7 · Invitar un empleado a la autogestión

**Hace posible:** que un empleado tenga usuario y vea solo lo suyo.
**Depende de:** T1.2 y T2.4. **Tamaño:** chico. **Cubre:** UC-15 · RN-AUT-08, 09.

- [x] El formulario de invitación ofrece un selector de legajos sin vincular. El recorrido HTTP local verifica que RRHH envía la invitación vinculada y que el invitado abre su legajo y recibe `404` al intentar abrir otro. La integración también verifica que se rechaza una segunda vinculación.
- [x] El menú del empleado es el corto, sin grupos (verificado en `navegacion.test.tsx`).
- [x] `RN-AUT-08` en Personal: un jefe accede a su legajo e historial aun fuera de sus unidades; la integración verifica que no puede abrir otro legajo de esa unidad. El caso de los recibos se verifica en T5.8.

### Hito 3 · Disciplina

**Demo:** una falta registrada, justificada con un certificado y aprobada; y una sanción vigente con su vencimiento.

#### T3.1 · Tipos de falta y niveles de sanción

**Hace posible:** ajustar los dos catálogos.
**Depende de:** T2.4. **Tamaño:** chico. **Cubre:** UC-16 · RN-SAN-08.

- [x] Carga inicial de los catálogos propuestos para empresas existentes y nuevas. RRHH todavía debe definir los tipos que descuentan sueldo o exigen certificado.
- [x] `RN-SAN-08`: PostgreSQL impide borrar niveles en uso y permite desactivarlos con `disciplina:administrar`. En `/disciplina/configuracion`, el recorrido HTTP local verificó que RRHH edita ambos catálogos y desactiva niveles, y que Finanzas no puede consultar ni guardar.

#### T3.2 · Registrar falta

**Hace posible:** registrar una falta y verla en la lista y en el calendario.
**Depende de:** T3.1. **Tamaño:** medio. **Cubre:** UC-17 · RN-FAL-01 a 03.

- [x] `RN-FAL-01`: UC-17 valida el rango antes de invocar el repositorio PostgreSQL, que vuelve a comprobar las fechas. El formulario está en `/disciplina/faltas`.
- [x] `RN-FAL-03`: PostgreSQL rechaza rangos inclusivos solapados del mismo empleado; verificado con pgTAP.
- [x] Un jefe registra solo en sus unidades asignadas. El recorrido HTTP local confirmó que RRHH guarda la falta y que un envío directo del jefe para un legajo ajeno no persiste.
- [x] Calendario mensual en `/disciplina/faltas`, con navegación entre meses. Las pruebas SQL verifican el alcance de RRHH y del jefe, y la inclusión de faltas que cruzan el límite del mes.

#### T3.3 · Justificar con certificado

**Hace posible:** que el empleado presente la justificación de su falta y adjunte el certificado.
**Depende de:** T3.2. **Tamaño:** medio. **Cubre:** UC-18 · RN-FAL-05, 08.

- [x] `RN-FAL-05`: UC-18 y PostgreSQL exigen texto y, cuando corresponde, un certificado. La integración local verifica la subida al bucket privado, los metadatos y la eliminación del archivo si PostgreSQL rechaza el guardado.
- [x] `RN-FAL-08`: PostgreSQL permite justificar solo al titular con permiso y conserva tipo y fechas; verificado con pgTAP. (Ampliado en TK-47, ADR 0018: ADMIN y RRHH, con `faltas:justificar` en la empresa activa, también justifican faltas ajenas de su empresa; el empleado sigue solo con las propias.)
- [x] El titular abre su falta desde el calendario y envía la justificación con certificado por el formulario. En el recorrido HTTP local, un usuario ajeno recibió `404` y su envío directo fue rechazado.
- [x] El detalle permite abrir la vista previa en el navegador y descargar el certificado mediante enlaces firmados de 60 segundos. La integración local verifica ambos modos para RRHH y el titular, y el rechazo de un jefe ajeno.

#### T3.4 · Revisar la justificación

**Hace posible:** aprobar o rechazar una justificación.
**Depende de:** T3.3. **Tamaño:** medio. **Cubre:** UC-19 · RN-FAL-06, 07, 10.

- [x] `RN-FAL-07`: el detalle permite aprobar y rechazar justificaciones pendientes. El recorrido HTTP local verificó ambas decisiones y que un rechazo sin motivo conserva el estado pendiente. PostgreSQL permite una nueva justificación tras el rechazo e impide volver a revisar una falta justificada; pgTAP verifica también el alcance del jefe.
- [x] PostgreSQL aplica el diagrama de estados también a escrituras directas. pgTAP verifica que una falta justificada no puede reabrirse y que no se puede crear una falta ya aprobada.
- [x] Borrado con confirmación desde el detalle. PostgreSQL bloquea el borrado si el período está pagado; si hay un borrador, se recalculan en la misma transacción la línea afectada y los totales, conservando los ajustes. Verificado con `rrhh_app`.

#### T3.5 · Sanciones

**Hace posible:** registrar una sanción, verla y anularla.
**Depende de:** T3.1. **Tamaño:** medio. **Cubre:** UC-20, UC-21 · RN-SAN-01 a 07.

- [x] `RN-SAN-03`: PostgreSQL calcula y guarda el vencimiento y rechaza cambios directos. El recorrido HTTP con RRHH en `/disciplina/sanciones` confirmó el registro y el vencimiento del 29/02/2024.
- [x] `RN-SAN-04`: el listado calcula «Vencida» al consultar por fecha; no modifica el estado guardado.
- [x] `RN-SAN-05`: RRHH anula desde el listado con motivo obligatorio. El recorrido HTTP confirmó el rechazo sin motivo y con ADMIN, y que repetir el envío conserva el estado y el motivo originales. Un trigger impide revertir la anulación.
- [x] `RN-SAN-06`: el jefe solo sanciona dentro de sus unidades. El recorrido HTTP verificó que un legajo ajeno no aparece en el selector y que un envío directo se rechaza.
- [x] Las pestañas «Faltas» y «Sanciones» muestran solo registros del legajo. El recorrido HTTP local confirmó acceso para RRHH y el titular, `404` para un jefe fuera de alcance y rechazo por permiso para Finanzas.

### Hito 4 · Vacaciones

**Demo:** un empleado pide vacaciones, su jefe las aprueba, y el calendario muestra quién está ausente.

#### T4.1 · Escala y cálculo de días

**Hace posible:** editar la escala y calcular los días que corresponden.
**Depende de:** T2.4. **Tamaño:** medio. **Cubre:** UC-22 · RN-VAC-01 a 04.

- [x] `RN-VAC-01`: PostgreSQL rechaza tramos solapados de la misma empresa. UC-22 consulta y reemplaza la escala desde `/vacaciones/configuracion`. Se verificó localmente que RRHH puede guardar y consultar los tramos y que un envío inválido o sin permiso conserva la escala anterior.
- [x] `RN-VAC-02`: antigüedad al 31 de diciembre, con pruebas de tabla.
- [x] `RN-VAC-03`: cálculo de días para un año completo según la escala de la empresa, con pruebas de los límites de cada tramo.
- [x] `RN-VAC-04`: cálculo puro de días para un año parcial a partir de los días trabajados, con pruebas de tabla. La validación con el convenio aplicable sigue pendiente antes de usarlo con datos reales.

#### T4.2 · Saldos

**Hace posible:** calcular y ver los saldos de un período.
**Depende de:** T4.1. **Tamaño:** medio. **Cubre:** UC-23 · RN-VAC-12.

- [x] PostgreSQL garantiza un único saldo por empleado y período, verificado con pgTAP. UC-23 calcula los saldos del período (año completo con la escala, RN-VAC-02/03; año parcial, un día por cada veinte días trabajados, RN-VAC-04) y los consulta en `/vacaciones/configuracion` con días usados, pendientes y barra de progreso. Lo verifican las pruebas puras de dominio, los casos de uso, pgTAP (24 comprobaciones), la integración con el rol de aplicación y el recorrido HTTP local (RRHH ve los saldos y la escala; un jefe recibe «Sin permiso»).
- [x] `RN-VAC-12`: un saldo con solicitudes aprobadas no se recalcula, verificado en pgTAP y en la integración.
- [x] Al registrar una baja se calcula el saldo del período en curso en la misma transacción, verificado en pgTAP y en la integración.

#### T4.3 · Solicitar vacaciones

**Hace posible:** que un empleado pida días y vea cuántos le quedan.
**Depende de:** T4.2. **Tamaño:** medio. **Cubre:** UC-24 · RN-VAC-05 a 07.

- [x] `RN-VAC-05`: solo se piden días de un período que ya se puede usar, verificado en dominio, aplicación, pgTAP e integración.
- [x] `RN-VAC-06` y `RN-VAC-07`: al menos un día, y los días son los corridos entre las fechas.
- [x] El contador en vivo y el botón deshabilitado si el saldo no alcanza. En `/vacaciones/solicitudes` el empleado pide para sí y RRHH para cualquier empleado; lo verifican las pruebas del formulario y el recorrido HTTP local.

#### T4.4 · Aprobar, rechazar y cancelar

**Hace posible:** resolver una solicitud y cancelarla.
**Depende de:** T4.3. **Tamaño:** medio. **Cubre:** UC-25, UC-26 · RN-VAC-08 a 11.

- [x] `RN-VAC-08`: no se aprueba si los días superan el saldo, con el saldo bloqueado durante la verificación. `RN-VAC-10`: rechazar exige motivo.
- [x] `RN-VAC-09`: dos aprobadas del mismo empleado no se superponen.
- [x] `RN-VAC-11`: el empleado cancela solo antes del inicio; RRHH, siempre. Los días vuelven al saldo. Todo verificado en dominio, aplicación, pgTAP (17 comprobaciones, incluida la cola de revisión por alcance) e integración; en `/vacaciones/solicitudes`, RRHH ve las pestañas Pendientes/Aprobadas/Historial con Aprobar y Rechazar, y el jefe solo las de sus unidades (recorrido HTTP local).

#### T4.5 · Calendario

**Hace posible:** ver en un mes quién está de vacaciones.
**Depende de:** T4.4. **Tamaño:** medio. **Cubre:** UC-27.

- [x] Vista mensual con filtros por unidad. Un jefe ve solo sus unidades; RRHH y Finanzas, todas.
- [x] Franja con la cantidad de personas ausentes por día (vacaciones aprobadas). Verificado en pgTAP (6 comprobaciones), integración y recorrido HTTP local en `/vacaciones/calendario`.

### Hito 5 · Liquidación

**Demo:** la planilla de un mes generada, revisada, enviada a Finanzas, exportada a Excel y cerrada como pagada.

#### T5.1 · Conceptos y tasas

**Hace posible:** cargar aportes y contribuciones con sus tasas y su historial.
**Depende de:** T2.4. **Tamaño:** medio. **Cubre:** UC-28 · RN-LIQ-04, 05.

- [x] Carga inicial de los conceptos, sin tasas: JUBILACION, INSSJP, OBRA_SOCIAL y SINDICATO como aportes, con sus contribuciones correspondientes, al crear cada empresa.
- [x] `RN-LIQ-04`: una sola tasa vigente por concepto, sin solapamientos, y la cerrada no se modifica. Verificado en dominio, aplicación, pgTAP (15 comprobaciones) e integración; la pantalla `/liquidacion/conceptos` muestra el historial y permite cargar tasas (recorrido HTTP local).
- [x] `RN-LIQ-05`: al guardar una tasa con vigencia anterior al último día pagado, se muestra un aviso.

#### T5.2 · Horas trabajadas

**Hace posible:** cargar las horas del período de los empleados por hora.
**Depende de:** T2.4. **Tamaño:** chico. **Cubre:** UC-29 · RN-LIQ-03.

- [x] Una carga por empleado y período, verificado con pgTAP (9 comprobaciones) e integración: recargar reemplaza.
- [x] Un jefe carga solo su unidad, verificado en pgTAP, integración y recorrido HTTP local en `/liquidacion/horas`.

#### T5.3 · Motor de cálculo

**Hace posible:** calcular una línea de planilla a partir de los datos del empleado.
**Depende de:** T5.1 y T5.2. **Tamaño:** grande. **Cubre:** RN-LIQ-06 a 20.

Es la única pieza sin pantalla: una función pura con tests de tabla.

- [x] Las pruebas de dominio cubren RN-LIQ-06 a RN-LIQ-20, incluida la modalidad horaria con faltas.
- [x] Los totales son siempre la suma de los rubros ya redondeados (`CalculadorLiquidacion.test.ts`, `TotalesPlanilla.test.ts`).
- [x] No se calculan aportes ni contribuciones sobre la parte monotributista (`CalcularLineaPlanilla.test.ts`).
- [x] Cada condición de bloqueo y de advertencia tiene su caso (`AlertasLiquidacion.test.ts`).

#### T5.4 · Generar la planilla

**Hace posible:** generar la planilla de un período y revisarla.
**Depende de:** T5.3 y T3.4. **Tamaño:** grande. **Cubre:** UC-30 · RN-LIQ-01, 07, 08, 19 a 22.

- [x] Una planilla por período: unicidad en la base, RLS y acceso directo revocado. `DrizzleGeneracionPlanilla` bloquea el borrador y guarda líneas, desglose y totales en la misma transacción.
- [x] La generación consulta el tramo activo que cruza el período y selecciona la categoría y el precio del primer día trabajado. El motor verifica ingresos y egresos inclusivos; la integración comprueba la referencia al precio.
- [x] Cada línea congela sus datos y apunta a la versión del precio usada. La prueba de integración consulta el precio referenciado después de regenerar.
- [x] La base impide escribir líneas de una planilla que no está en borrador. `lineas_planilla_test.sql` verifica el rechazo al modificar líneas y al borrar o agregar detalles de una planilla enviada.
- [x] `/liquidacion/planillas` lista los períodos y permite generarlos. El detalle muestra los pasos, totales, alertas y desglose. En Playwright, RRHH generó y recalculó el borrador local de diciembre de 2026 y abrió el desglose.
- [x] `RN-CAT-07`: pgTAP verifica que una línea referenciada impide corregir o borrar el precio que usó.
- [x] La integración con `rrhh_app` genera y regenera el mismo borrador, conserva el ajuste y verifica el estado `BLOQUEADA` con `FALTAS_PENDIENTES`.

#### T5.5 · Ajustes y forma de pago por línea

**Hace posible:** corregir una línea a mano antes de enviar.
**Depende de:** T5.4. **Tamaño:** medio. **Cubre:** UC-31 · RN-LIQ-08, 15.

- [x] RRHH agrega importes positivos o negativos desde el desglose de una línea en borrador. Afectan el neto en relación de dependencia sin cambiar la base de aportes.
- [x] Recalcular conserva los ajustes. La integración con `rrhh_app` verifica que persisten un ajuste de +50 y otro de −20.
- [x] Cambiar la forma de pago recalcula la línea y sus totales. La integración verifica que al regenerar se conserva la selección explícita de 50/50 y el desglose.

#### T5.6 · Enviar, devolver y exportar

**Hace posible:** mandar la planilla a Finanzas, devolverla y llevarla a Excel.
**Depende de:** T5.5. **Tamaño:** medio. **Cubre:** UC-32, UC-33, UC-35 · RN-LIQ-23, 24.

- [x] `RN-LIQ-23`: PostgreSQL impide enviar si hay líneas bloqueadas; el botón deshabilitado muestra cuántas hay.
- [x] `RN-LIQ-24`: la integración con `rrhh_app` verifica que una planilla enviada no se regenera y que Finanzas solo puede devolverla con un motivo.
- [x] Excel para planillas enviadas o pagadas, con una hoja por unidad y totales. Finanzas recibe además la lista de pago con los datos congelados en la línea. Se verificaron el acceso con `rrhh_app` y el archivo de dos unidades con openpyxl.

#### T5.7 · Confirmar pago

**Hace posible:** cerrar una planilla como pagada.
**Depende de:** T5.6. **Tamaño:** medio. **Cubre:** UC-34 · RN-LIQ-25 · cierra RN-CAT-08, RN-LIQ-05, RN-FAL-09.

- [x] `RN-LIQ-25`: Finanzas confirma desde enviada; la base rechaza cambios y un segundo cierre.
- [x] Aviso de cambio retroactivo de precio y de tasa. pgTAP verifica el último día pagado de la empresa y las pruebas de acciones verifican el aviso.
- [x] Las faltas que se solapan con un período pagado no se modifican ni se borran. Verificado en pgTAP, incluso al invocar el borrado como `rrhh_app`.
- [x] El diálogo de confirmación explica que el cierre no se puede deshacer y solicita la fecha de pago.

#### T5.8 · Mis recibos

**Hace posible:** que un empleado vea sus líneas de planillas pagadas.
**Depende de:** T5.7. **Tamaño:** chico. **Cubre:** UC-38.

- [x] `/miperfil/recibos` muestra el desglose de las líneas propias de planillas pagadas. Con `rrhh_app`, la consulta directa de las tablas confirmó que un empleado no ve líneas ajenas ni su borrador y que un jefe vinculado ve solo su recibo, aunque esté fuera de sus unidades.

### Hito 6 · Indicadores

**Demo:** el Inicio con tarjetas y pendientes, y la pantalla de Indicadores con filtros.

#### T6.1 · Vistas de indicadores

**Hace posible:** consultar los indicadores con una sola consulta por grupo.
**Depende de:** T5.7 y T4.5. **Tamaño:** medio. **Cubre:** sección 12 del DER · RN-KPI-01 a 03.

- [x] Las cinco vistas tienen `security_invoker` y permisos por columna y RLS sobre sus fuentes.
- [x] `supabase/tests/indicadores_test.sql` verifica los valores esperados con dos unidades de demostración.
- [x] Con `rrhh_app`, un jefe ve solo sus unidades en disciplina y vacaciones y no recibe datos de sueldos sin el permiso correspondiente.

#### T6.2 · Inicio

**Hace posible:** ver de un vistazo qué pasa y qué hay que hacer.
**Depende de:** T6.1. **Tamaño:** grande. **Cubre:** sección 6.1 del diseño.

- [x] Inicio consulta las vistas de sueldos y ausentismo bajo `rrhh_app` y muestra tarjetas por permiso, tendencias de doce meses y los gráficos de personal, distribución y masa salarial.
- [x] «Pendientes de acción» enlaza a los listados y los filtros de resolución; sin pendientes muestra «Nada pendiente».
- [x] «Próximos» muestra comienzos de vacaciones, cumpleaños y aniversarios de ingreso dentro del alcance.
- [x] La versión personal muestra el saldo, las últimas faltas y los últimos recibos del empleado. Se verificaron permisos y alcance en integración, y la presentación de los perfiles en pruebas de interfaz.

#### T6.3 · Pantalla de indicadores

**Hace posible:** filtrar por período y unidad y comparar.
**Depende de:** T6.1. **Tamaño:** grande. **Cubre:** UC-36 · RN-KPI-04, 05.

- [x] `/indicadores` filtra por mes, trimestre o año y por unidad, con filtros adicionales por bloque. La integración con `rrhh_app` verifica los bloques de RRHH, Finanzas y Jefe de unidad, y el rechazo a un empleado.
- [x] `RN-KPI-04`: se cuentan empleados distintos y los importes de grupos chicos salen nulos de PostgreSQL. La pantalla muestra «—» y la leyenda de privacidad, incluso en tablas, gráficos y comparaciones.
- [x] Cada gráfico tiene una tabla de datos con encabezados semánticos y definiciones de los indicadores.

#### T6.4 · Exportar indicadores

**Hace posible:** llevarse los indicadores a CSV.
**Depende de:** T6.3. **Tamaño:** chico. **Cubre:** UC-37.

- [x] El CSV exporta el bloque visible con los filtros aplicados. Solo pueden descargar Admin, RRHH y Finanzas con el permiso del bloque. Los importes protegidos quedan vacíos y se identifican en `importe_oculto`; el archivo contiene agregados, sin nombres del listado de riesgo.

### Hito 7 · Cierre

**Demo:** el sistema revisado y listo para el uso real.

#### T7.1 · Revisión de diseño y accesibilidad

**Depende de:** T6.2 y T6.3. **Tamaño:** medio. **Cubre:** secciones 8, 9 y 13 del diseño.

- [x] Los siete criterios de aceptación del diseño, verificados uno por uno con axe WCAG 2.2 AA, búsqueda de valores fuera de tokens e íconos no Lucide, navegación completa por teclado en las cinco pantallas indicadas y comparación de indicadores contra líneas pagadas (neto $101.363,94 y costo $119.680,00 en 2026).
- [x] Todas las pantallas revisadas en 390, 820, 1100 y 1440 px: sin violaciones de axe ni desborde horizontal. Se corrigieron el contraste del púrpura sobre lavanda, el foco global visible, los objetivos táctiles de 44 px, las flechas del menú, los filtros desplegables en móvil, las tarjetas de planilla y de calendario en móvil, y se agregaron `loading` y `error` de página.

#### T7.2 · Recibos en PDF y notificaciones

**Depende de:** T6.4. **Tamaño:** medio.

- [x] Recibo descargable por línea: enlace en el desglose de Mis recibos a un PDF generado en el servidor (pdf-lib). Verificado por HTTP que el titular descarga su recibo (`200`, `application/pdf`) y que una línea ajena devuelve `404`.
- [x] Correo al invitar un usuario (Supabase Auth con `supabase/templates/invite.html`, desde T1.2) y al aprobar o rechazar vacaciones: SMTP configurable por entorno, con destinatario del legajo resuelto en PostgreSQL. Si el envío falla, la resolución ya guardada no se revierte. Verificado en integración con `rrhh_app` y por HTTP/ui contra un servidor SMTP local.

#### T7.3 · Preparación para uso real

**Depende de:** T7.1. **Tamaño:** medio. **Lo que hacés vos:** cargar los datos reales y las tasas validadas.

- [x] Chequeos locales equivalentes a los asesores: ninguna tabla pública sin RLS, ninguna vista sin `security_invoker`, ningún acceso de `anon`/`authenticated` a tablas públicas y ninguna función propia sin `search_path` fijo. Se corrigieron la extensión `btree_gist` (movida a `extensions`) y una política `UPDATE` sin `WITH CHECK` explícito (`20261209202000_asesores_locales.sql`). Los asesores sobre el proyecto publicado se corrieron y se corrigieron los hallazgos accionables: 20 índices en claves foráneas y 7 pares de políticas permisivas consolidadas (`20261209205000_asesores_indices_y_politicas.sql`, TK-6). Quedan documentados como intencionales los 13 avisos INFO de RLS sin políticas directas (el acceso es solo por funciones `SECURITY DEFINER`) y los índices sin uso hasta que haya datos; la protección contra contraseñas filtradas de Auth se activa desde el dashboard.
- [x] Umbral de privacidad configurado: `empresas.umbral_grupo_kpi = 3` y `umbral_sanciones_riesgo = 3` en la base local.
- [ ] Copias de seguridad: se configuran en el proyecto publicado (T1.4).
- [x] Datos de demostración fuera de producción: `supabase/seed.sql` solo se aplica con `supabase db reset` en local; el camino productivo es `supabase db push` (migraciones) más `npm run db:admin:crear`, sin seed de demostración.
- [ ] Una pasada completa con un mes real, antes del primer cierre.

### TK-19 · Entregas, equipos, depósitos y renovaciones (issue #19)

Depende de: Hito 2. Cubre UC-47 a UC-52 · RN-EQU-01 a RN-EQU-12. Fuera: compras, contabilidad de activos, mantenimiento de flota e integraciones externas.

- [x] Especificación: glosario, RN-EQU/UC-47..52, permisos `equipos:*` (Admin y RRHH operan; jefe por unidad y empleado su legajo solo leen; Finanzas no accede), DER y pantallas. La constancia SRT 299/2011 se enlaza a documentos del legajo; el circuito con Higiene y Seguridad se acuerda antes de producción.
- [x] Depósitos, existencias por variante, movimientos (ingreso, ajuste, traslado en una confirmación) y entrega múltiple transaccional e idempotente desde el legajo.
- [x] Equipos identificados sin doble asignación, devoluciones parciales por estado y pendientes visibles en la baja sin bloquearla.
- [x] Renovaciones y reemplazos anticipados con meses calendario y reinicio opcional del plazo.
- [x] Demos 1–3 del issue #19 verificadas en pgTAP, integración y recorrido autenticado con Playwright sobre el build de producción (entrada de stock → entrega mixta → devolución parcial → baja con pendientes → devolución posterior al egreso → reemplazo anticipado con previsualización → historia y renovaciones), con capturas como evidencia. Queda pendiente la demo con el usuario al cierre del hito y el acuerdo SRT 299/2011 con Higiene y Seguridad antes de producción.

### TK-39 · Super admin y múltiples empresas (issue #39)

Depende de: todo el sistema actual (reemplaza `RN-ORG-08`). Cubre UC-53 a UC-58 y `RN-AUT-10` a `RN-AUT-14` (ADR 0015). Fuera: compartir legajos entre empresas y acceso del super admin a datos de negocio.

- [x] Especificación: ADR 0015, glosario, `RN-AUT-10…14`, UC-53…58, DER (`empresa_usuarios`, `empleados.empresa_id`, `empresas.activa`) y pantallas de plataforma/elección en `05` §6.14.
- [x] Migración de membresías con backfill desde la empresa única actual; `usuarios` sin `perfil_id` y con `es_super_admin`.
- [x] Empresa activa por sesión (cookie validada contra la membresía) y página de elección `/empresas`.
- [x] Aislamiento por empresa en RLS y funciones `private.*`, con tests cruzados entre empresas.
- [x] Invitaciones por membresía (existente → `PENDIENTE` → aceptar/rechazar) y CRUD de usuarios por empresa activa.
- [x] Plataforma del super admin: estadísticas agregadas, crear empresa + primer administrador, suspender/reactivar, script de arranque del super admin.
- [x] Interfaz de cambio de empresa; recorrido verificado en integración (RLS/contexto con `rrhh_app`), pgTAP y recorrido autenticado con navegador contra el Supabase local (super admin crea empresa, aceptación de invitación, cambio de empresa, invitación cruzada y rechazo, suspensión/reactivación).

### TK-70 · Régimen laboral piloto y vigencias por establecimiento (issue #70)

Depende de: — (raíz de los tickets laborales #71 y #73–#83). Cubre UC-82/83 · RN-LAB-01 a RN-LAB-05 (ADR 0027). Piloto genérico sin convenio fijo en código: RRHH prepara novedades para el estudio y valida establecimientos; el estudio valida convenio y acuerdos. Sin asignación vigente el legajo advierte y sigue operable.

- [x] Especificación: ADR 0027, glosario (establecimiento, régimen laboral, convenio, asignación laboral), RN-LAB-01…05, UC-82/83, DER y menú de Administración.
- [x] Establecimientos por empresa con alta, listado y desactivación bloqueada con asignaciones vigentes; asignación laboral histórica por legajo con régimen, convenio/establecimiento opcionales, fuente obligatoria y vigencia que cierra la anterior el día previo.
- [x] Advertencia visible en el legajo sin asignación vigente (RN-LAB-03) sin bloquear la operatoria; historia del legajo con eventos laborales (UC-13).
- [x] Verificado con pgTAP (21 comprobaciones: dos empresas, cambio de convenio entre períodos, inicio solapado, historial, permisos) y `npm run check` completo. La carga histórica del piloto (actividad, jurisdicción, convenios) queda a cargo de RRHH y el estudio en la puesta en marcha; el sistema no la supone.

### TK-71 · Vacaciones según la LCT y el convenio (issue #71)

Depende de: TK-70. Cubre RN-VAC-05/06 reescritas y RN-VAC-17/18 · UC-24/25/84 (ADR 0028). Contraste contra los arts. 150–157 de la LCT: la escala inicial estaba corrida un año y no había ventana de goce, tramo mínimo ni aviso registrado.

- [x] Escala inicial según el art. 150 (0–5→14, 6–10→21, 11–20→28, 21+→35) solo para empresas nuevas, sin tocar las ya cargadas.
- [x] Ventana de goce 1 oct–30 abr y tramo mínimo de 7 días corridos, con excepción documentada en la solicitud; validados en dominio y en la base.
- [x] Aviso escrito registrado al aprobar (fecha y medio), con advertencia si anticipa menos de 30 días sin bloquear.
- [x] Novedad verificable de inicio de goce por período (UC-84) para pagar al inicio, sin liquidar oficialmente; saldos y solicitudes históricas intactos.

El comienzo en lunes/hábil (art. 151) y la temporada de verano cada tres años (art. 154) quedan contrastados pero fuera de esta pasada; la validación contra el convenio concreto sigue a cargo de RRHH y el estudio (TK-70, modelo genérico).

### TK-73 · Licencias diferenciadas de faltas y vacaciones (issue #73)

Depende de: TK-70 y TK-72 (cumplidas). Cubre RN-LIC-01 a 06 · UC-85 a 89 (ADR 0029). Contraste contra los arts. 158–161, 177 y 208–213 de la LCT: no existía ningún registro de licencias y toda ausencia especial caía en falta justificada.

- [x] Catálogo de tipos por empresa editable (`licencias:administrar`), sembrado al crear la empresa con los mínimos de la LCT; tipos de referencia editables por RRHH según el convenio.
- [x] Solicitud propia y carga autorizada con control de solapamiento contra licencias vivas y vacaciones aprobadas; estados auditados y cancelación propia/autorizada.
- [x] Revisión humana: aprobación y rechazo con motivo; el tipo con certificado exige constancia presentada y lo resuelve RRHH, nunca el jefe, que solo ve datos operativos (sin motivo ni diagnóstico).
- [x] Novedades de licencias aprobadas que comienzan en un período (UC-88) para el estudio, sin generar faltas, descuentos ni novedades duplicadas; los registros anteriores no se reclasifican.
- [x] Verificado con pgTAP (28 comprobaciones: licencia paga, enfermedad con y sin certificado, solapamiento, rechazo, jefe sin motivo, cancelación y semilla por empresa) y `npm run check`.

Quedan fuera de esta pasada: el plazo monetario del art. 208 por antigüedad y cargas (llega con la liquidación), el adjunto del certificado desde la solicitud, la excedencia por maternidad y las herramientas MCP.

### TK-74 · Recibos laborales con contenido validado y evidencia de entrega (issue #74)

Depende de: TK-70. Cubre RN-REC-01 a 05 · UC-38/90/91 (ADR 0030). Contraste contra los arts. 138–146 de la LCT: el recibo se generaba al vuelo en cada descarga, sin datos del art. 138, sin versión del documento entregado y sin evidencia de entrega.

- [x] Contenido obligatorio validado en dominio, base y PDF (empleador y CUIT, trabajador y CUIT/CUIL, legajo, categoría, ingreso, período, pago y neto); sin contenido completo no se emite (409).
- [x] Emisión versionada e idempotente por línea pagada con snapshot JSON + huella SHA-256 (`recibos:emitir`); la reemisión sin cambios devuelve la versión vigente y nunca toca la planilla pagada.
- [x] Evidencia de entrega por medio, una sola vez: descarga web con lectura y registro manual de correo/papel con modalidad de firma e incidencia; reintentos sin duplicar.
- [x] Acceso ajeno denegado (404) y acceso acotado del exempleado a sus recibos pagos con la cuenta activa.
- [x] Verificado con pgTAP (emisión, idempotencia, contenido incompleto, entregas, exempleado) y `npm run check`; la conciliación con un recibo real anonimizado queda para el piloto con RRHH/estudio.

Quedan fuera de esta pasada: la firma digital certificada con proveedor, la importación del PDF del estudio y el envío masivo por correo.

### TK-75 · Reparto mixto y circuito de servicios independientes (issue #75)

Depende de: TK-70 (cumplida). Cubre RN-MIX-01 a 05 · UC-92/93 (ADR 0031). Decisiones del dueño: exigir validación registrada para toda línea nueva con parte monotributista, validada por RRHH con fuente del estudio.

- [x] Validación por legajo con vigencia, fuente obligatoria y responsable; cierra la anterior el día previo (sin reclasificar a nadie).
- [x] Bloqueo en la generación de líneas nuevas mixtas o 100 % monotributo sin validación vigente al inicio del período, indicando los legajos; la dependencia pura no se afecta.
- [x] Circuito separado de pagos de servicios independientes con comprobante (fecha, importe en centavos, tipo y número), sin aportes, consultable por Finanzas; sin validación vigente en su fecha no se registra.
- [x] Advertencia del caso dudoso en el legajo (forma, porcentaje monotributista y estado de validación).
- [x] Verificado con pgTAP (dependiente, validado, dudoso bloqueado en generación vía dominio, histórico intacto) y `npm run check`; las planillas históricas se conservan tal cual.

### TK-76 · Conciliación con el estudio y ARCA (issue #76)

Depende de: TK-70 (cumplida). Cubre RN-CON-01 a 04 · UC-94/95/96 (ADR 0032). Contraste contra el art. 52 de la LCT y el Libro de Sueldos Digital de ARCA: hoy no había intercambio registrado con el estudio (solo el Excel a Finanzas).

- [x] Exportación versionada por empresa y período (CSV v1 con CUIT, período, legajos y centavos), con huella SHA-256 e idempotencia si el contenido no cambió.
- [x] Importación idempotente por huella de archivo, atómica: valida encabezado, empresa, período y legajos o no registra nada; reimportar no duplica.
- [x] Conciliación por línea contra el último resultado (conciliado, diferencia con monto y constancia, o rechazado), visible en el detalle de la planilla.
- [x] Rectificativas auditadas sobre planillas pagadas, sin sobrescribir cierres; sin pagar, la corrección sigue el flujo de ajustes vigente.
- [x] Verificado con pgTAP (versión repetida, reimporte sin duplicados, empresa/legajo incorrectos, diferencias y rectificativa) y `npm run check`; el cierre paralelo real con el estudio queda para el piloto.

El layout oficial de ARCA (F.931/Libro de Sueldos Digital) se adopta como adaptador cuando el estudio lo confirme; este registro ya guarda constancias y diferencias por línea.

### TK-77 · Altas, bajas, reingresos y certificados del legajo (issue #77)

Depende de: TK-70 (cumplida). Cubre RN-LEG-01 a 06 · UC-97 a 100 (ADR 0033). Contraste contra los arts. 18, 52, 80 y 92 bis de la LCT (texto actualizado): el reingreso no tenía representación y la antigüedad anterior se perdía; no había registro de registración, fin de prueba ni entrega de certificados.

- [x] Historial de vínculos por legajo (alta, baja y reingreso sobre el mismo legajo) con antigüedad reconocida calculada según el límite de 2 años del art. 18, sin sustituir la fecha de ingreso vigente.
- [x] Reingreso con unidad/categoría nuevas y sin nuevo período de prueba; fin de prueba visible en el legajo (6 meses base).
- [x] Registración ante ARCA pendiente/registrada con constancia y fecha; sin constancia el alta queda en la lista de pendientes.
- [x] Entrega de certificados del egreso con canal, evidencia y vencimiento a 45 días hábiles (art. 80), sin reactivar permisos del egresado.
- [x] Lista de pendientes para RRHH (altas sin registrar y certificados por vencer/vencidos) con plazos.
- [x] Verificado con pgTAP (reingreso dentro y fuera del límite de 2 años, prueba no repetida, constancia y certificados) y `npm run check`; la baja y los equipos existentes se reutilizan.

## 5. Lo que queda fuera de este plan

Siguen fuera del alcance de la primera versión: SAC, horas extras, feriados, exportaciones impositivas, y los módulos del prompt que no existen en este sistema. (Más de una empresa dejó de estar fuera de alcance con TK-39; las licencias entraron con TK-73.)

## 6. Cómo se inicia

1. Revisá la lista de la sección 2 y decime qué está aprobado.
2. Decime «iniciar». Arranco por T0.1 y sigo el orden de dependencias.
3. Al terminar cada hito me detengo, te muestro la demo y espero tu OK.
4. T1.4 necesita de tu lado lo que indica el ticket. Si querés ver el sitio en internet antes, se puede publicar el esqueleto vacío al final del Hito 0.
