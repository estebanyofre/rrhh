BEGIN;
SELECT plan(26);

-- Escenario: una empresa con dos empleados de la misma unidad y un grupo de
-- cobertura armado a mano (UC-44 · RN-VAC-13).
INSERT INTO public.empresas (nombre) VALUES ('M3.1 cobertura vacaciones');
SELECT set_config('test.empresa_m31',
  (SELECT id::text FROM public.empresas WHERE nombre = 'M3.1 cobertura vacaciones'), true);

INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT '99131001', 'Sole', 'Gomez', '2019-03-04', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.empresa_m31')::bigint LIMIT 1;
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT '99131002', 'Gomero', 'Otro', '2020-08-17', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.empresa_m31')::bigint LIMIT 1;
SELECT set_config('test.emp1_m31',
  (SELECT id::text FROM public.empleados WHERE dni = '99131001'), true);
SELECT set_config('test.emp2_m31',
  (SELECT id::text FROM public.empleados WHERE dni = '99131002'), true);

-- TK-39: los actores sembrados actuan en la empresa de la prueba.
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT current_setting('test.empresa_m31')::bigint, u.id, p.id, true, 'ACTIVA'
FROM public.usuarios u
JOIN public.perfiles p ON p.codigo = CASE u.id
  WHEN '00000000-0000-4000-8000-000000000102' THEN 'RRHH'
  ELSE 'EMPLEADO' END
WHERE u.id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000105')
ON CONFLICT (empresa_id, usuario_id) DO UPDATE
  SET perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'ACTIVA';
DELETE FROM public.empresa_usuarios
WHERE usuario_id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000105')
  AND empresa_id <> current_setting('test.empresa_m31')::bigint;

-- UC-44 · RN-VAC-13: RRHH crea el grupo con cobertura mínima 1 y sus dos integrantes.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.guardar_grupo_vacacional(current_setting('test.empresa_m31')::bigint,
    NULL::bigint, '  Gomeros  '::text, 1::smallint, true,
    ARRAY[current_setting('test.emp1_m31')::bigint, current_setting('test.emp2_m31')::bigint]),
  NULL, 'UC-44 · RN-VAC-13: RRHH crea el grupo con sus integrantes');

SELECT results_eq(
  $$ SELECT count(*) FROM public.grupos_vacacionales
      WHERE empresa_id = current_setting('test.empresa_m31')::bigint
        AND nombre = 'Gomeros' AND minimo_personas = 1 AND activo $$,
  $$ VALUES (1::bigint) $$,
  'RN-VAC-13: el grupo queda con el nombre recortado y su mínimo');

SELECT results_eq(
  $$ SELECT count(*) FROM public.miembros_grupo_vacacionales m
      JOIN public.grupos_vacacionales g ON g.id = m.grupo_id
      WHERE g.empresa_id = current_setting('test.empresa_m31')::bigint $$,
  $$ VALUES (2::bigint) $$,
  'RN-VAC-13: los dos integrantes quedan asociados sin duplicar');

-- RN-VAC-13: el nombre es único por empresa.
SELECT is(private.guardar_grupo_vacacional(current_setting('test.empresa_m31')::bigint,
    NULL::bigint, 'Gomeros'::text, 1::smallint, true, ARRAY[current_setting('test.emp1_m31')::bigint]),
  'VAC-GRUPO-NOMBRE-DUPLICADO', 'RN-VAC-13: el nombre del grupo es único por empresa');

-- RN-VAC-13: cobertura mínima fuera de 1..99 y nombre vacío.
SELECT is(private.guardar_grupo_vacacional(current_setting('test.empresa_m31')::bigint,
    NULL::bigint, 'Otro grupo'::text, 0::smallint, true, ARRAY[current_setting('test.emp1_m31')::bigint]),
  'VAC-GRUPO-MINIMO-INVALIDO', 'RN-VAC-13: la cobertura mínima menor a 1 se rechaza');
SELECT is(private.guardar_grupo_vacacional(current_setting('test.empresa_m31')::bigint,
    NULL::bigint, '   '::text, 1::smallint, true, ARRAY[current_setting('test.emp1_m31')::bigint]),
  'VAC-GRUPO-NOMBRE-REQUERIDO', 'RN-VAC-13: el nombre vacío se rechaza');

-- UC-44 · RN-AUT-03: sin vacaciones:administrar no se configuran grupos.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(private.guardar_grupo_vacacional(current_setting('test.empresa_m31')::bigint,
    NULL::bigint, 'Clandestino'::text, 1::smallint, true, ARRAY[current_setting('test.emp1_m31')::bigint]),
  'AUT-SIN-PERMISO', 'RN-AUT-03: un empleado sin vacaciones:administrar no crea grupos');
SELECT is(private.desactivar_grupo_vacacional(1),
  'AUT-SIN-PERMISO', 'RN-AUT-03: un empleado sin vacaciones:administrar no desactiva grupos');

-- UC-44: editar el grupo reemplaza integrantes; desactivar conserva datos.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.guardar_grupo_vacacional(current_setting('test.empresa_m31')::bigint,
    (SELECT id FROM public.grupos_vacacionales
      WHERE empresa_id = current_setting('test.empresa_m31')::bigint AND nombre = 'Gomeros'),
    'Gomeros'::text, 2::smallint, true, ARRAY[current_setting('test.emp1_m31')::bigint]),
  NULL, 'UC-44: RRHH edita el grupo y cambia el mínimo a 2');

SELECT results_eq(
  $$ SELECT m.empleado_id = current_setting('test.emp1_m31')::bigint
      FROM public.miembros_grupo_vacacionales m
      JOIN public.grupos_vacacionales g ON g.id = m.grupo_id
      WHERE g.empresa_id = current_setting('test.empresa_m31')::bigint $$,
  $$ VALUES (true) $$,
  'UC-44: la edición reemplaza los integrantes (quedó solo el primero)');

SELECT is(private.desactivar_grupo_vacacional((SELECT id FROM public.grupos_vacacionales
    WHERE empresa_id = current_setting('test.empresa_m31')::bigint AND nombre = 'Gomeros')),
  NULL, 'UC-44: RRHH desactiva el grupo');

SELECT results_eq(
  $$ SELECT activo AND minimo_personas = 2 FROM public.grupos_vacacionales
      WHERE empresa_id = current_setting('test.empresa_m31')::bigint AND nombre = 'Gomeros' $$,
  $$ VALUES (false) $$,
  'UC-44: desactivar conserva el resto de los datos del grupo');

-- RN-VAC-13 · RN-AUD-02: alta y edición quedan auditadas con su usuario.
SELECT ok(
  EXISTS (SELECT 1 FROM public.auditoria_eventos
    WHERE entidad = 'grupos_vacacionales' AND accion = 'grupos_vacacionales.insert'
      AND usuario_id = '00000000-0000-4000-8000-000000000102'::uuid),
  'RN-AUD-02: el alta del grupo queda auditada con el usuario');
SELECT ok(
  EXISTS (SELECT 1 FROM public.auditoria_eventos
    WHERE entidad = 'grupos_vacacionales' AND accion = 'grupos_vacacionales.update'
      AND usuario_id = '00000000-0000-4000-8000-000000000102'::uuid),
  'RN-AUD-02: la edición y desactivación del grupo quedan auditadas');
SELECT ok(
  EXISTS (SELECT 1 FROM public.auditoria_eventos
    WHERE entidad = 'miembros_grupo_vacacionales'
      AND usuario_id = '00000000-0000-4000-8000-000000000102'::uuid),
  'RN-AUD-02: el reemplazo de integrantes queda auditado');

-- El grupo quedó con un solo integrante tras la edición de prueba; lo
-- dejamos activo con sus dos integrantes para probar los datos de cobertura.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.guardar_grupo_vacacional(current_setting('test.empresa_m31')::bigint,
    (SELECT id FROM public.grupos_vacacionales
      WHERE empresa_id = current_setting('test.empresa_m31')::bigint AND nombre = 'Gomeros'),
    'Gomeros'::text, 1::smallint, true,
    ARRAY[current_setting('test.emp1_m31')::bigint, current_setting('test.emp2_m31')::bigint]),
  NULL, 'Preparación: el grupo queda activo con sus dos integrantes');

-- UC-24 (RN-VAC-15): los datos de cobertura del empleado incluyen su grupo,
-- los integrantes con fechas de ingreso, y solo las vacaciones del rango.
INSERT INTO public.solicitudes_vacaciones (empleado_id, anio_periodo, fecha_desde, fecha_hasta, dias, estado)
VALUES (current_setting('test.emp2_m31')::bigint, 2026, '2027-01-06', '2027-01-08', 3, 'APROBADA');
INSERT INTO public.solicitudes_vacaciones (empleado_id, anio_periodo, fecha_desde, fecha_hasta, dias)
VALUES (current_setting('test.emp2_m31')::bigint, 2026, '2027-02-01', '2027-02-05', 5);
INSERT INTO public.solicitudes_vacaciones (empleado_id, anio_periodo, fecha_desde, fecha_hasta, dias)
VALUES (current_setting('test.emp2_m31')::bigint, 2026, '2027-03-01', '2027-03-05', 5);

SELECT results_eq(
  $$ SELECT (d->'grupos'->0->>'nombre') = 'Gomeros'
      AND (SELECT count(*) FROM jsonb_array_elements(d->'integrantes')) = 2
    FROM (SELECT private.datos_cobertura_solicitud(current_setting('test.emp1_m31')::bigint,
        '2027-01-04'::date, '2027-01-08'::date)) AS t(d) $$,
  $$ VALUES (true) $$,
  'RN-VAC-15: la solicitud ve su grupo de cobertura con los dos integrantes');

SELECT results_eq(
  $$ SELECT jsonb_path_query_array(d->'aprobadas', '$[*].fechaDesde')
      = '["2027-01-06"]'::jsonb
    FROM (SELECT private.datos_cobertura_solicitud(current_setting('test.emp1_m31')::bigint,
      '2027-01-04'::date, '2027-01-08'::date) AS d) t $$,
  $$ VALUES (true) $$,
  'RN-VAC-14: solo la aprobada que toca el rango entra en los datos de cobertura');

SELECT results_eq(
  $$ SELECT jsonb_path_query_array(d->'pendientes', '$[*].fechaDesde')
      = '["2027-02-01", "2027-03-01"]'::jsonb
    FROM (SELECT private.datos_cobertura_solicitud(current_setting('test.emp1_m31')::bigint,
      '2027-02-01'::date, '2027-03-31'::date) AS d) t $$,
  $$ VALUES (true) $$,
  'RN-VAC-15: las pendientes que tocan el rango advierten, las otras no');

-- UC-25 (RN-VAC-15): los datos de aprobación excluyen la solicitud en revisión
-- y traen los datos de quien la firma; sin vacaciones:aprobar devuelven NULL.
INSERT INTO public.solicitudes_vacaciones (empleado_id, anio_periodo, fecha_desde, fecha_hasta, dias)
VALUES (current_setting('test.emp1_m31')::bigint, 2026, '2027-01-05', '2027-01-06', 2);
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT results_eq(
  $$ SELECT (d->'solicitud'->>'empleadoId') = current_setting('test.emp1_m31')
      AND (SELECT count(*) FROM jsonb_array_elements(d->'aprobadas')) = 1
      AND (SELECT count(*) FROM jsonb_array_elements(d->'pendientes')) = 0
    FROM (SELECT private.datos_cobertura_aprobacion((SELECT id
      FROM public.solicitudes_vacaciones
      WHERE empleado_id = current_setting('test.emp1_m31')::bigint LIMIT 1)) AS d) t $$,
  $$ VALUES (true) $$,
  'UC-25: la aprobación trae la solicitud en revisión y los otros rangos del período');

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(private.datos_cobertura_aprobacion(1), NULL,
  'RN-AUT-03: sin vacaciones:aprobar los datos de aprobación no se exponen');

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT ok(private.bloquear_grupos_de(current_setting('test.emp1_m31')::bigint) IS NULL,
  'RN-VAC-15: bloquear los grupos del empleado dentro de la transacción');

-- La política RLS protege los grupos para rrhh_app con vacaciones:administrar.
-- El entorno pgTAP no puede SET ROLE; el comportamiento completo queda en
-- tests/integration (mismo criterio que empresa_configuracion_test.sql).
SELECT ok(
  EXISTS (
    SELECT 1 FROM pg_policy
    WHERE polname = 'grupos_vacacionales_lectura'
      AND polrelid = 'public.grupos_vacacionales'::regclass
      AND 'rrhh_app'::regrole = ANY (polroles)
  ), 'RN-AUT-03: la política grupos_vacacionales_lectura protege los grupos para rrhh_app');
SELECT ok(
  has_function_privilege('rrhh_app', 'private.guardar_grupo_vacacional(bigint,bigint,text,smallint,boolean,bigint[])', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.datos_cobertura_solicitud(bigint,date,date)', 'EXECUTE')
  AND NOT has_table_privilege('rrhh_app', 'public.grupos_vacacionales', 'INSERT'),
  'UC-44: el rol de aplicación opera por funciones, nunca inserta grupos directo');

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT ok(private.grupos_vacacionales_visibles(), 'RN-AUT-03: RRHH ve los grupos de cobertura');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT ok(NOT private.grupos_vacacionales_visibles(), 'RN-AUT-03: un empleado no ve los grupos');

SELECT * FROM finish();
ROLLBACK;
