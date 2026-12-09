BEGIN;
SELECT plan(24);

-- Una única empresa (la de la semilla) con una escala conocida.
INSERT INTO public.escalas_antiguedad (empresa_id, anios_desde, anios_hasta, dias)
SELECT e.id, v.desde, v.hasta, v.dias
FROM (SELECT id FROM public.empresas ORDER BY id LIMIT 1) e
CROSS JOIN (VALUES (0::smallint, 4::smallint, 14::smallint),
                   (5::smallint, 9::smallint, 21::smallint),
                   (10::smallint, NULL::smallint, 28::smallint)) v(desde, hasta, dias);

INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, fecha_egreso, forma_pago_default_id)
SELECT v.dni, v.nombres, v.apellido, v.ingreso::date, v.egreso::date, f.id
FROM (VALUES
  ('00000101', 'Completo', 'Anual', '2019-05-10', NULL),
  ('00000102', 'Parcial', 'Ingreso', '2025-07-01', NULL),
  ('00000103', 'Parcial', 'Egreso', '2020-01-01', '2025-03-15'),
  ('00000104', 'Fuera', 'Periodo', '2026-01-01', NULL),
  ('00000105', 'Baja', 'Parcial', '2025-01-01', NULL),
  ('00000106', 'Baja', 'Aprobada', '2025-01-01', NULL)
) v(dni, nombres, apellido, ingreso, egreso)
CROSS JOIN (SELECT id FROM public.formas_pago ORDER BY id LIMIT 1) f;

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);

SELECT is(private.calcular_saldos_vacaciones(2025), NULL, 'UC-23: RRHH calcula los saldos del período');
SELECT is(
  (SELECT count(*) FROM public.vacaciones_saldos s JOIN public.empleados e ON e.id = s.empleado_id
   WHERE s.anio_periodo = 2025 AND e.dni LIKE '0000010%'),
  5::bigint, 'UC-23: un saldo por empleado que trabajó en el período'
);
SELECT results_eq(
  $$ SELECT s.dias_corresponden, s.anios_antiguedad, s.dias_trabajados
     FROM public.vacaciones_saldos s JOIN public.empleados e ON e.id = s.empleado_id
     WHERE e.dni = '00000101' AND s.anio_periodo = 2025 $$,
  $$ VALUES (21::smallint, 6::smallint, 365::smallint) $$,
  'RN-VAC-02 y RN-VAC-03: año completo con la escala al 31 de diciembre'
);
SELECT results_eq(
  $$ SELECT s.dias_corresponden, s.anios_antiguedad, s.dias_trabajados
     FROM public.vacaciones_saldos s JOIN public.empleados e ON e.id = s.empleado_id
     WHERE e.dni = '00000102' AND s.anio_periodo = 2025 $$,
  $$ VALUES (9::smallint, 0::smallint, 184::smallint) $$,
  'RN-VAC-04: ingreso a mitad de año, un día por cada veinte días trabajados'
);
SELECT results_eq(
  $$ SELECT s.dias_corresponden, s.anios_antiguedad, s.dias_trabajados
     FROM public.vacaciones_saldos s JOIN public.empleados e ON e.id = s.empleado_id
     WHERE e.dni = '00000103' AND s.anio_periodo = 2025 $$,
  $$ VALUES (3::smallint, 5::smallint, 74::smallint) $$,
  'RN-VAC-04: egreso a mitad de año, un día por cada veinte días trabajados'
);
SELECT is(
  (SELECT count(*) FROM public.vacaciones_saldos s JOIN public.empleados e ON e.id = s.empleado_id
   WHERE e.dni = '00000104' AND s.anio_periodo = 2025),
  0::bigint, 'UC-23: no genera saldo para quien no trabajó en el período'
);

SELECT is(private.calcular_saldos_vacaciones(2025), NULL, 'UC-23: se puede recalcular el período');
SELECT is(
  (SELECT count(*) FROM public.vacaciones_saldos s JOIN public.empleados e ON e.id = s.empleado_id
   WHERE s.anio_periodo = 2025 AND e.dni LIKE '0000010%'),
  5::bigint, 'UC-23: recalcular no duplica los saldos'
);

-- Sin solicitudes aprobadas, el saldo se actualiza al cambiar el período trabajado.
UPDATE public.empleados SET fecha_egreso = '2025-06-30' WHERE dni = '00000101';
SELECT is(private.calcular_saldos_vacaciones(2025), NULL, 'UC-23: recalcula un saldo sin solicitudes aprobadas');
SELECT results_eq(
  $$ SELECT s.dias_corresponden, s.dias_trabajados
     FROM public.vacaciones_saldos s JOIN public.empleados e ON e.id = s.empleado_id
     WHERE e.dni = '00000101' AND s.anio_periodo = 2025 $$,
  $$ VALUES (9::smallint, 181::smallint) $$,
  'UC-23: el recálculo usa la nueva fecha de egreso'
);

-- RN-VAC-12: un saldo con solicitudes aprobadas conserva sus días.
INSERT INTO public.solicitudes_vacaciones (empleado_id, anio_periodo, fecha_desde, fecha_hasta, dias, estado)
SELECT id, 2025, '2026-01-05', '2026-01-08', 4, 'APROBADA'
FROM public.empleados WHERE dni = '00000102';
UPDATE public.empleados SET fecha_egreso = '2025-12-15' WHERE dni = '00000102';
SELECT is(private.calcular_saldos_vacaciones(2025), NULL, 'RN-VAC-12: el cálculo no falla con solicitudes aprobadas');
SELECT results_eq(
  $$ SELECT s.dias_corresponden, s.dias_trabajados
     FROM public.vacaciones_saldos s JOIN public.empleados e ON e.id = s.empleado_id
     WHERE e.dni = '00000102' AND s.anio_periodo = 2025 $$,
  $$ VALUES (9::smallint, 184::smallint) $$,
  'RN-VAC-12: no recalcula un saldo con solicitudes aprobadas'
);
SELECT results_eq(
  $$ SELECT s.dias_corresponden, s.dias_usados, s.dias_pendientes
     FROM private.consultar_saldos_vacaciones(2025) s
     WHERE s.legajo = (SELECT legajo FROM public.empleados WHERE dni = '00000102') $$,
  $$ VALUES (9::smallint, 4::integer, 5::integer) $$,
  'UC-23: la consulta descuenta las solicitudes aprobadas'
);

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT is(private.calcular_saldos_vacaciones(2025), 'AUT-SIN-PERMISO', 'UC-23: un jefe no calcula saldos');
SELECT is(
  (SELECT count(*) FROM private.consultar_saldos_vacaciones(2025)),
  0::bigint, 'UC-23: un jefe no consulta saldos'
);

SELECT ok(
  has_function_privilege('rrhh_app', 'private.calcular_saldos_vacaciones(integer)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.consultar_saldos_vacaciones(integer)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'private.calcular_saldos_vacaciones(integer)', 'EXECUTE')
  AND NOT has_table_privilege('rrhh_app', 'public.vacaciones_saldos', 'INSERT')
  AND NOT has_table_privilege('rrhh_app', 'public.solicitudes_vacaciones', 'SELECT'),
  'UC-23: el rol de aplicación solo accede mediante las funciones protegidas'
);

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(
  private.registrar_baja_empleado((SELECT id FROM public.empleados WHERE dni = '00000105'), '2025-06-30', 'Renuncia'),
  NULL, 'UC-10: RRHH registra la baja'
);
SELECT results_eq(
  $$ SELECT s.dias_corresponden, s.anios_antiguedad, s.dias_trabajados
     FROM public.vacaciones_saldos s JOIN public.empleados e ON e.id = s.empleado_id
     WHERE e.dni = '00000105' AND s.anio_periodo = 2025 $$,
  $$ VALUES (9::smallint, 0::smallint, 181::smallint) $$,
  'T4.2: la baja calcula el saldo del período en curso'
);

-- La baja tampoco recalcula un saldo con solicitudes aprobadas.
SELECT is(private.calcular_saldos_vacaciones(2025), NULL, 'UC-23: calcula el saldo del empleado que egresa');
INSERT INTO public.solicitudes_vacaciones (empleado_id, anio_periodo, fecha_desde, fecha_hasta, dias, estado)
SELECT id, 2025, '2026-02-02', '2026-02-04', 3, 'APROBADA'
FROM public.empleados WHERE dni = '00000106';
SELECT is(
  private.registrar_baja_empleado((SELECT id FROM public.empleados WHERE dni = '00000106'), '2025-06-30', 'Renuncia'),
  NULL, 'UC-10: RRHH registra la segunda baja'
);
SELECT results_eq(
  $$ SELECT s.dias_corresponden, s.dias_trabajados
     FROM public.vacaciones_saldos s JOIN public.empleados e ON e.id = s.empleado_id
     WHERE e.dni = '00000106' AND s.anio_periodo = 2025 $$,
  $$ VALUES (14::smallint, 365::smallint) $$,
  'RN-VAC-12: la baja no recalcula un saldo con solicitudes aprobadas'
);

-- Sin escala no se puede calcular un año completo y no se escriben filas.
DELETE FROM public.escalas_antiguedad;
SELECT is(private.calcular_saldos_vacaciones(2024), 'VAC-ESCALA-INCOMPLETA',
  'RN-VAC-03: informa si la escala no cubre una antigüedad');
SELECT is(
  (SELECT count(*) FROM public.vacaciones_saldos WHERE anio_periodo = 2024),
  0::bigint, 'UC-23: no deja saldos a medio calcular'
);
SELECT is(private.calcular_saldos_vacaciones(1800), 'VAC-PERIODO-INVALIDO',
  'UC-23: rechaza un período inválido');

SELECT * FROM finish();
ROLLBACK;
