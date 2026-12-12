BEGIN;
SELECT plan(10);

INSERT INTO public.empresas (nombre) VALUES ('UC-16 prueba');
SELECT set_config('test.empresa_disciplina',
  (SELECT id::text FROM public.empresas WHERE nombre = 'UC-16 prueba'), true);

SELECT results_eq(
  $$ SELECT codigo FROM public.tipos_falta
     WHERE empresa_id = current_setting('test.empresa_disciplina')::bigint ORDER BY codigo $$,
  $$ VALUES ('DUELLO'::text), ('ENFERMEDAD'), ('INJUSTIFICADA'), ('MOTIVO_PARTICULAR') $$,
  'UC-16: una empresa nueva recibe los cuatro tipos propuestos'
);

SELECT results_eq(
  $$ SELECT codigo, peso_riesgo::integer, vigencia_meses::integer FROM public.niveles_sancion
     WHERE empresa_id = current_setting('test.empresa_disciplina')::bigint ORDER BY peso_riesgo $$,
  $$ VALUES ('LEVE'::text, 1, 6), ('MEDIA', 2, 12), ('GRAVE', 3, 18), ('GRAVISIMA', 4, 24) $$,
  'UC-16: carga los niveles con pesos y vigencias del DER'
);

-- TK-39: los actores sembrados actuan en la empresa de la prueba.
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT current_setting('test.empresa_disciplina')::bigint, u.id, p.id, true, 'ACTIVA'
FROM public.usuarios u
JOIN public.perfiles p ON p.codigo = CASE u.id
  WHEN '00000000-0000-4000-8000-000000000102' THEN 'RRHH'
  ELSE 'JEFE_UNIDAD' END
WHERE u.id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000104')
ON CONFLICT (empresa_id, usuario_id) DO UPDATE
  SET perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'ACTIVA';
DELETE FROM public.empresa_usuarios
WHERE usuario_id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000104')
  AND empresa_id <> current_setting('test.empresa_disciplina')::bigint;

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT '00000000', 'Persona', 'UC-16 prueba', '2020-01-01', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.empresa_disciplina')::bigint LIMIT 1;

INSERT INTO public.sanciones (empleado_id, nivel_sancion_id, fecha_hecho, fecha_aplicacion, titulo, vencimiento_en, impuesta_por)
SELECT e.id, n.id, '2020-02-01', '2020-02-01', 'Prueba', '2020-08-01', current_setting('app.usuario_id')::uuid
FROM public.empleados e CROSS JOIN public.niveles_sancion n
WHERE e.apellido = 'UC-16 prueba' AND n.codigo = 'LEVE'
  AND n.empresa_id = current_setting('test.empresa_disciplina')::bigint;

SELECT throws_ok(
  $$ DELETE FROM public.niveles_sancion WHERE codigo = 'LEVE'
     AND empresa_id = current_setting('test.empresa_disciplina')::bigint $$,
  '23503', NULL, 'RN-SAN-08: no se borra un nivel referenciado'
);
SELECT is(private.desactivar_nivel_sancion((SELECT id FROM public.niveles_sancion WHERE codigo = 'LEVE'
  AND empresa_id = current_setting('test.empresa_disciplina')::bigint)),
  NULL, 'UC-16: RRHH puede desactivar un nivel en uso');
SELECT is((SELECT n.activo FROM public.sanciones s JOIN public.niveles_sancion n ON n.id = s.nivel_sancion_id
  WHERE n.empresa_id = current_setting('test.empresa_disciplina')::bigint),
  false, 'RN-SAN-08: la sanción conserva su referencia al nivel inactivo');

SELECT is(private.editar_catalogo_disciplina(
  'falta', (SELECT id FROM public.tipos_falta WHERE codigo = 'ENFERMEDAD'
    AND empresa_id = current_setting('test.empresa_disciplina')::bigint),
  '{"nombre":"Enfermedad certificada","descuenta":true,"certificado":true,"activo":true}'
), null, 'UC-16: RRHH edita un tipo de falta');
SELECT is(private.editar_catalogo_disciplina(
  'nivel', (SELECT id FROM public.niveles_sancion WHERE codigo = 'MEDIA'
    AND empresa_id = current_setting('test.empresa_disciplina')::bigint),
  '{"nombre":"Media ajustada","peso":5,"meses":8,"activo":true}'
), null, 'UC-16: RRHH edita un nivel');
SELECT ok(
  private.consultar_catalogos_disciplina(current_setting('test.empresa_disciplina')::bigint)
    @> '{"faltas":[{"nombre":"Enfermedad certificada","descuenta":true,"certificado":true}], "niveles":[{"nombre":"Media ajustada","peso":5,"meses":8}]}',
  'UC-16: RRHH consulta ambos cambios'
);
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT is(private.editar_catalogo_disciplina('nivel', 1, '{}'), 'AUT-SIN-PERMISO',
  'UC-16: un jefe no puede editar los catálogos');
SELECT is(private.consultar_catalogos_disciplina(current_setting('test.empresa_disciplina')::bigint),
  NULL::jsonb, 'UC-16: un jefe no puede consultar la configuración');

SELECT * FROM finish();
ROLLBACK;
