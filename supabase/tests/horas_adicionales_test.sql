BEGIN;
SELECT plan(18);

INSERT INTO public.empresas (nombre) VALUES ('M2.2 horas adicionales');
SELECT set_config('test.empresa_m22',
  (SELECT id::text FROM public.empresas WHERE nombre = 'M2.2 horas adicionales'), true);

INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre)
SELECT id, 'M22U1', 'Depósito M22' FROM public.empresas WHERE nombre = 'M2.2 horas adicionales';
SELECT set_config('test.unidad_m22',
  (SELECT id::text FROM public.unidades_negocio WHERE codigo = 'M22U1'), true);

INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT '99122011', 'Con horas', 'M22', '2020-01-01', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.empresa_m22')::bigint LIMIT 1;
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT '99122012', 'Otro', 'M22', '2020-01-01', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.empresa_m22')::bigint LIMIT 1;
SELECT set_config('test.emp_m22',
  (SELECT id::text FROM public.empleados WHERE dni = '99122011'), true);
SELECT set_config('test.emp_otro_m22',
  (SELECT id::text FROM public.empleados WHERE dni = '99122012'), true);

INSERT INTO public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
VALUES (current_setting('test.emp_m22')::bigint, current_setting('test.unidad_m22')::bigint, '2020-01-01');
-- TK-39: los actores sembrados actuan en la empresa de la prueba.
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT current_setting('test.empresa_m22')::bigint, u.id, p.id, true, 'ACTIVA'
FROM public.usuarios u
JOIN public.perfiles p ON p.codigo = CASE u.id
  WHEN '00000000-0000-4000-8000-000000000102' THEN 'RRHH'
  WHEN '00000000-0000-4000-8000-000000000103' THEN 'FINANZAS'
  WHEN '00000000-0000-4000-8000-000000000104' THEN 'JEFE_UNIDAD'
  ELSE 'EMPLEADO' END
WHERE u.id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000103',
               '00000000-0000-4000-8000-000000000104', '00000000-0000-4000-8000-000000000105')
ON CONFLICT (empresa_id, usuario_id) DO UPDATE
  SET perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'ACTIVA';
DELETE FROM public.empresa_usuarios
WHERE usuario_id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000103',
                     '00000000-0000-4000-8000-000000000104', '00000000-0000-4000-8000-000000000105')
  AND empresa_id <> current_setting('test.empresa_m22')::bigint;

INSERT INTO public.usuario_unidad_negocio (empresa_id, usuario_id, unidad_negocio_id)
VALUES (current_setting('test.empresa_m22')::bigint,
        '00000000-0000-4000-8000-000000000104'::uuid, current_setting('test.unidad_m22')::bigint);

-- UC-42 · RN-HOR-11: RRHH carga minutos adicionales.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.guardar_horas_adicionales(
    current_setting('test.emp_m22')::bigint, '2026-12-15'::date, 'MINUTOS', 120::smallint, NULL::smallint, NULL::smallint, 'Cobertura de ausencia'),
  NULL, 'UC-42: RRHH carga minutos adicionales');

-- RN-HOR-11 · anti-reintento: la carga idéntica se rechaza.
SELECT is(private.guardar_horas_adicionales(
    current_setting('test.emp_m22')::bigint, '2026-12-15'::date, 'MINUTOS', 120::smallint, NULL::smallint, NULL::smallint, 'Cobertura de ausencia'),
  'HOR-HORA-DUPLICADA', 'RN-HOR-11: la carga idéntica no se duplica por reintento');

-- RN-HOR-11: un tramo diurno se guarda y su solape se rechaza.
SELECT is(private.guardar_horas_adicionales(
    current_setting('test.emp_m22')::bigint, '2026-12-16'::date, 'TRAMO', NULL::smallint, 540::smallint, 720::smallint, 'Apoyo en campaña'),
  NULL, 'UC-42: RRHH carga un tramo diurno');
SELECT is(private.guardar_horas_adicionales(
    current_setting('test.emp_m22')::bigint, '2026-12-16'::date, 'TRAMO', NULL::smallint, 660::smallint, 780::smallint, 'Apoyo solapado'),
  'HOR-HORA-SOLAPADA', 'RN-HOR-11: el tramo solapado con otro de la fecha se rechaza');

-- RN-HOR-11: un tramo contiguo no se considera solapado y uno cruzado que toca
-- el diurno sí.
SELECT is(private.guardar_horas_adicionales(
    current_setting('test.emp_m22')::bigint, '2026-12-16'::date, 'TRAMO', NULL::smallint, 720::smallint, 900::smallint, 'Continuación del apoyo'),
  NULL, 'RN-HOR-11: un tramo contiguo no solapa');
SELECT is(private.guardar_horas_adicionales(
    current_setting('test.emp_m22')::bigint, '2026-12-16'::date, 'TRAMO', NULL::smallint, 660::smallint, 60::smallint, 'Nocturno que pisa el diurno'),
  'HOR-HORA-SOLAPADA', 'RN-HOR-11: el tramo cruzado que pisa un diurno de la fecha se rechaza');

-- RN-AUT-03: Finanzas y el propio empleado no cargan horas adicionales.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000103', true);
SELECT is(private.guardar_horas_adicionales(
    current_setting('test.emp_m22')::bigint, '2026-12-17'::date, 'MINUTOS', 60::smallint, NULL::smallint, NULL::smallint, 'Extra'),
  'AUT-SIN-PERMISO', 'RN-AUT-03: Finanzas no puede cargar horas adicionales');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(private.guardar_horas_adicionales(
    current_setting('test.emp_m22')::bigint, '2026-12-17'::date, 'MINUTOS', 60::smallint, NULL::smallint, NULL::smallint, 'Extra'),
  'AUT-SIN-PERMISO', 'RN-AUT-03: el empleado no puede cargar horas adicionales');

-- RN-AUT-04: un jefe sin la unidad en su alcance queda fuera; con la unidad, entra.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT is(private.guardar_horas_adicionales(
    current_setting('test.emp_otro_m22')::bigint, '2026-12-17'::date, 'MINUTOS', 60::smallint, NULL::smallint, NULL::smallint, 'Extra jefe'),
  'AUT-FUERA-DE-ALCANCE', 'RN-AUT-04: el jefe no carga fuera de su unidad');
SELECT is(private.guardar_horas_adicionales(
    current_setting('test.emp_m22')::bigint, '2026-12-17'::date, 'MINUTOS', 60::smallint, NULL::smallint, NULL::smallint, 'Extra de su unidad'),
  NULL, 'RN-AUT-04: el jefe carga para su unidad');

-- RN-AUT-04: la visibilidad se resuelve con la función SECURITY DEFINER
-- (la política RLS se verifica en la suite de integración, como rrhh_app;
-- las consultas de este test corren como dueño y evitan RLS).
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.horas_adicionales_visible(current_setting('test.emp_m22')::bigint),
  true, 'RN-AUT-04: RRHH ve las cargas del legajo');
SELECT is(private.horas_adicionales_visible(current_setting('test.emp_otro_m22')::bigint),
  true, 'RN-AUT-04: RRHH ve los legajos de toda la empresa');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT is(private.horas_adicionales_visible(current_setting('test.emp_m22')::bigint),
  true, 'RN-AUT-04: el jefe ve las cargas de su unidad');
SELECT is(private.horas_adicionales_visible(current_setting('test.emp_otro_m22')::bigint),
  false, 'RN-AUT-04: el jefe no ve los legajos fuera de su unidad');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(private.horas_adicionales_visible(current_setting('test.emp_m22')::bigint),
  false, 'RN-AUT-04: el empleado no ve horas adicionales');

-- RN-HOR-12 · RN-AUD-02: las cargas de RRHH y del jefe quedan auditadas.
SELECT results_eq(
  $$ SELECT count(DISTINCT a.usuario_id) FROM public.auditoria_eventos a
      WHERE a.entidad = 'horas_adicionales'
        AND a.entidad_id IN (SELECT id FROM public.horas_adicionales
          WHERE empleado_id = current_setting('test.emp_m22')::bigint)
        AND a.usuario_id IN ('00000000-0000-4000-8000-000000000102'::uuid,
                             '00000000-0000-4000-8000-000000000104'::uuid) $$,
  $$ VALUES (2::bigint) $$,
  'RN-HOR-12: las cargas quedan auditadas con el usuario que las hizo');

-- RN-HOR-11: la base rechaza una fila incoherente aunque se inserte por vía directa.
SELECT lives_ok(
  $$ INSERT INTO public.horas_adicionales (empleado_id, fecha, modo, minutos, motivo)
      VALUES (current_setting('test.emp_m22')::bigint, '2026-12-20', 'MINUTOS', 30, 'Directa') $$,
  'RN-HOR-11: una fila en minutos válida se inserta');
DO $bloque$
DECLARE
  rechazado boolean := false;
BEGIN
  BEGIN
    INSERT INTO public.horas_adicionales (empleado_id, fecha, modo, minutos, motivo)
      VALUES (current_setting('test.emp_m22')::bigint, '2026-12-20', 'MINUTOS', 0, 'Inválida');
  EXCEPTION WHEN check_violation THEN rechazado := true;
  END;
  IF NOT rechazado THEN
    RAISE EXCEPTION 'La base no rechazó los minutos en cero';
  END IF;
END
$bloque$;
SELECT ok(true, 'RN-HOR-11: la base rechaza una carga con minutos en cero');

SELECT * FROM finish();
ROLLBACK;
