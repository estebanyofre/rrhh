BEGIN;
SELECT plan(9);

INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre)
SELECT e.id, 'T52', 'Unidad T5.2' FROM public.empresas e ORDER BY e.id LIMIT 1;
INSERT INTO public.categorias (empresa_id, codigo, nombre, modalidad)
SELECT e.id, 'T52H', 'Horaria T5.2', 'HORARIA' FROM public.empresas e ORDER BY e.id LIMIT 1;
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT v.dni, v.nombres, v.apellido, '2020-01-01', f.id
FROM (VALUES ('00000601', 'Horas', 'Prueba T5.2'), ('00000602', 'Ajena', 'Prueba T5.2')) v(dni, nombres, apellido)
CROSS JOIN (SELECT id FROM public.formas_pago ORDER BY id LIMIT 1) f;
INSERT INTO public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
SELECT e.id, u.id, '2020-01-01' FROM public.empleados e, public.unidades_negocio u
WHERE e.dni = '00000601' AND u.codigo = 'T52';
INSERT INTO public.empleado_categorias (empleado_id, categoria_id, vigente_desde)
SELECT e.id, c.id, '2020-01-01' FROM public.empleados e, public.categorias c WHERE e.dni LIKE '000006%' AND c.codigo = 'T52H';
INSERT INTO public.usuario_unidad_negocio (usuario_id, unidad_negocio_id)
SELECT '00000000-0000-4000-8000-000000000104', id FROM public.unidades_negocio WHERE codigo = 'T52';

SELECT set_config('test.empleado_t52', (SELECT id::text FROM public.empleados WHERE dni = '00000601'), true);
SELECT set_config('test.empleado_t52_ajeno', (SELECT id::text FROM public.empleados WHERE dni = '00000602'), true);
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);

SELECT is(private.cargar_horas(current_setting('test.empleado_t52')::bigint, 2027, 1, 160, NULL), NULL,
  'UC-29: RRHH carga las horas del período');
SELECT is(private.cargar_horas(current_setting('test.empleado_t52')::bigint, 2027, 1, 150.5, 'Ajuste'), NULL,
  'RN-LIQ-03: recargar reemplaza la carga anterior');
SELECT results_eq(
  $$ SELECT c.horas, c.observaciones FROM public.cargas_horarias c
     JOIN public.empleados e ON e.id = c.empleado_id WHERE e.dni = '00000601' $$,
  $$ VALUES (150.50::numeric, 'Ajuste'::text) $$,
  'RN-LIQ-03: queda una sola carga por empleado y período'
);
SELECT is(private.cargar_horas(current_setting('test.empleado_t52')::bigint, 2027, 1, -1, NULL),
  'LIQ-HORAS-INVALIDAS', 'RN-LIQ-03: rechaza horas negativas');
SELECT is(private.cargar_horas(current_setting('test.empleado_t52')::bigint, 2027, 13, 10, NULL),
  'LIQ-PERIODO-INVALIDO', 'UC-29: rechaza un mes inválido');
SELECT ok(
  EXISTS (
    SELECT 1 FROM jsonb_array_elements(private.horarios_del_periodo(2027, 1)) fila
    WHERE (fila ->> 'empleadoId')::bigint = current_setting('test.empleado_t52')::bigint
      AND (fila ->> 'horas')::numeric = 150.5
  ),
  'UC-29: la consulta del período trae al empleado horario con su carga'
);

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT is(private.cargar_horas(current_setting('test.empleado_t52')::bigint, 2027, 2, 140, NULL), NULL,
  'UC-29: el jefe carga horas de su unidad');
SELECT is(private.cargar_horas(current_setting('test.empleado_t52_ajeno')::bigint, 2027, 2, 140, NULL),
  'AUT-FUERA-DE-ALCANCE', 'UC-29: el jefe no carga horas fuera de su unidad');

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(private.cargar_horas(current_setting('test.empleado_t52')::bigint, 2027, 2, 140, NULL),
  'AUT-SIN-PERMISO', 'UC-29: un empleado no carga horas');

SELECT * FROM finish();
ROLLBACK;
