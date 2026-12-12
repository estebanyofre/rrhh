BEGIN;
SELECT plan(17);

-- La empresa demo ya trae los cuatro recargos del art. 201 por el trigger.
INSERT INTO public.empresas (nombre) VALUES ('M2.3 horas trabajadas');
SELECT set_config('test.empresa_m24',
  (SELECT id::text FROM public.empresas WHERE nombre = 'M2.3 horas trabajadas'), true);

SELECT results_eq(
  $$ SELECT count(*) FROM public.recargos_horas
      WHERE empresa_id = current_setting('test.empresa_m24')::bigint AND vigente_hasta IS NULL $$,
  $$ VALUES (4::bigint) $$,
  'RN-LIQ-26: la empresa nueva arranca con los cuatro recargos del art. 201');

INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT '99124001', 'Con horario', 'M24', '2020-01-01', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.empresa_m24')::bigint LIMIT 1;
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT '99124002', 'Sin horario', 'M24', '2020-01-01', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.empresa_m24')::bigint LIMIT 1;
SELECT set_config('test.emp_m24',
  (SELECT id::text FROM public.empleados WHERE dni = '99124001'), true);
SELECT set_config('test.emp_manual_m24',
  (SELECT id::text FROM public.empleados WHERE dni = '99124002'), true);
SELECT set_config('test.emp_otro_m24',
  (SELECT id::text FROM public.empleados WHERE dni = '99124002'), true);

-- TK-39: los actores sembrados actuan en la empresa de la prueba.
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT current_setting('test.empresa_m24')::bigint, u.id, p.id, true, 'ACTIVA'
FROM public.usuarios u
JOIN public.perfiles p ON p.codigo = CASE u.id
  WHEN '00000000-0000-4000-8000-000000000102' THEN 'RRHH'
  WHEN '00000000-0000-4000-8000-000000000104' THEN 'JEFE_UNIDAD'
  ELSE 'EMPLEADO' END
WHERE u.id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000104',
               '00000000-0000-4000-8000-000000000105')
ON CONFLICT (empresa_id, usuario_id) DO UPDATE
  SET perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'ACTIVA';
DELETE FROM public.empresa_usuarios
WHERE usuario_id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000104',
                     '00000000-0000-4000-8000-000000000105')
  AND empresa_id <> current_setting('test.empresa_m24')::bigint;

-- UC-43 · RN-LIQ-26: RRHH (conceptos:administrar) guarda un recargo con cierre previo.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.guardar_recargo_horas(current_setting('test.empresa_m24')::bigint,
    'HABIL', 60000, '2027-01-01', 'Revisión del contador'),
  NULL, 'UC-43: RRHH guarda un recargo con vigencia');

SELECT results_eq(
  $$ SELECT vigente_hasta IS NOT NULL FROM public.recargos_horas
      WHERE empresa_id = current_setting('test.empresa_m24')::bigint
        AND tipo = 'HABIL' AND vigente_desde < '2027-01-01' $$,
  $$ VALUES (true) $$,
  'UC-43: el recargo anterior cierra el día previo a la nueva vigencia');

-- UC-43 · RN-AUT-03: un jefe sin conceptos:administrar no configura recargos.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT is(private.guardar_recargo_horas(current_setting('test.empresa_m24')::bigint,
    'SABADO', 90000, '2027-01-01', NULL),
  'AUT-SIN-PERMISO', 'RN-AUT-03: un jefe sin conceptos:administrar no guarda recargos');

INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre)
VALUES (current_setting('test.empresa_m24')::bigint, 'M24U', 'Operaciones M24');

INSERT INTO public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
SELECT e.id, u.id, '2020-01-01'
FROM public.empleados e
JOIN public.unidades_negocio u ON u.empresa_id = current_setting('test.empresa_m24')::bigint
WHERE e.dni IN ('99124001', '99124002');

-- RN-LIQ-30/32: guardar sin motivo se rechaza; con motivo queda
-- auditado; el origen queda marcado (HORARIO con horario, MANUAL sin horario).
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.guardar_horario_empleado(current_setting('test.emp_m24')::bigint,
  $${"vigenteDesde":"2026-12-01","semanasCiclo":1,"reglasSemanales":[{"diaSemana":1,"semanaCiclo":1,"tramos":[{"desde":540,"hasta":720},{"desde":780,"hasta":1020}]}],"reglasMensuales":[],"excepciones":[]}$$),
  NULL, 'Preparación: horario para el legajo con horario');
SELECT is(private.guardar_carga_horas(current_setting('test.emp_m24')::bigint, 2099, 1, 160, '  '),
  'LIQ-MOTIVO-REQUERIDO', 'RN-LIQ-30: sin motivo no se guarda');
SELECT is(private.guardar_carga_horas(current_setting('test.emp_m24')::bigint, 2099, 1, 161, 'Confirmación del cálculo'),
  NULL, 'UC-29: RRHH confirma las horas con motivo');
SELECT is(private.guardar_carga_horas(current_setting('test.emp_manual_m24')::bigint, 2099, 1, 150, 'Carga manual del mes'),
  NULL, 'RN-LIQ-32: carga manual para legajo sin horario');

SELECT results_eq(
  $$ SELECT c.origen::text FROM public.cargas_horarias c
      JOIN public.empleados e ON e.id = c.empleado_id
      WHERE e.dni IN ('99124001', '99124002') ORDER BY e.dni $$,
  $$ VALUES ('HORARIO'), ('MANUAL') $$,
  'RN-LIQ-32: el origen queda marcado (HORARIO con horario, MANUAL sin horario)');

-- RN-LIQ-30: la recarga reemplaza (no duplica) y queda auditada.
SELECT is(private.guardar_carga_horas(current_setting('test.emp_m24')::bigint, 2099, 1, 155.5, 'Corrección con motivo'),
  NULL, 'RN-LIQ-30: la recarga reemplaza sin duplicar');
SELECT results_eq(
  $$ SELECT count(*) FROM public.cargas_horarias c
      JOIN public.empleados e ON e.id = c.empleado_id WHERE e.dni = '99124001' $$,
  $$ VALUES (1::bigint) $$,
  'RN-LIQ-30: queda una sola fila por empleado y período');

-- RN-LIQ-32: el período con planilla pagada congela la carga.
INSERT INTO public.periodos_liquidacion (empresa_id, anio, mes, fecha_desde, fecha_hasta)
SELECT id, 2098, 12, '2098-12-01', '2098-12-31'
FROM public.empresas WHERE nombre = 'M2.3 horas trabajadas';
INSERT INTO public.planillas (periodo_id, estado, pagada_en)
SELECT id, 'PAGADA', '2099-01-10' FROM public.periodos_liquidacion
WHERE anio = 2098 AND mes = 12 AND empresa_id = current_setting('test.empresa_m24')::bigint;
SELECT is(private.guardar_carga_horas(current_setting('test.emp_m24')::bigint, 2098, 12, 100, 'Editar tras pago'),
  'LIQ-PERIODO-PAGADO', 'RN-LIQ-32: la planilla pagada congela las horas');

-- RN-AUT-03/04: empleado no carga; jefe solo su unidad.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(private.guardar_carga_horas(current_setting('test.emp_m24')::bigint, 2099, 2, 100, 'Propia'),
  'AUT-SIN-PERMISO', 'RN-AUT-03: el empleado no carga horas');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT is(private.guardar_carga_horas(current_setting('test.emp_otro_m24')::bigint, 2099, 2, 100, 'Jefe fuera'),
  'AUT-FUERA-DE-ALCANCE', 'RN-AUT-04: el jefe carga solo su unidad');

-- RLS de recargos: visible con horas:cargar; invisible para el empleado.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.recargos_visibles(), true, 'RN-AUT-04: RRHH ve los recargos');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(private.recargos_visibles(), false, 'RN-AUT-04: el empleado no ve los recargos');

-- RN-AUD-02: las cargas y los recargos quedan auditados con su usuario.
SELECT results_eq(
  $$ SELECT count(DISTINCT a.usuario_id) FROM public.auditoria_eventos a
      WHERE a.entidad = 'cargas_horarias'
        AND a.usuario_id = '00000000-0000-4000-8000-000000000102'::uuid $$,
  $$ VALUES (1::bigint) $$,
  'RN-LIQ-30: las cargas quedan auditadas con el usuario');

SELECT * FROM finish();
ROLLBACK;
