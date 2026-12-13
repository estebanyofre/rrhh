BEGIN;
SELECT plan(29);
INSERT INTO public.empresas (nombre) VALUES ('UC-18 prueba');
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id, usuario_id)
SELECT '00000003', 'Titular', 'UC-18 prueba', '2020-01-01', f.id, '00000000-0000-4000-8000-000000000105'
FROM public.formas_pago f JOIN public.empresas e ON e.id = f.empresa_id
WHERE e.nombre = 'UC-18 prueba' AND f.codigo = 'DEPENDENCIA_100';
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT '00000004', 'Ajeno', apellido, fecha_ingreso, forma_pago_default_id FROM public.empleados WHERE dni = '00000003';
UPDATE public.tipos_falta SET exige_certificado = true
WHERE codigo = 'ENFERMEDAD' AND empresa_id = (SELECT id FROM public.empresas WHERE nombre = 'UC-18 prueba');
INSERT INTO public.faltas (empleado_id, tipo_falta_id, fecha_desde, fecha_hasta, descuenta_sueldo, exige_certificado)
SELECT e.id, t.id, '2020-01-01', '2020-01-02', t.descuenta_sueldo, t.exige_certificado FROM public.empleados e
JOIN public.formas_pago f ON f.id = e.forma_pago_default_id
JOIN public.tipos_falta t ON t.empresa_id = f.empresa_id AND t.codigo = 'ENFERMEDAD'
WHERE e.apellido = 'UC-18 prueba';
-- TK-39: los actores sembrados actuan en la empresa de la prueba.
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT (SELECT id FROM public.empresas WHERE nombre = 'UC-18 prueba'), u.id, p.id, true, 'ACTIVA'
FROM public.usuarios u
JOIN public.perfiles p ON p.codigo = CASE u.id
  WHEN '00000000-0000-4000-8000-000000000101' THEN 'ADMIN'
  WHEN '00000000-0000-4000-8000-000000000102' THEN 'RRHH'
  WHEN '00000000-0000-4000-8000-000000000104' THEN 'JEFE_UNIDAD'
  ELSE 'EMPLEADO' END
WHERE u.id IN ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000102',
               '00000000-0000-4000-8000-000000000104', '00000000-0000-4000-8000-000000000105')
ON CONFLICT (empresa_id, usuario_id) DO UPDATE
  SET perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'ACTIVA';
DELETE FROM public.empresa_usuarios
WHERE usuario_id IN ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000102',
                     '00000000-0000-4000-8000-000000000104', '00000000-0000-4000-8000-000000000105')
  AND empresa_id <> (SELECT id FROM public.empresas WHERE nombre = 'UC-18 prueba');
INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre)
SELECT id, 'UC18U', 'Unidad UC18' FROM public.empresas WHERE nombre = 'UC-18 prueba';
INSERT INTO public.usuario_unidad_negocio (empresa_id, usuario_id, unidad_negocio_id)
SELECT e.id, '00000000-0000-4000-8000-000000000104'::uuid, un.id
FROM public.empresas e
JOIN public.unidades_negocio un ON un.empresa_id = e.id AND un.codigo = 'UC18U'
WHERE e.nombre = 'UC-18 prueba';

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT set_config('test.falta_propia', (SELECT f.id::text FROM public.faltas f JOIN public.empleados e ON e.id = f.empleado_id WHERE e.dni = '00000003'), true);
SELECT is(private.justificar_falta((SELECT f.id FROM public.faltas f JOIN public.empleados e ON e.id = f.empleado_id
  WHERE e.dni = '00000004'), 'Motivo'), 'AUT-FUERA-DE-ALCANCE', 'UC-18 · RN-FAL-08: rechaza una falta ajena');
SELECT is(private.justificar_falta(current_setting('test.falta_propia')::bigint, 'Motivo'),
  'FAL-JUSTIFICACION-INCOMPLETA', 'UC-18 · RN-FAL-05: exige certificado según la condición guardada en la falta');
SELECT is(private.justificar_falta(current_setting('test.falta_propia')::bigint, 'Motivo',
  current_setting('test.falta_propia') || '/00000000-0000-4000-8000-000000000001', 'certificado.pdf', 'application/pdf', 8),
  'FAL-JUSTIFICACION-INCOMPLETA', 'UC-18: una ruta sin archivo en el bucket no cuenta como certificado');
UPDATE public.tipos_falta SET exige_certificado = false
WHERE codigo = 'ENFERMEDAD' AND empresa_id = (SELECT id FROM public.empresas WHERE nombre = 'UC-18 prueba');
INSERT INTO public.faltas (empleado_id, tipo_falta_id, fecha_desde, fecha_hasta, descuenta_sueldo, exige_certificado)
SELECT e.id, t.id, '2020-01-03', '2020-01-04', t.descuenta_sueldo, t.exige_certificado FROM public.empleados e
JOIN public.formas_pago f ON f.id = e.forma_pago_default_id
JOIN public.tipos_falta t ON t.empresa_id = f.empresa_id AND t.codigo = 'ENFERMEDAD'
WHERE e.dni = '00000003';
-- TK-45: el ORDER BY va calificado (f.id); sin calificar se ata al id del
-- subquery escalar de empleados (constante) y el LIMIT 1 elige cualquier fila.
SELECT set_config('test.falta_propia',
  (SELECT f.id::text FROM public.faltas f WHERE f.empleado_id = (SELECT id FROM public.empleados WHERE dni = '00000003') ORDER BY f.id DESC LIMIT 1), true);
SELECT is(private.justificar_falta(current_setting('test.falta_propia')::bigint, ' Motivo '),
  NULL, 'UC-18: guarda la justificación propia cuando el certificado es opcional');
SELECT is(private.justificar_falta(current_setting('test.falta_propia')::bigint, 'Otro motivo'),
  'FAL-TRANSICION-INVALIDA', 'UC-18: no sobrescribe una justificación pendiente');
SELECT results_eq(
  $$ SELECT t.codigo, f.fecha_desde, f.fecha_hasta, f.estado_justificacion::text, f.justificacion
     FROM public.faltas f JOIN public.tipos_falta t ON t.id = f.tipo_falta_id
     WHERE f.id = current_setting('test.falta_propia')::bigint $$,
  $$ VALUES ('ENFERMEDAD'::text, date '2020-01-03', date '2020-01-04', 'PENDIENTE_REVISION'::text, 'Motivo'::text) $$,
  'RN-FAL-08: se conserva el tipo y las fechas al cambiar de estado'
);

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT is(private.revisar_justificacion(current_setting('test.falta_propia')::bigint, true, NULL),
  'AUT-FUERA-DE-ALCANCE', 'UC-19 · RN-FAL-06: un jefe ajeno no puede aprobar');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.revisar_justificacion(current_setting('test.falta_propia')::bigint, false, '   '),
  'FAL-MOTIVO-REQUERIDO', 'UC-19 · RN-FAL-07: rechazar exige motivo');
SELECT results_eq(
  $$ SELECT estado_justificacion::text, motivo_rechazo, revisada_por, revisada_en FROM public.faltas
     WHERE id = current_setting('test.falta_propia')::bigint $$,
  $$ VALUES ('PENDIENTE_REVISION'::text, NULL::text, NULL::uuid, NULL::timestamptz) $$,
  'UC-19: un rechazo sin motivo no modifica el estado ni los metadatos de revisión'
);
SELECT is(private.revisar_justificacion(current_setting('test.falta_propia')::bigint, false, ' Falta información '),
  NULL, 'UC-19: RRHH puede rechazar con motivo');
SELECT is((SELECT motivo_rechazo FROM public.faltas WHERE id = current_setting('test.falta_propia')::bigint),
  'Falta información', 'RN-FAL-07: se guarda el motivo del rechazo');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(private.justificar_falta(current_setting('test.falta_propia')::bigint, 'Motivo ampliado'),
  NULL, 'RN-FAL-07: el titular puede justificar de nuevo');
-- TK-47 · UC-18: la vía de RRHH sobre la falta de otro empleado de su empresa.
INSERT INTO public.faltas (empleado_id, tipo_falta_id, fecha_desde, fecha_hasta, descuenta_sueldo, exige_certificado)
SELECT e.id, t.id, '2020-01-05', '2020-01-06', t.descuenta_sueldo, true FROM public.empleados e
JOIN public.formas_pago f ON f.id = e.forma_pago_default_id
JOIN public.tipos_falta t ON t.empresa_id = f.empresa_id AND t.codigo = 'ENFERMEDAD'
WHERE e.dni = '00000004';
INSERT INTO public.faltas (empleado_id, tipo_falta_id, fecha_desde, fecha_hasta, descuenta_sueldo, exige_certificado)
SELECT e.id, t.id, '2020-01-10', '2020-01-11', t.descuenta_sueldo, false FROM public.empleados e
JOIN public.formas_pago f ON f.id = e.forma_pago_default_id
JOIN public.tipos_falta t ON t.empresa_id = f.empresa_id AND t.codigo = 'ENFERMEDAD'
WHERE e.dni = '00000004';
INSERT INTO public.faltas (empleado_id, tipo_falta_id, fecha_desde, fecha_hasta, descuenta_sueldo, exige_certificado)
SELECT e.id, t.id, '2020-01-15', '2020-01-16', t.descuenta_sueldo, false FROM public.empleados e
JOIN public.formas_pago f ON f.id = e.forma_pago_default_id
JOIN public.tipos_falta t ON t.empresa_id = f.empresa_id AND t.codigo = 'ENFERMEDAD'
WHERE e.dni = '00000004';
SELECT set_config('test.falta_ajena_exige', (SELECT f.id::text FROM public.faltas f
  WHERE f.empleado_id = (SELECT id FROM public.empleados WHERE dni = '00000004') AND f.fecha_desde = '2020-01-05'), true);
SELECT set_config('test.falta_ajena_opcional', (SELECT f.id::text FROM public.faltas f
  WHERE f.empleado_id = (SELECT id FROM public.empleados WHERE dni = '00000004') AND f.fecha_desde = '2020-01-10'), true);
SELECT set_config('test.falta_ajena_admin', (SELECT f.id::text FROM public.faltas f
  WHERE f.empleado_id = (SELECT id FROM public.empleados WHERE dni = '00000004') AND f.fecha_desde = '2020-01-15'), true);
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is((SELECT "exigeCertificado" FROM private.falta_para_justificar(current_setting('test.falta_ajena_opcional')::bigint)),
  false, 'UC-18 (TK-47): RRHH puede consultar la falta ajena de su empresa para justificarla');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is((SELECT count(*)::integer FROM private.falta_para_justificar(current_setting('test.falta_ajena_opcional')::bigint)),
  0, 'UC-18 · RN-FAL-08: el empleado no consulta una falta ajena para justificarla');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.justificar_falta(current_setting('test.falta_ajena_opcional')::bigint, 'Justificación cargada por RRHH'),
  NULL, 'UC-18 (TK-47): RRHH presenta la justificación de una falta ajena de su empresa');
SELECT results_eq(
  $$ SELECT estado_justificacion::text, justificacion FROM public.faltas
     WHERE id = current_setting('test.falta_ajena_opcional')::bigint $$,
  $$ VALUES ('PENDIENTE_REVISION'::text, 'Justificación cargada por RRHH'::text) $$,
  'UC-18 (TK-47 · RN-FAL-07): la falta ajena queda pendiente de revisión'
);
SELECT is(private.justificar_falta(current_setting('test.falta_ajena_exige')::bigint, 'Motivo'),
  'FAL-JUSTIFICACION-INCOMPLETA', 'UC-18 (TK-47 · RN-FAL-05): RRHH también debe adjuntar certificado cuando la falta lo exige');
SELECT is((SELECT estado_justificacion::text FROM public.faltas WHERE id = current_setting('test.falta_ajena_exige')::bigint),
  'SIN_JUSTIFICAR', 'UC-18 (TK-47 · RN-FAL-05): el intento incompleto no cambia el estado');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT is(private.justificar_falta(current_setting('test.falta_ajena_exige')::bigint, 'Motivo'),
  'AUT-SIN-PERMISO', 'UC-18 (TK-47): el jefe de unidad no tiene faltas:justificar y no justifica');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000101', true);
SELECT is(private.justificar_falta(current_setting('test.falta_ajena_admin')::bigint, 'Justificación cargada por Admin'),
  NULL, 'UC-18 (TK-47): ADMIN, con todos los permisos de su empresa, también presenta la justificación ajena');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.revisar_justificacion(current_setting('test.falta_propia')::bigint, true, NULL),
  NULL, 'UC-19: RRHH puede aprobar una justificación pendiente sin motivo');
SELECT ok((SELECT estado_justificacion = 'JUSTIFICADA' AND revisada_por = current_setting('app.usuario_id')::uuid
  AND revisada_en IS NOT NULL AND motivo_rechazo IS NULL FROM public.faltas
  WHERE id = current_setting('test.falta_propia')::bigint), 'UC-19: guarda la aprobación y su revisor');
SELECT is(private.revisar_justificacion(current_setting('test.falta_propia')::bigint, false, 'Otro motivo'),
  'FAL-TRANSICION-INVALIDA', 'RN-FAL-07: no vuelve a revisar una falta justificada');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
INSERT INTO public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
SELECT (SELECT id FROM public.empleados WHERE dni = '00000004'), id, '2020-01-01'
FROM public.unidades_negocio WHERE codigo = 'UC18U';
UPDATE public.faltas SET estado_justificacion = 'PENDIENTE_REVISION', justificacion = 'En revisión'
WHERE empleado_id = (SELECT id FROM public.empleados WHERE dni = '00000004') AND fecha_desde = '2020-01-01';
SELECT is(private.revisar_justificacion((SELECT f.id FROM public.faltas f JOIN public.empleados e ON e.id = f.empleado_id
  WHERE e.dni = '00000004' AND f.fecha_desde = '2020-01-01'), true, NULL), NULL, 'RN-FAL-06: el jefe puede revisar dentro de su unidad');
SELECT throws_ok(
  $$ UPDATE public.faltas SET estado_justificacion = 'PENDIENTE_REVISION'
     WHERE id = current_setting('test.falta_propia')::bigint $$,
  '23514', 'FAL-TRANSICION-INVALIDA', 'RN-FAL-07: una escritura directa no reabre una falta justificada'
);
SELECT is((SELECT estado_justificacion::text FROM public.faltas WHERE id = current_setting('test.falta_propia')::bigint),
  'JUSTIFICADA', 'RN-FAL-07: el intento directo conserva el estado final');
SELECT throws_ok(
  $$ INSERT INTO public.faltas (empleado_id, tipo_falta_id, fecha_desde, fecha_hasta, estado_justificacion, justificacion)
     SELECT empleado_id, tipo_falta_id, '2020-02-01', '2020-02-01', 'JUSTIFICADA', 'Prueba'
     FROM public.faltas WHERE id = current_setting('test.falta_propia')::bigint $$,
  '23514', 'FAL-TRANSICION-INVALIDA', 'RN-FAL-07: una falta nueva no nace aprobada'
);
-- TK-47 · RN-AUT-04: RRHH de otra empresa activa no justifica una falta de esta.
SELECT set_config('app.usuario_id', '', true);
INSERT INTO public.empresas (nombre) VALUES ('UC-18 otra empresa');
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT e.id, '00000000-0000-4000-8000-000000000102', p.id, true, 'ACTIVA'
FROM public.empresas e JOIN public.perfiles p ON p.codigo = 'RRHH'
WHERE e.nombre = 'UC-18 otra empresa';
SELECT set_config('app.empresa_id', (SELECT id::text FROM public.empresas WHERE nombre = 'UC-18 otra empresa'), true);
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.justificar_falta(current_setting('test.falta_ajena_admin')::bigint, 'Motivo'),
  'AUT-FUERA-DE-ALCANCE', 'UC-18 (TK-47 · RN-AUT-04): RRHH de otra empresa no justifica una falta de esta empresa');
SELECT is(private.certificados_de_falta(current_setting('test.falta_propia')::bigint),
  NULL::jsonb, 'TK-72 · RN-AUT-04: RRHH no consulta certificados de otra empresa activa');
SELECT * FROM finish();
ROLLBACK;
