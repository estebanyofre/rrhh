BEGIN;
SELECT plan(6);

INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre)
SELECT e.id, 'T45', 'Unidad T4.5' FROM public.empresas e ORDER BY e.id LIMIT 1;
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT v.dni, v.nombres, v.apellido, '2020-01-01', f.id
FROM (VALUES ('00000501', 'Ana', 'Calendario T4.5'), ('00000502', 'Bruno', 'Calendario T4.5')) v(dni, nombres, apellido)
CROSS JOIN (SELECT id FROM public.formas_pago ORDER BY id LIMIT 1) f;
INSERT INTO public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
SELECT e.id, u.id, '2020-01-01' FROM public.empleados e, public.unidades_negocio u
WHERE e.dni LIKE '000005%' AND u.codigo = 'T45';
INSERT INTO public.usuario_unidad_negocio (usuario_id, unidad_negocio_id)
SELECT '00000000-0000-4000-8000-000000000104', id FROM public.unidades_negocio WHERE codigo = 'T45';

INSERT INTO public.vacaciones_saldos (empleado_id, anio_periodo, dias_corresponden, anios_antiguedad, dias_trabajados)
SELECT id, 2025, 21, 6, 365 FROM public.empleados WHERE dni LIKE '000005%';
INSERT INTO public.solicitudes_vacaciones (empleado_id, anio_periodo, fecha_desde, fecha_hasta, dias, estado)
SELECT e.id, 2025, v.desde::date, v.hasta::date, (v.hasta::date - v.desde::date) + 1, v.estado::public.estado_solicitud
FROM public.empleados e
CROSS JOIN (VALUES
  ('00000501', '2027-01-04', '2027-01-08', 'APROBADA'),
  ('00000501', '2027-01-11', '2027-01-12', 'SOLICITADA'),
  ('00000502', '2027-01-06', '2027-01-07', 'APROBADA'),
  ('00000502', '2027-02-01', '2027-02-02', 'APROBADA')
) v(dni, desde, hasta, estado)
WHERE e.dni = v.dni;

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(
  (SELECT count(*) FROM jsonb_array_elements((private.calendario_vacaciones('2027-01-01', '2027-01-31', NULL) -> 'solicitudes'))),
  3::bigint, 'UC-27: el calendario trae las solicitudes que se solapan con el mes'
);
SELECT is(
  (SELECT fila ->> 'cantidad' FROM jsonb_array_elements(private.calendario_vacaciones('2027-01-01', '2027-01-31', NULL) -> 'ausenciasPorDia') fila WHERE fila ->> 'fecha' = '2027-01-06'),
  '2', 'UC-27: la franja cuenta a las personas ausentes por día'
);
SELECT is(
  (SELECT fila ->> 'cantidad' FROM jsonb_array_elements(private.calendario_vacaciones('2027-01-01', '2027-01-31', NULL) -> 'ausenciasPorDia') fila WHERE fila ->> 'fecha' = '2027-01-11'),
  '0', 'UC-27: las solicitudes pendientes no cuentan como ausencia'
);

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT is(
  (SELECT count(*) FROM jsonb_array_elements((private.calendario_vacaciones('2027-01-01', '2027-01-31', NULL) -> 'solicitudes'))),
  3::bigint, 'UC-27: el jefe ve el calendario de su unidad'
);
SELECT is(
  (SELECT count(*) FROM jsonb_array_elements((private.calendario_vacaciones('2027-01-01', '2027-01-31',
    (SELECT id FROM public.unidades_negocio WHERE codigo <> 'T45' LIMIT 1)) -> 'solicitudes'))),
  0::bigint, 'UC-27: el jefe no ve otras unidades'
);

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(private.calendario_vacaciones('2027-01-01', '2027-01-31', NULL), NULL,
  'UC-27: un empleado no ve el calendario general');

SELECT * FROM finish();
ROLLBACK;
