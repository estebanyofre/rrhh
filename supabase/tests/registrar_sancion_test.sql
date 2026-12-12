BEGIN;
SELECT plan(21);
INSERT INTO public.empresas (nombre) VALUES ('RN-SAN-03 prueba');
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT '00000005', 'Empleado', 'RN-SAN-03 prueba', '2020-01-01', f.id
FROM public.formas_pago f JOIN public.empresas e ON e.id = f.empresa_id
WHERE e.nombre = 'RN-SAN-03 prueba' AND f.codigo = 'DEPENDENCIA_100';
SELECT set_config('test.empleado_sancion', (SELECT id::text FROM public.empleados WHERE dni = '00000005'), true);
SELECT set_config('test.nivel_sancion', (SELECT n.id::text FROM public.niveles_sancion n
  JOIN public.empresas e ON e.id = n.empresa_id WHERE e.nombre = 'RN-SAN-03 prueba' AND n.codigo = 'LEVE'), true);
-- TK-39: los actores sembrados actuan en la empresa de la prueba.
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT (SELECT id FROM public.empresas WHERE nombre = 'RN-SAN-03 prueba'), u.id, p.id, true, 'ACTIVA'
FROM public.usuarios u
JOIN public.perfiles p ON p.codigo = CASE u.id
  WHEN '00000000-0000-4000-8000-000000000101' THEN 'ADMIN'
  WHEN '00000000-0000-4000-8000-000000000102' THEN 'RRHH'
  WHEN '00000000-0000-4000-8000-000000000103' THEN 'FINANZAS'
  WHEN '00000000-0000-4000-8000-000000000104' THEN 'JEFE_UNIDAD'
  ELSE 'EMPLEADO' END
WHERE u.id IN ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000102',
               '00000000-0000-4000-8000-000000000103', '00000000-0000-4000-8000-000000000104',
               '00000000-0000-4000-8000-000000000105')
ON CONFLICT (empresa_id, usuario_id) DO UPDATE
  SET perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'ACTIVA';
DELETE FROM public.empresa_usuarios
WHERE usuario_id IN ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000102',
                     '00000000-0000-4000-8000-000000000103', '00000000-0000-4000-8000-000000000104',
                     '00000000-0000-4000-8000-000000000105')
  AND empresa_id <> (SELECT id FROM public.empresas WHERE nombre = 'RN-SAN-03 prueba');

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);

SELECT is(private.registrar_sancion(current_setting('test.empleado_sancion')::bigint, current_setting('test.nivel_sancion')::bigint,
  '2023-08-30', '2023-08-31', 'Primera sanción'), NULL, 'UC-20: RRHH registra una sanción');
SELECT is((SELECT vencimiento_en FROM public.sanciones WHERE titulo = 'Primera sanción' AND empleado_id = current_setting('test.empleado_sancion')::bigint),
  date '2024-02-29', 'RN-SAN-03: suma seis meses y ajusta al último día del mes bisiesto');
UPDATE public.niveles_sancion SET vigencia_meses = 12 WHERE id = current_setting('test.nivel_sancion')::bigint;
SELECT is(private.registrar_sancion(current_setting('test.empleado_sancion')::bigint, current_setting('test.nivel_sancion')::bigint,
  '2024-03-01', '2024-03-01', 'Segunda sanción'), NULL, 'UC-20: el nivel editado se usa para nuevas sanciones');
SELECT results_eq(
  $$ SELECT titulo, vencimiento_en FROM public.sanciones
     WHERE empleado_id = current_setting('test.empleado_sancion')::bigint ORDER BY fecha_aplicacion $$,
  $$ VALUES ('Primera sanción'::text, date '2024-02-29'), ('Segunda sanción', date '2025-03-01') $$,
  'RN-SAN-03: conserva el vencimiento anterior y usa la nueva vigencia solo hacia adelante'
);
SELECT throws_ok(
  $$ UPDATE public.sanciones SET vencimiento_en = '2025-02-28'
     WHERE empleado_id = current_setting('test.empleado_sancion')::bigint AND titulo = 'Primera sanción' $$,
  '23514', 'El vencimiento de una sanción registrada no se puede modificar',
  'RN-SAN-03: el vencimiento tampoco se puede editar directamente'
);
SELECT is(private.registrar_sancion(current_setting('test.empleado_sancion')::bigint, current_setting('test.nivel_sancion')::bigint,
  '2024-03-02', '2024-03-01', 'Inválida'), 'SAN-FECHAS-INVALIDAS', 'RN-SAN-01: el hecho no puede ser posterior a la aplicación');
UPDATE public.empleados SET fecha_egreso = '2024-04-01' WHERE id = current_setting('test.empleado_sancion')::bigint;
SELECT is(private.registrar_sancion(current_setting('test.empleado_sancion')::bigint, current_setting('test.nivel_sancion')::bigint,
  '2024-04-02', '2024-04-02', 'Fuera de vigencia'), 'SAN-EMPLEADO-INACTIVO', 'RN-SAN-02 · RN-EMP-12: no sanciona después del egreso');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT is(private.registrar_sancion(current_setting('test.empleado_sancion')::bigint, current_setting('test.nivel_sancion')::bigint,
  '2024-03-01', '2024-03-01', 'Fuera de alcance'), 'AUT-FUERA-DE-ALCANCE', 'RN-SAN-06: el jefe no sanciona fuera de sus unidades');
SELECT set_config('test.sancion_anular', (SELECT id::text FROM public.sanciones
  WHERE empleado_id = current_setting('test.empleado_sancion')::bigint AND titulo = 'Primera sanción'), true);
SELECT is(private.anular_sancion(current_setting('test.sancion_anular')::bigint, 'Corrección'),
  'AUT-SIN-PERMISO', 'UC-21 · RN-SAN-05: un jefe no puede anular');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000101', true);
SELECT is(private.anular_sancion(current_setting('test.sancion_anular')::bigint, 'Corrección'),
  'AUT-SIN-PERMISO', 'RN-SAN-05: el permiso de ADMIN no sustituye el perfil RRHH');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.anular_sancion(current_setting('test.sancion_anular')::bigint, '   '),
  'SAN-MOTIVO-REQUERIDO', 'RN-SAN-05: RRHH debe indicar un motivo');
SELECT is((SELECT estado::text FROM public.sanciones WHERE id = current_setting('test.sancion_anular')::bigint),
  'VIGENTE', 'RN-SAN-05: sin motivo la sanción no se modifica');
SELECT is(private.anular_sancion(current_setting('test.sancion_anular')::bigint, ' Corrección '),
  NULL, 'UC-21: RRHH puede anular con un motivo');
SELECT ok((SELECT estado = 'ANULADA' AND motivo_anulacion = 'Corrección'
  AND anulada_por = current_setting('app.usuario_id')::uuid AND vencimiento_en = date '2024-02-29'
  FROM public.sanciones WHERE id = current_setting('test.sancion_anular')::bigint),
  'RN-SAN-05: guarda motivo, responsable y conserva el vencimiento');
SELECT is(private.anular_sancion(current_setting('test.sancion_anular')::bigint, 'Otro motivo'),
  'SAN-TRANSICION-INVALIDA', 'UC-21: no puede anularse por segunda vez');
SELECT throws_ok(
  $$ UPDATE public.sanciones SET estado = 'VIGENTE', motivo_anulacion = NULL, anulada_por = NULL
     WHERE id = current_setting('test.sancion_anular')::bigint $$,
  '23514', 'SAN-TRANSICION-INVALIDA', 'RN-SAN-05: ni una escritura directa puede reactivar la sanción'
);
INSERT INTO public.faltas (empleado_id, tipo_falta_id, fecha_desde, fecha_hasta)
SELECT current_setting('test.empleado_sancion')::bigint, t.id, '2024-01-01', '2024-01-01'
FROM public.tipos_falta t JOIN public.empresas e ON e.id = t.empresa_id
WHERE e.nombre = 'RN-SAN-03 prueba' AND t.codigo = 'INJUSTIFICADA';
SELECT is(jsonb_array_length(private.disciplina_del_legajo(current_setting('test.empleado_sancion')::bigint, 'faltas')),
  1, 'T3.5: RRHH consulta las faltas del legajo');
SELECT is(jsonb_array_length(private.disciplina_del_legajo(current_setting('test.empleado_sancion')::bigint, 'sanciones')),
  2, 'T3.5: RRHH consulta las sanciones del legajo');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000103', true);
SELECT is(private.disciplina_del_legajo(current_setting('test.empleado_sancion')::bigint, 'faltas'),
  NULL::jsonb, 'T3.5: Finanzas no tiene permiso de disciplina');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT is(private.disciplina_del_legajo(current_setting('test.empleado_sancion')::bigint, 'sanciones'),
  NULL::jsonb, 'T3.5: el jefe no consulta sanciones de un legajo fuera de alcance');
UPDATE public.empleados SET usuario_id = '00000000-0000-4000-8000-000000000105'
WHERE id = current_setting('test.empleado_sancion')::bigint;
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT ok(jsonb_array_length(private.disciplina_del_legajo(current_setting('test.empleado_sancion')::bigint, 'faltas')) = 1
  AND jsonb_array_length(private.disciplina_del_legajo(current_setting('test.empleado_sancion')::bigint, 'sanciones')) = 2,
  'T3.5: el empleado consulta ambas secciones de su propio legajo');
SELECT * FROM finish();
ROLLBACK;
