BEGIN;
SELECT plan(16);

INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT v.dni, v.nombres, v.apellido, v.ingreso::date, f.id
FROM (VALUES
  ('00000201', 'Solicitante', 'Prueba T4.3', '2020-01-01'),
  ('00000202', 'SinSaldo', 'Prueba T4.3', '2020-01-01')
) v(dni, nombres, apellido, ingreso)
CROSS JOIN (SELECT id FROM public.formas_pago ORDER BY id LIMIT 1) f;

INSERT INTO public.vacaciones_saldos (empleado_id, anio_periodo, dias_corresponden, anios_antiguedad, dias_trabajados)
SELECT id, 2025, 21, 6, 365 FROM public.empleados WHERE dni = '00000201';
INSERT INTO public.solicitudes_vacaciones (empleado_id, anio_periodo, fecha_desde, fecha_hasta, dias, estado)
SELECT id, 2025, '2026-02-02', '2026-02-05', 4, 'APROBADA' FROM public.empleados WHERE dni = '00000201';

SELECT set_config('test.empleado_t43', (SELECT id::text FROM public.empleados WHERE dni = '00000201'), true);
SELECT set_config('test.empleado_t43_sin_saldo', (SELECT id::text FROM public.empleados WHERE dni = '00000202'), true);
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);

SELECT is(
  private.solicitar_vacaciones(current_setting('test.empleado_t43')::bigint, 2025, '2026-07-06', '2026-07-10', 'Descanso'),
  NULL, 'UC-24: RRHH solicita vacaciones para un empleado'
);
SELECT is(
  (SELECT dias FROM public.solicitudes_vacaciones WHERE empleado_id = current_setting('test.empleado_t43')::bigint AND estado = 'SOLICITADA'),
  5::smallint, 'RN-VAC-07: guarda los días corridos, incluidas ambas fechas'
);
SELECT is(
  private.solicitar_vacaciones(current_setting('test.empleado_t43_sin_saldo')::bigint, 2025, '2026-07-06', '2026-07-07', NULL),
  'VAC-SALDO-NO-CALCULADO', 'UC-24: exige el saldo calculado del período'
);
SELECT is(
  private.solicitar_vacaciones(current_setting('test.empleado_t43')::bigint,
    (EXTRACT(YEAR FROM CURRENT_TIMESTAMP AT TIME ZONE 'America/Argentina/Buenos_Aires'))::integer + 1,
    '2027-01-04', '2027-01-05', NULL),
  'VAC-PERIODO-NO-DISPONIBLE', 'RN-VAC-05: no se pide un período que todavía no se puede usar'
);
SELECT is(
  private.solicitar_vacaciones(current_setting('test.empleado_t43')::bigint, 2025, '2026-08-03', '2026-08-20', NULL),
  'VAC-SALDO-INSUFICIENTE', 'UC-24: no pide más días que los pendientes del saldo'
);
SELECT is(
  private.solicitar_vacaciones(current_setting('test.empleado_t43')::bigint, 2025, '2026-08-10', '2026-08-09', NULL),
  'VAC-FECHAS-INVALIDAS', 'RN-VAC-06: rechaza un rango invertido'
);
SELECT is(
  (SELECT count(*) FROM public.solicitudes_vacaciones WHERE empleado_id = current_setting('test.empleado_t43')::bigint AND estado = 'SOLICITADA'),
  1::bigint, 'UC-24: los pedidos rechazados no quedan guardados'
);

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(
  private.solicitar_vacaciones(current_setting('test.empleado_t43')::bigint, 2025, '2026-09-07', '2026-09-08', NULL),
  'AUT-FUERA-DE-ALCANCE', 'UC-24: un empleado no pide vacaciones para otro'
);

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT is(
  private.solicitar_vacaciones(current_setting('test.empleado_t43')::bigint, 2025, '2026-09-07', '2026-09-08', NULL),
  'AUT-SIN-PERMISO', 'UC-24: un jefe no solicita vacaciones'
);

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT ok(
  (private.vacaciones_para_solicitar(current_setting('test.empleado_t43')::bigint) -> 'saldos') @> '[{"anioPeriodo":2025,"diasPendientes":17,"disponible":true}]'::jsonb
  AND (private.vacaciones_para_solicitar(current_setting('test.empleado_t43')::bigint) -> 'solicitudes') @> '[{"dias":4,"estado":"APROBADA"}]'::jsonb,
  'UC-24: la consulta devuelve el saldo pendiente y las solicitudes del empleado'
);
SELECT is(
  private.vacaciones_para_solicitar(NULL),
  NULL, 'UC-24: sin legajo vinculado no hay vacaciones propias para mostrar'
);

UPDATE public.empleados SET usuario_id = '00000000-0000-4000-8000-000000000105' WHERE dni = '00000201';
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(
  private.solicitar_vacaciones(current_setting('test.empleado_t43')::bigint, 2025, '2026-10-05', '2026-10-06', NULL),
  NULL, 'UC-24: el empleado solicita vacaciones para sí'
);
SELECT ok(
  (SELECT solicitada_por FROM public.solicitudes_vacaciones
   WHERE empleado_id = current_setting('test.empleado_t43')::bigint AND fecha_desde = '2026-10-05')
    = '00000000-0000-4000-8000-000000000105'::uuid,
  'M1.4 · RN-AUD-02: la autogestión audita al propio empleado como actor de la carga'
);

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000101', true);
SELECT is(
  private.solicitar_vacaciones(current_setting('test.empleado_t43')::bigint, 2025, '2026-11-02', '2026-11-06', 'Cargada por Admin'),
  NULL, 'M1.4 · UC-24: Admin carga vacaciones pendientes para otro empleado'
);
SELECT ok(
  (SELECT solicitada_por FROM public.solicitudes_vacaciones
   WHERE empleado_id = current_setting('test.empleado_t43')::bigint AND fecha_desde = '2026-11-02')
    = '00000000-0000-4000-8000-000000000101'::uuid
  AND (SELECT solicitada_en IS NOT NULL AND estado = 'SOLICITADA' AND dias = 5
       FROM public.solicitudes_vacaciones
       WHERE empleado_id = current_setting('test.empleado_t43')::bigint AND fecha_desde = '2026-11-02'),
  'M1.4 · RN-AUD-02/RN-VAC-07: la carga de Admin audita actor y empleado, queda pendiente con días corridos'
);
SELECT ok(
  EXISTS (
    SELECT 1 FROM jsonb_array_elements(private.solicitudes_en_revision('pendientes')) AS el
    WHERE (el ->> 'id')::bigint = (
      SELECT id FROM public.solicitudes_vacaciones
      WHERE empleado_id = current_setting('test.empleado_t43')::bigint AND fecha_desde = '2026-11-02')
  ),
  'M1.4 · UC-25: la solicitud cargada por Admin aparece en la cola de revisión'
);

SELECT * FROM finish();
ROLLBACK;
