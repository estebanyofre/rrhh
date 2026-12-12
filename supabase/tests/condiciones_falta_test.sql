BEGIN;
SELECT plan(13);

INSERT INTO public.empresas (nombre) VALUES ('M1.2 condiciones');
SELECT set_config('test.empresa_m12',
  (SELECT id::text FROM public.empresas WHERE nombre = 'M1.2 condiciones'), true);

-- El tipo arranca descontando y exigiendo certificado.
UPDATE public.tipos_falta SET descuenta_sueldo = true, exige_certificado = true
WHERE empresa_id = current_setting('test.empresa_m12')::bigint AND codigo = 'ENFERMEDAD';

INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id, usuario_id)
SELECT '99120001', 'Persona', 'M12 prueba', '2020-01-01', id, '00000000-0000-4000-8000-000000000105'
FROM public.formas_pago WHERE empresa_id = current_setting('test.empresa_m12')::bigint LIMIT 1;
SELECT set_config('test.empleado_m12',
  (SELECT id::text FROM public.empleados WHERE dni = '99120001'), true);
SELECT set_config('test.tipo_m12',
  (SELECT id::text FROM public.tipos_falta
   WHERE empresa_id = current_setting('test.empresa_m12')::bigint AND codigo = 'ENFERMEDAD'), true);

-- TK-39: los actores sembrados actuan en la empresa de la prueba.
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT current_setting('test.empresa_m12')::bigint, u.id, p.id, true, 'ACTIVA'
FROM public.usuarios u
JOIN public.perfiles p ON p.codigo = CASE u.id
  WHEN '00000000-0000-4000-8000-000000000102' THEN 'RRHH'
  ELSE 'EMPLEADO' END
WHERE u.id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000105')
ON CONFLICT (empresa_id, usuario_id) DO UPDATE
  SET perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'ACTIVA';
DELETE FROM public.empresa_usuarios
WHERE usuario_id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000105')
  AND empresa_id <> current_setting('test.empresa_m12')::bigint;

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.registrar_falta(
    current_setting('test.empleado_m12')::bigint, current_setting('test.tipo_m12')::bigint,
    '2020-02-03', '2020-02-03'),
  NULL, 'RN-FAL-04/05: RRHH registra la primera falta');
SELECT set_config('test.falta1_m12',
  (SELECT id::text FROM public.faltas WHERE empleado_id = current_setting('test.empleado_m12')::bigint ORDER BY id LIMIT 1), true);

SELECT results_eq(
  $$ SELECT descuenta_sueldo, exige_certificado FROM public.faltas
      WHERE id = current_setting('test.falta1_m12')::bigint $$,
  $$ VALUES (true, true) $$,
  'RN-FAL-04/05: la falta guarda las condiciones del tipo al registrarse');

SELECT is(private.editar_catalogo_disciplina(
    'falta', current_setting('test.tipo_m12')::bigint,
    '{"nombre":"Enfermedad","descuenta":false,"certificado":false,"activo":true}'),
  NULL, 'UC-16: RRHH cambia las opciones del tipo');

SELECT results_eq(
  $$ SELECT descuenta_sueldo, exige_certificado FROM public.faltas
      WHERE id = current_setting('test.falta1_m12')::bigint $$,
  $$ VALUES (true, true) $$,
  'RN-FAL-04/05: la falta previa conserva sus condiciones tras el cambio del tipo');

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is((SELECT "exigeCertificado" FROM private.falta_propia_para_justificar(current_setting('test.falta1_m12')::bigint)),
  true, 'RN-FAL-05: la justificación en trámite conserva la exigencia al registrarse');
SELECT is(private.justificar_falta(current_setting('test.falta1_m12')::bigint, 'Consulta médica'),
  'FAL-JUSTIFICACION-INCOMPLETA', 'RN-FAL-05: sin certificado se rechaza cuando la falta lo exige');

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.registrar_falta(
    current_setting('test.empleado_m12')::bigint, current_setting('test.tipo_m12')::bigint,
    '2020-02-10', '2020-02-10'),
  NULL, 'RN-FAL-04/05: RRHH registra una falta nueva tras el cambio');
SELECT set_config('test.falta2_m12',
  (SELECT id::text FROM public.faltas WHERE empleado_id = current_setting('test.empleado_m12')::bigint ORDER BY id DESC LIMIT 1), true);

SELECT results_eq(
  $$ SELECT descuenta_sueldo, exige_certificado FROM public.faltas
      WHERE id = current_setting('test.falta2_m12')::bigint $$,
  $$ VALUES (false, false) $$,
  'RN-FAL-04/05: la falta nueva toma las condiciones vigentes del tipo');

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(private.justificar_falta(current_setting('test.falta2_m12')::bigint, 'Motivo particular'),
  NULL, 'RN-FAL-05: sin certificado se admite cuando la falta no lo exige');

INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre)
VALUES (current_setting('test.empresa_m12')::bigint, 'M12', 'Unidad M12');
INSERT INTO public.categorias (empresa_id, codigo, nombre, modalidad)
VALUES (current_setting('test.empresa_m12')::bigint, 'M12', 'Mensual', 'MENSUAL');
INSERT INTO public.categoria_precios (categoria_id, importe, vigente_desde)
SELECT id, 3000, '2020-01-01' FROM public.categorias
WHERE empresa_id = current_setting('test.empresa_m12')::bigint AND codigo = 'M12';
INSERT INTO public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
SELECT current_setting('test.empleado_m12')::bigint, id, '2020-01-01' FROM public.unidades_negocio
WHERE empresa_id = current_setting('test.empresa_m12')::bigint AND codigo = 'M12';
INSERT INTO public.empleado_categorias (empleado_id, categoria_id, vigente_desde)
SELECT current_setting('test.empleado_m12')::bigint, id, '2020-01-01' FROM public.categorias
WHERE empresa_id = current_setting('test.empresa_m12')::bigint AND codigo = 'M12';
INSERT INTO public.periodos_liquidacion (empresa_id, anio, mes, fecha_desde, fecha_hasta)
VALUES (current_setting('test.empresa_m12')::bigint, 2020, 2, '2020-02-01', '2020-02-29');
SELECT set_config('test.periodo_m12',
  (SELECT id::text FROM public.periodos_liquidacion
   WHERE empresa_id = current_setting('test.empresa_m12')::bigint AND anio = 2020 AND mes = 2), true);

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(((private.datos_generacion_planilla(current_setting('test.periodo_m12')::bigint)
    -> 'empleados' -> 0 -> 'datos' ->> 'diasFalta')::integer),
  1, 'RN-FAL-04: la generación descuenta la falta previa aunque el tipo ya no descuenta');

SELECT private.registrar_falta(
    current_setting('test.empleado_m12')::bigint, current_setting('test.tipo_m12')::bigint,
    '2020-02-17', '2020-02-17');
SELECT is(((private.datos_generacion_planilla(current_setting('test.periodo_m12')::bigint)
    -> 'empleados' -> 0 -> 'datos' ->> 'diasFalta')::integer),
  1, 'RN-FAL-04: una falta nueva sin descuento no suma días que descuentan');

SELECT ok(has_function_privilege('rrhh_app', 'private.editar_catalogo_disciplina(text, bigint, jsonb)', 'EXECUTE'),
  'UC-16: rrhh_app puede ejecutar la edición del catálogo');
SELECT ok(has_function_privilege('rrhh_app', 'private.consultar_catalogos_disciplina(bigint)', 'EXECUTE'),
  'UC-16: rrhh_app puede ejecutar la consulta del catálogo');

SELECT * FROM finish();
ROLLBACK;
