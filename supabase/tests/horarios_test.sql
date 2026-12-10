BEGIN;
SELECT plan(21);

INSERT INTO public.empresas (nombre) VALUES ('M2.1 horarios');
SELECT set_config('test.empresa_m21',
  (SELECT id::text FROM public.empresas WHERE nombre = 'M2.1 horarios'), true);

INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id, usuario_id)
SELECT '99122001', 'Con horario', 'M21', '2020-01-01', id, '00000000-0000-4000-8000-000000000105'
FROM public.formas_pago WHERE empresa_id = current_setting('test.empresa_m21')::bigint LIMIT 1;
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT '99122002', 'Sin horario', 'M21', '2020-01-01', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.empresa_m21')::bigint LIMIT 1;
SELECT set_config('test.emp_con_horario',
  (SELECT id::text FROM public.empleados WHERE dni = '99122001'), true);
SELECT set_config('test.emp_sin_horario',
  (SELECT id::text FROM public.empleados WHERE dni = '99122002'), true);

-- UC-41 · RN-HOR-01/02/05/08: RRHH guarda una vigencia completa con regla
-- semanal, regla mensual y una excepción de feriado.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.guardar_horario_empleado(
    current_setting('test.emp_con_horario')::bigint,
    '{"vigenteDesde":"2026-01-05","semanasCiclo":1,
      "reglasSemanales":[{"diaSemana":1,"semanaCiclo":1,"tramos":[{"desde":540,"hasta":720},{"desde":780,"hasta":1020}]}],
      "reglasMensuales":[{"diaSemana":6,"ocurrencia":2,"tramos":[{"desde":480,"hasta":780}]}],
      "excepciones":[{"fecha":"2026-01-06","sinJornada":true,"tramos":[]}]}'),
  NULL, 'UC-41: RRHH guarda la primera vigencia de horario');

SELECT results_eq(
  $$ SELECT count(*) FROM public.empleado_horarios
      WHERE empleado_id = current_setting('test.emp_con_horario')::bigint $$,
  $$ VALUES (1::bigint) $$, 'RN-HOR-01: queda una sola vigencia');

SELECT results_eq(
  $$ SELECT r.tipo::text, r.dia_semana, r.semana_ciclo, r.ocurrencia, count(t.id)::bigint
      FROM public.empleado_horario_reglas r
      JOIN public.empleado_horarios h ON h.id = r.horario_id
      LEFT JOIN public.empleado_horario_tramos t ON t.regla_id = r.id
      WHERE h.empleado_id = current_setting('test.emp_con_horario')::bigint
      GROUP BY r.tipo, r.dia_semana, r.semana_ciclo, r.ocurrencia ORDER BY r.tipo $$,
  $$ VALUES ('SEMANAL', 1::smallint, 1::smallint, NULL::smallint, 2::bigint),
            ('MENSUAL', 6::smallint, NULL::smallint, 2::smallint, 1::bigint) $$,
  'RN-HOR-02/05: las reglas guardan día, semana u ocurrencia y sus tramos');

SELECT results_eq(
  $$ SELECT sin_jornada FROM public.empleado_horario_excepciones
      WHERE horario_id = (SELECT id FROM public.empleado_horarios
        WHERE empleado_id = current_setting('test.emp_con_horario')::bigint)
        AND fecha = '2026-01-06' $$,
  $$ VALUES (true) $$, 'RN-HOR-08: la excepción de feriado queda guardada sin jornada');

-- UC-41 · RN-HOR-01: una segunda vigencia posterior cierra la abierta el día previo.
SELECT is(private.guardar_horario_empleado(
    current_setting('test.emp_con_horario')::bigint,
    '{"vigenteDesde":"2027-01-04","semanasCiclo":1,"reglasSemanales":[],"reglasMensuales":[],"excepciones":[]}'),
  NULL, 'UC-41: RRHH guarda la segunda vigencia');

SELECT results_eq(
  $$ SELECT vigente_desde, vigente_hasta FROM public.empleado_horarios
      WHERE empleado_id = current_setting('test.emp_con_horario')::bigint ORDER BY vigente_desde $$,
  $$ VALUES ('2026-01-05'::date, '2027-01-03'::date), ('2027-01-04'::date, NULL::date) $$,
  'RN-HOR-01: la vigencia anterior cierra el día previo a la nueva');

-- RN-HOR-01: una vigencia que empieza antes de la abierta se solapa y se rechaza.
SELECT is(private.guardar_horario_empleado(
    current_setting('test.emp_con_horario')::bigint,
    '{"vigenteDesde":"2026-06-01","semanasCiclo":1,"reglasSemanales":[],"reglasMensuales":[],"excepciones":[]}'),
  'HOR-VIGENCIA-SOLAPADA', 'RN-HOR-01: se rechaza la vigencia solapada');

-- RN-HOR-08: excepción sobre la vigencia abierta, dentro de sus fechas.
SELECT is(private.excepcion_horario(
    current_setting('test.emp_con_horario')::bigint, '2027-01-06', true, '[]'),
  NULL, 'UC-41: RRHH agrega un feriado a la vigencia abierta');

-- RN-HOR-08: agregar sobre la misma fecha la reemplaza (cambiar).
SELECT is(private.excepcion_horario(
    current_setting('test.emp_con_horario')::bigint, '2027-01-06', false,
    '[{"desde":480,"hasta":780}]'),
  NULL, 'RN-HOR-08: agregar sobre la misma fecha reemplaza la excepción');

SELECT results_eq(
  $$ SELECT sin_jornada, (SELECT count(*) FROM public.empleado_horario_tramos t
      WHERE t.excepcion_id = x.id) FROM public.empleado_horario_excepciones x
      WHERE horario_id = (SELECT id FROM public.empleado_horarios
        WHERE empleado_id = current_setting('test.emp_con_horario')::bigint AND vigente_hasta IS NULL) $$,
  $$ VALUES (false, 1::bigint) $$, 'RN-HOR-08: la excepción reemplazada queda con tramos propios');

-- RN-HOR-08: la excepción fuera de la vigencia se rechaza.
SELECT is(private.excepcion_horario(
    current_setting('test.emp_con_horario')::bigint, '2026-12-31', true, '[]'),
  'HOR-EXCEPCION-INVALIDA', 'RN-HOR-08: la excepción debe caer dentro de la vigencia abierta');

-- UC-41: quitar la excepción puntual; quitar lo inexistente se informa.
SELECT is(private.quitar_excepcion_horario(
    current_setting('test.emp_con_horario')::bigint, '2027-01-06'),
  NULL, 'RN-HOR-08: RRHH quita la excepción');
SELECT is(private.quitar_excepcion_horario(
    current_setting('test.emp_con_horario')::bigint, '2027-01-06'),
  'HOR-EXCEPCION-INEXISTENTE', 'RN-HOR-08: quitar una excepción inexistente se rechaza');

-- RN-HOR-09: sin horario configurado no hay vigencia abierta para excepciones.
SELECT is(private.excepcion_horario(
    current_setting('test.emp_sin_horario')::bigint, '2027-01-06', true, '[]'),
  'HOR-SIN-HORARIO', 'RN-HOR-09: sin horario configurado no se agregan excepciones');

-- RN-AUT-03: Finanzas y el propio empleado no pueden escribir el horario.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000103', true);
SELECT is(private.guardar_horario_empleado(
    current_setting('test.emp_con_horario')::bigint,
    '{"vigenteDesde":"2028-01-03","semanasCiclo":1,"reglasSemanales":[],"reglasMensuales":[],"excepciones":[]}'),
  'AUT-SIN-PERMISO', 'RN-AUT-03: Finanzas no puede guardar horarios');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(private.excepcion_horario(
    current_setting('test.emp_con_horario')::bigint, '2027-01-07', true, '[]'),
  'AUT-SIN-PERMISO', 'RN-AUT-03: el empleado no puede agregar excepciones');

-- RLS: el empleado ve solo el horario de su legajo; RRHH ve los dos.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT results_eq(
  $$ SELECT count(*) FROM public.empleado_horarios
      WHERE empleado_id = current_setting('test.emp_con_horario')::bigint $$,
  $$ VALUES (2::bigint) $$,
  'RN-AUT-04: el empleado ve el horario de su propio legajo');
SELECT results_eq(
  $$ SELECT count(*) FROM public.empleado_horarios
      WHERE empleado_id = current_setting('test.emp_sin_horario')::bigint $$,
  $$ VALUES (0::bigint) $$,
  'RN-AUT-04: el empleado no ve el horario de otro legajo');

-- RN-HOR-10 · RN-AUD-02: los cambios de horario quedan auditados con el actor.
-- El conteo se acota a las vigencias creadas dentro de este test (los tres
-- eventos: insert de la primera, update del cierre e insert de la segunda),
-- para que filas de auditoría de otras corridas no contaminen el resultado.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT results_eq(
  $$ SELECT count(*) FROM public.auditoria_eventos a
      WHERE a.entidad = 'empleado_horarios'
        AND a.usuario_id = '00000000-0000-4000-8000-000000000102'::uuid
        AND a.entidad_id IN (SELECT id FROM public.empleado_horarios
          WHERE empleado_id = current_setting('test.emp_con_horario')::bigint) $$,
  $$ VALUES (3::bigint) $$,
  'RN-HOR-10: cada guardado y cierre de vigencia queda auditado con el usuario');

-- RN-HOR-02: la base rechaza un tramo con hora desde igual a hasta.
SELECT lives_ok(
  $$ INSERT INTO public.empleado_horario_tramos (regla_id, minuto_desde, minuto_hasta)
      SELECT id, 540, 720 FROM public.empleado_horario_reglas LIMIT 1 $$,
  'RN-HOR-02: un tramo válido se inserta');
DO $bloque$
DECLARE
  rechazado boolean := false;
BEGIN
  BEGIN
    INSERT INTO public.empleado_horario_tramos (regla_id, minuto_desde, minuto_hasta)
      SELECT id, 540, 540 FROM public.empleado_horario_reglas LIMIT 1;
  EXCEPTION WHEN check_violation THEN rechazado := true;
  END;
  IF NOT rechazado THEN
    RAISE EXCEPTION 'La base no rechazó el tramo vacío';
  END IF;
END
$bloque$;
SELECT ok(true, 'RN-HOR-02: la base rechaza un tramo vacío');

SELECT * FROM finish();
ROLLBACK;
