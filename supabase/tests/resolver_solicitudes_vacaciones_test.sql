BEGIN;
SELECT plan(21);

INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre)
SELECT e.id, 'T44', 'Unidad T4.4' FROM public.empresas e ORDER BY e.id LIMIT 1;
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id, usuario_id)
SELECT '00000401', 'Revisada', 'Prueba T4.4', '2020-01-01', f.id, '00000000-0000-4000-8000-000000000105'
FROM (SELECT id FROM public.formas_pago ORDER BY id LIMIT 1) f;
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT '00000402', 'Ajena', 'Prueba T4.4', '2020-01-01', f.id
FROM (SELECT id FROM public.formas_pago ORDER BY id LIMIT 1) f;
INSERT INTO public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
SELECT e.id, u.id, '2020-01-01'
FROM public.empleados e, public.unidades_negocio u
WHERE e.dni = '00000401' AND u.codigo = 'T44';
INSERT INTO public.usuario_unidad_negocio (usuario_id, unidad_negocio_id)
SELECT '00000000-0000-4000-8000-000000000104', id FROM public.unidades_negocio WHERE codigo = 'T44';

INSERT INTO public.vacaciones_saldos (empleado_id, anio_periodo, dias_corresponden, anios_antiguedad, dias_trabajados)
SELECT id, 2025, 21, 6, 365 FROM public.empleados WHERE dni IN ('00000401', '00000402');

-- Solicitudes: aprobada pasada (4), futura (3), a resolver (5) y solapada (4), más una grande (17).
INSERT INTO public.solicitudes_vacaciones (empleado_id, anio_periodo, fecha_desde, fecha_hasta, dias, estado)
SELECT id, 2025, '2026-02-02', '2026-02-05', 4, 'APROBADA' FROM public.empleados WHERE dni = '00000401';
INSERT INTO public.solicitudes_vacaciones (empleado_id, anio_periodo, fecha_desde, fecha_hasta, dias, estado)
SELECT id, 2025, '2027-03-01', '2027-03-03', 3, 'APROBADA' FROM public.empleados WHERE dni = '00000401';
INSERT INTO public.solicitudes_vacaciones (empleado_id, anio_periodo, fecha_desde, fecha_hasta, dias, estado)
SELECT id, 2025, '2027-01-04', '2027-01-08', 5, 'SOLICITADA' FROM public.empleados WHERE dni = '00000401';
INSERT INTO public.solicitudes_vacaciones (empleado_id, anio_periodo, fecha_desde, fecha_hasta, dias, estado)
SELECT id, 2025, '2027-01-07', '2027-01-10', 4, 'SOLICITADA' FROM public.empleados WHERE dni = '00000401';
INSERT INTO public.solicitudes_vacaciones (empleado_id, anio_periodo, fecha_desde, fecha_hasta, dias, estado)
SELECT id, 2025, '2027-04-05', '2027-04-21', 17, 'SOLICITADA' FROM public.empleados WHERE dni = '00000401';
INSERT INTO public.solicitudes_vacaciones (empleado_id, anio_periodo, fecha_desde, fecha_hasta, dias, estado)
SELECT id, 2025, '2027-01-04', '2027-01-06', 3, 'SOLICITADA' FROM public.empleados WHERE dni = '00000402';

SELECT set_config('test.s1', (SELECT id::text FROM public.solicitudes_vacaciones WHERE empleado_id = (SELECT id FROM public.empleados WHERE dni = '00000401') AND fecha_desde = '2027-01-04'), true);
SELECT set_config('test.s2', (SELECT id::text FROM public.solicitudes_vacaciones WHERE empleado_id = (SELECT id FROM public.empleados WHERE dni = '00000401') AND fecha_desde = '2027-01-07'), true);
SELECT set_config('test.s3', (SELECT id::text FROM public.solicitudes_vacaciones WHERE empleado_id = (SELECT id FROM public.empleados WHERE dni = '00000401') AND fecha_desde = '2027-04-05'), true);
SELECT set_config('test.s_ajena', (SELECT id::text FROM public.solicitudes_vacaciones WHERE empleado_id = (SELECT id FROM public.empleados WHERE dni = '00000402')), true);
SELECT set_config('test.aprobada_pasada', (SELECT id::text FROM public.solicitudes_vacaciones WHERE empleado_id = (SELECT id FROM public.empleados WHERE dni = '00000401') AND estado = 'APROBADA' AND fecha_desde = '2026-02-02'), true);
SELECT set_config('test.aprobada_futura', (SELECT id::text FROM public.solicitudes_vacaciones WHERE empleado_id = (SELECT id FROM public.empleados WHERE dni = '00000401') AND estado = 'APROBADA' AND fecha_desde = '2027-03-01'), true);

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.aprobar_solicitud_vacaciones(current_setting('test.s1')::bigint, NULL::date, NULL::text), NULL, 'UC-25: RRHH aprueba la solicitud');
SELECT is(private.aprobar_solicitud_vacaciones(current_setting('test.s1')::bigint, NULL::date, NULL::text), 'VAC-TRANSICION-INVALIDA', 'UC-25: no aprueba dos veces');
SELECT is(private.aprobar_solicitud_vacaciones(current_setting('test.s2')::bigint, NULL::date, NULL::text), 'VAC-SOLAPADA', 'RN-VAC-09: no aprueba una solicitud solapada con una aprobada');
SELECT is(private.aprobar_solicitud_vacaciones(current_setting('test.s3')::bigint, NULL::date, NULL::text), 'VAC-SALDO-INSUFICIENTE', 'RN-VAC-08: no aprueba si supera el saldo disponible');
SELECT is(private.rechazar_solicitud_vacaciones(current_setting('test.s2')::bigint, '  '), 'VAC-MOTIVO-REQUERIDO', 'RN-VAC-10: rechazar exige motivo');
SELECT is(private.rechazar_solicitud_vacaciones(current_setting('test.s2')::bigint, 'Cubre el equipo'), NULL, 'UC-25: RRHH rechaza con motivo');
SELECT is(
  (SELECT motivo_rechazo FROM public.solicitudes_vacaciones WHERE id = current_setting('test.s2')::bigint),
  'Cubre el equipo', 'UC-25: el motivo de rechazo queda guardado'
);
SELECT throws_ok(
  $$ UPDATE public.solicitudes_vacaciones SET estado = 'APROBADA' WHERE id = current_setting('test.s2')::bigint $$,
  '23514', NULL, 'UC-25: la base impide reabrir una solicitud rechazada'
);

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT is(private.aprobar_solicitud_vacaciones(current_setting('test.s_ajena')::bigint, NULL::date, NULL::text), 'AUT-FUERA-DE-ALCANCE',
  'UC-25: el jefe no aprueba solicitudes fuera de sus unidades');

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(private.cancelar_solicitud_vacaciones(current_setting('test.aprobada_pasada')::bigint, NULL), 'VAC-TRANSICION-INVALIDA',
  'RN-VAC-11: el empleado no cancela una aprobada ya iniciada');
SELECT is(private.cancelar_solicitud_vacaciones(current_setting('test.aprobada_futura')::bigint, 'Cambio de planes'), NULL,
  'RN-VAC-11: el empleado cancela su aprobada antes del inicio');
SELECT is(private.cancelar_solicitud_vacaciones(current_setting('test.s_ajena')::bigint, NULL), 'AUT-FUERA-DE-ALCANCE',
  'UC-26: el empleado no cancela solicitudes ajenas');

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.cancelar_solicitud_vacaciones(current_setting('test.aprobada_pasada')::bigint, NULL), NULL,
  'RN-VAC-11: RRHH cancela en cualquier momento');
SELECT is(private.cancelar_solicitud_vacaciones(current_setting('test.s1')::bigint, NULL), NULL,
  'UC-26: RRHH cancela una aprobada futura y devuelve los días');
SELECT ok(
  EXISTS (
    SELECT 1 FROM jsonb_array_elements(private.solicitudes_en_revision('pendientes')) fila
    WHERE (fila ->> 'id')::bigint = current_setting('test.s_ajena')::bigint
  ),
  'UC-25: la cola de pendientes de RRHH incluye la solicitud sin resolver'
);

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(
  (SELECT count(*) FROM jsonb_array_elements(private.solicitudes_en_revision('pendientes'))),
  0::bigint, 'UC-25: un empleado sin permiso de aprobar no ve la cola de revisión'
);
SELECT ok(
  has_function_privilege('rrhh_app', 'private.aprobar_solicitud_vacaciones(bigint,date,text)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.rechazar_solicitud_vacaciones(bigint,text)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.cancelar_solicitud_vacaciones(bigint,text)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'private.aprobar_solicitud_vacaciones(bigint,date,text)', 'EXECUTE')
  AND NOT has_table_privilege('rrhh_app', 'public.solicitudes_vacaciones', 'UPDATE'),
  'UC-25/26: el rol de aplicación solo escribe mediante las funciones protegidas'
);

-- TK-71 · RN-VAC-17/18: el aviso se registra al aprobar y la novedad de inicio
-- reconcilia con las aprobadas del período.
INSERT INTO public.solicitudes_vacaciones (empleado_id, anio_periodo, fecha_desde, fecha_hasta, dias, estado)
SELECT id, 2025, '2027-02-01', '2027-02-07', 7, 'SOLICITADA' FROM public.empleados WHERE dni = '00000402';
SELECT set_config('test.s_aviso', (SELECT id::text FROM public.solicitudes_vacaciones
  WHERE empleado_id = (SELECT id FROM public.empleados WHERE dni = '00000402') AND fecha_desde = '2027-02-01'), true);
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.aprobar_solicitud_vacaciones(current_setting('test.s_aviso')::bigint, '2026-12-15', NULL),
  'VAC-AVISO-MEDIO-REQUERIDO', 'TK-71 · RN-VAC-17: el aviso exige fecha y medio');
SELECT is(private.aprobar_solicitud_vacaciones(current_setting('test.s_aviso')::bigint, '2026-12-01'::date, 'Escrita'),
  NULL, 'TK-71 · RN-VAC-17: RRHH aprueba registrando el aviso escrito');
SELECT ok(
  (SELECT aviso_fecha = '2026-12-01'::date AND aviso_medio = 'Escrita'
   FROM public.solicitudes_vacaciones WHERE id = current_setting('test.s_aviso')::bigint),
  'TK-71 · RN-VAC-17: fecha y medio del aviso quedan guardados en la solicitud'
);
SELECT results_eq(
  $$ SELECT count(*)::text FROM jsonb_array_elements(
      private.novedades_inicio_vacaciones('2027-01-01'::date, '2027-12-31'::date)) n
      WHERE (n ->> 'desde') = '2027-02-01' $$,
  $$ VALUES ('1') $$,
  'TK-71 · RN-VAC-18: la novedad de inicio incluye la aprobada del período'
);

SELECT * FROM finish();
ROLLBACK;
