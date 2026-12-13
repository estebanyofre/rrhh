-- TK-72 · UC-79 · RN-DOC-01: borrado manual en dos fases de documentos del legajo y certificados
-- de faltas. Preparar marca el borrado pendiente (audita el estado previo
-- sin PII ni datos del archivo, guarda el motivo y oculta el archivo de
-- listado/descarga para todos menos ADMIN/RRHH, que lo ven con
-- borradoPendiente para reintentar) y devuelve la ruta para borrarla de
-- Storage; confirmar, tras el borrado en Storage, audita y elimina la fila.
-- Reintentos idempotentes con la misma ruta. Una referencia EPP existente
-- bloquea preparar y no se aceptan constancias nuevas mientras hay pendiente.
BEGIN;
SELECT plan(73);
INSERT INTO public.empresas (nombre) VALUES ('TK-72 borrado prueba');
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id, usuario_id)
SELECT '00000072', 'Titular', 'TK-72 borrado prueba', '2020-01-01', f.id, '00000000-0000-4000-8000-000000000105'
FROM public.formas_pago f JOIN public.empresas e ON e.id = f.empresa_id
WHERE e.nombre = 'TK-72 borrado prueba' AND f.codigo = 'DEPENDENCIA_100';
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT '00000073', 'Otro', 'TK-72 borrado prueba', '2020-01-01', forma_pago_default_id
FROM public.empleados WHERE dni = '00000072';
-- 101 ADMIN, 102 RRHH, 103 FINANZAS, 104 JEFE_UNIDAD, 105 EMPLEADO (titular).
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT (SELECT id FROM public.empresas WHERE nombre = 'TK-72 borrado prueba'), u.id, p.id, true, 'ACTIVA'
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
INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre)
SELECT id, 'TK72B', 'Unidad TK72B' FROM public.empresas WHERE nombre = 'TK-72 borrado prueba';
INSERT INTO public.usuario_unidad_negocio (empresa_id, usuario_id, unidad_negocio_id)
SELECT e.id, '00000000-0000-4000-8000-000000000104'::uuid, un.id
FROM public.empresas e
JOIN public.unidades_negocio un ON un.empresa_id = e.id AND un.codigo = 'TK72B'
WHERE e.nombre = 'TK-72 borrado prueba';
INSERT INTO public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
SELECT (SELECT id FROM public.empleados WHERE dni = '00000072'), id, '2020-01-01'
FROM public.unidades_negocio WHERE codigo = 'TK72B';
INSERT INTO public.empresas (nombre) VALUES ('TK-72 borrado otra empresa');
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT e.id, '00000000-0000-4000-8000-000000000102', p.id, true, 'ACTIVA'
FROM public.empresas e JOIN public.perfiles p ON p.codigo = 'RRHH'
WHERE e.nombre = 'TK-72 borrado otra empresa';

SELECT set_config('test.empresa', (SELECT id::text FROM public.empresas WHERE nombre = 'TK-72 borrado prueba'), true);
SELECT set_config('test.empresa_otra', (SELECT id::text FROM public.empresas WHERE nombre = 'TK-72 borrado otra empresa'), true);
SELECT set_config('test.empleado', (SELECT id::text FROM public.empleados WHERE dni = '00000072'), true);
SELECT set_config('test.empleado_otro', (SELECT id::text FROM public.empleados WHERE dni = '00000073'), true);

-- Documentos del legajo: el que se borra, el de la referencia EPP y uno visible.
INSERT INTO public.empleado_documentos (empleado_id, titulo, storage_path, nombre_archivo, mime_type, tamano_bytes, clasificacion)
VALUES ((SELECT id FROM public.empleados WHERE dni = '00000072'), 'A borrar', 'tk72-borrado/no-sensible.pdf', 'no-sensible.pdf', 'application/pdf', 8, 'NO_SENSIBLE');
INSERT INTO public.empleado_documentos (empleado_id, titulo, storage_path, nombre_archivo, mime_type, tamano_bytes, clasificacion)
VALUES ((SELECT id FROM public.empleados WHERE dni = '00000072'), 'Sensible', 'tk72-borrado/sensible.pdf', 'sensible.pdf', 'application/pdf', 8, 'SENSIBLE');
INSERT INTO public.empleado_documentos (empleado_id, titulo, storage_path, nombre_archivo, mime_type, tamano_bytes, clasificacion)
VALUES ((SELECT id FROM public.empleados WHERE dni = '00000072'), 'Visible', 'tk72-borrado/visible.pdf', 'visible.pdf', 'application/pdf', 8, 'NO_SENSIBLE');
SELECT set_config('test.doc', (SELECT id::text FROM public.empleado_documentos WHERE storage_path = 'tk72-borrado/no-sensible.pdf'), true);
SELECT set_config('test.doc_sensible', (SELECT id::text FROM public.empleado_documentos WHERE storage_path = 'tk72-borrado/sensible.pdf'), true);
SELECT set_config('test.doc_visible', (SELECT id::text FROM public.empleado_documentos WHERE storage_path = 'tk72-borrado/visible.pdf'), true);

-- Falta en revisión con su certificado, para probar que borrar el archivo
-- conserva el estado de la falta.
INSERT INTO public.faltas (empleado_id, tipo_falta_id, fecha_desde, fecha_hasta, descuenta_sueldo, exige_certificado)
SELECT e.id, t.id, '2026-01-01', '2026-01-02', t.descuenta_sueldo, true FROM public.empleados e
JOIN public.formas_pago f ON f.id = e.forma_pago_default_id
JOIN public.tipos_falta t ON t.empresa_id = f.empresa_id AND t.codigo = 'ENFERMEDAD'
WHERE e.dni = '00000072';
SELECT set_config('test.falta', (SELECT f.id::text FROM public.faltas f JOIN public.empleados e ON e.id = f.empleado_id WHERE e.dni = '00000072'), true);
UPDATE public.faltas SET estado_justificacion = 'PENDIENTE_REVISION', justificacion = 'En revisión'
WHERE id = current_setting('test.falta')::bigint;
INSERT INTO public.falta_adjuntos (falta_id, storage_path, nombre_archivo, mime_type, tamano_bytes, subido_por)
VALUES (current_setting('test.falta')::bigint, 'tk72-borrado/certificado.pdf', 'certificado.pdf', 'application/pdf', 8, '00000000-0000-4000-8000-000000000105');
SELECT set_config('test.cert', (SELECT id::text FROM public.falta_adjuntos WHERE storage_path = 'tk72-borrado/certificado.pdf'), true);

-- ===== LEGAJO: validaciones previas =====
SELECT set_config('app.empresa_id', current_setting('test.empresa'), true);
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is((SELECT error FROM private.preparar_borrado_documento('OTRO',
  current_setting('test.empleado')::bigint, current_setting('test.doc')::bigint, 'Duplicado')),
  'DOC-TIPO-INVALIDO', 'TK-72: un tipo distinto de LEGAJO/CERTIFICADO no prepara el borrado');
SELECT is((SELECT ruta FROM private.preparar_borrado_documento('OTRO',
  current_setting('test.empleado')::bigint, current_setting('test.doc')::bigint, 'Duplicado')),
  NULL::text, 'TK-72: el tipo invalido no devuelve ruta');
SELECT is((SELECT error FROM private.preparar_borrado_documento('LEGAJO',
  current_setting('test.empleado')::bigint, current_setting('test.doc')::bigint, '   ')),
  'DOC-BORRADO-MOTIVO-REQUERIDO', 'TK-72: preparar exige un motivo de borrado');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is((SELECT error FROM private.preparar_borrado_documento('LEGAJO',
  current_setting('test.empleado')::bigint, current_setting('test.doc')::bigint, 'Duplicado')),
  'AUT-SIN-PERMISO', 'TK-72: el titular no prepara el borrado de su documento');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT is((SELECT error FROM private.preparar_borrado_documento('LEGAJO',
  current_setting('test.empleado')::bigint, current_setting('test.doc')::bigint, 'Duplicado')),
  'AUT-SIN-PERMISO', 'TK-72: el jefe de unidad no prepara el borrado');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000103', true);
SELECT is((SELECT error FROM private.preparar_borrado_documento('LEGAJO',
  current_setting('test.empleado')::bigint, current_setting('test.doc')::bigint, 'Duplicado')),
  'AUT-SIN-PERMISO', 'TK-72: Finanzas no prepara el borrado');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT set_config('app.empresa_id', current_setting('test.empresa_otra'), true);
SELECT is((SELECT error FROM private.preparar_borrado_documento('LEGAJO',
  current_setting('test.empleado')::bigint, current_setting('test.doc')::bigint, 'Duplicado')),
  'AUT-FUERA-DE-ALCANCE', 'TK-72 · RN-AUT-04: RRHH de otra empresa no prepara el borrado');
SELECT set_config('app.empresa_id', current_setting('test.empresa'), true);
SELECT is((SELECT error FROM private.preparar_borrado_documento('LEGAJO',
  current_setting('test.empleado_otro')::bigint, current_setting('test.doc')::bigint, 'Duplicado')),
  'AUT-FUERA-DE-ALCANCE', 'TK-72: no prepara un documento de otro legajo');
SELECT is((SELECT ruta IS NULL AND error = 'AUT-FUERA-DE-ALCANCE'
  FROM private.preparar_borrado_documento('LEGAJO',
    current_setting('test.empleado')::bigint, 999999999::bigint, 'Duplicado')),
  true, 'TK-72 · UC-79: un documento inexistente y nunca confirmado devuelve error, nunca el par ruta/error null');

-- ===== LEGAJO: preparar y reintentos =====
SELECT is((SELECT error FROM private.preparar_borrado_documento('LEGAJO',
  current_setting('test.empleado')::bigint, current_setting('test.doc')::bigint, '  Duplicado  ')),
  NULL::text, 'TK-72: RRHH prepara el borrado de un documento del legajo');
SELECT is((SELECT ruta FROM private.preparar_borrado_documento('LEGAJO',
  current_setting('test.empleado')::bigint, current_setting('test.doc')::bigint, '  Duplicado  ')),
  'tk72-borrado/no-sensible.pdf', 'TK-72: preparar devuelve la ruta para borrarla de Storage');
SELECT ok((SELECT borrado_pendiente_en IS NOT NULL AND motivo_borrado = 'Duplicado'
  AND borrado_pendiente_por = '00000000-0000-4000-8000-000000000102'
  FROM public.empleado_documentos WHERE id = current_setting('test.doc')::bigint),
  'TK-72: queda pendiente con el motivo recortado y quien lo preparó');
SELECT is((SELECT datos_anteriores FROM public.auditoria_eventos
  WHERE entidad = 'empleado_documentos' AND accion = 'PREPARAR_BORRADO'
    AND entidad_id = current_setting('test.doc')::bigint ORDER BY id DESC LIMIT 1),
  (SELECT jsonb_build_object('empresa_id', id, 'clasificacion', 'NO_SENSIBLE', 'borrado_pendiente', false)
     FROM public.empresas WHERE nombre = 'TK-72 borrado prueba'),
  'TK-72: preparar audita el estado previo sin contenido');
SELECT is((SELECT datos_nuevos FROM public.auditoria_eventos
  WHERE entidad = 'empleado_documentos' AND accion = 'PREPARAR_BORRADO'
    AND entidad_id = current_setting('test.doc')::bigint ORDER BY id DESC LIMIT 1),
  (SELECT jsonb_build_object('empresa_id', id, 'clasificacion', 'NO_SENSIBLE', 'borrado_pendiente', true, 'motivo', 'Duplicado')
     FROM public.empresas WHERE nombre = 'TK-72 borrado prueba'),
  'TK-72: preparar audita el pendiente y el motivo');
SELECT is((SELECT count(*)::integer FROM public.auditoria_eventos
  WHERE entidad = 'empleado_documentos' AND accion = 'PREPARAR_BORRADO'
    AND entidad_id = current_setting('test.doc')::bigint
    AND (datos_nuevos ? 'storage_path' OR datos_nuevos ? 'nombre_archivo' OR datos_nuevos ? 'titulo'
         OR datos_anteriores ? 'storage_path' OR datos_anteriores ? 'nombre_archivo')),
  0, 'TK-72: la auditoria de preparar no incluye ruta, nombre ni titulo');
SELECT is((SELECT ruta FROM private.preparar_borrado_documento('LEGAJO',
  current_setting('test.empleado')::bigint, current_setting('test.doc')::bigint, 'Otro motivo')),
  'tk72-borrado/no-sensible.pdf', 'TK-72: el reintento devuelve la misma ruta');
SELECT is((SELECT motivo_borrado FROM public.empleado_documentos
  WHERE id = current_setting('test.doc')::bigint),
  'Duplicado', 'TK-72: el reintento conserva el motivo original');
SELECT is((SELECT count(*)::integer FROM public.auditoria_eventos
  WHERE entidad = 'empleado_documentos' AND accion = 'PREPARAR_BORRADO'
    AND entidad_id = current_setting('test.doc')::bigint),
  1, 'TK-72: el reintento no audita de nuevo');
SELECT is((SELECT elem->>'borradoPendiente' FROM jsonb_array_elements(
  private.listar_documentos_legajo(current_setting('test.empleado')::bigint)) elem
  WHERE (elem->>'id')::bigint = current_setting('test.doc')::bigint),
  'true', 'TK-72: RRHH ve el pendiente con borradoPendiente para reintentar');
SELECT is((SELECT elem ? 'borradoPendiente' FROM jsonb_array_elements(
  private.listar_documentos_legajo(current_setting('test.empleado')::bigint)) elem
  WHERE (elem->>'id')::bigint = current_setting('test.doc_visible')::bigint),
  false, 'TK-72 · UC-79: sin borrado pendiente el archivo conserva su forma previa, sin la clave borradoPendiente');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is((SELECT count(*)::integer FROM jsonb_array_elements(
  private.listar_documentos_legajo(current_setting('test.empleado')::bigint)) elem
  WHERE (elem->>'id')::bigint = current_setting('test.doc')::bigint),
  0, 'TK-72: el titular ya no ve el documento con borrado pendiente');
SELECT is((SELECT count(*)::integer FROM jsonb_array_elements(
  private.listar_documentos_legajo(current_setting('test.empleado')::bigint)) elem
  WHERE (elem->>'id')::bigint = current_setting('test.doc_visible')::bigint),
  1, 'TK-72: el titular sigue viendo sus otros NO_SENSIBLE');
SELECT is((SELECT count(*)::integer FROM private.documento_legajo_para_descarga(
  current_setting('test.empleado')::bigint, current_setting('test.doc')::bigint)),
  0, 'TK-72: el titular no descarga el pendiente');
SELECT is(private.confirmar_borrado_documento('LEGAJO',
  current_setting('test.empleado')::bigint, current_setting('test.doc')::bigint),
  false, 'TK-72: el titular no confirma el borrado');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is((SELECT count(*)::integer FROM private.documento_legajo_para_descarga(
  current_setting('test.empleado')::bigint, current_setting('test.doc')::bigint)),
  0, 'TK-72: ni RRHH descarga un documento con borrado pendiente');
SELECT is(private.confirmar_borrado_documento('LEGAJO',
  current_setting('test.empleado')::bigint, current_setting('test.doc_sensible')::bigint),
  false, 'TK-72: no confirma un documento que no esta pendiente');
SELECT set_config('app.empresa_id', current_setting('test.empresa_otra'), true);
SELECT is(private.confirmar_borrado_documento('LEGAJO',
  current_setting('test.empleado')::bigint, current_setting('test.doc')::bigint),
  false, 'TK-72 · RN-AUT-04: RRHH de otra empresa no confirma el borrado');
SELECT set_config('app.empresa_id', current_setting('test.empresa'), true);
SELECT is((SELECT error FROM private.registrar_entrega(current_setting('test.empleado')::bigint,
  '2026-01-10', 'tk72-borrado-pendiente', NULL, current_setting('test.doc')::bigint, '[]'::jsonb)),
  'EQU-CONSTANCIA-INVALIDA', 'TK-72/EPP: no se acepta una constancia con borrado pendiente');

-- ===== LEGAJO: confirmar =====
SELECT is(private.confirmar_borrado_documento('LEGAJO',
  current_setting('test.empleado')::bigint, current_setting('test.doc')::bigint),
  true, 'TK-72: RRHH confirma el borrado tras retirar el archivo');
SELECT is((SELECT count(*)::integer FROM public.empleado_documentos
  WHERE id = current_setting('test.doc')::bigint),
  0, 'TK-72: la confirmacion elimina la fila');
SELECT is((SELECT datos_anteriores FROM public.auditoria_eventos
  WHERE entidad = 'empleado_documentos' AND accion = 'CONFIRMAR_BORRADO'
    AND entidad_id = current_setting('test.doc')::bigint ORDER BY id DESC LIMIT 1),
  (SELECT jsonb_build_object('empresa_id', id, 'clasificacion', 'NO_SENSIBLE', 'borrado_pendiente', true, 'motivo', 'Duplicado')
     FROM public.empresas WHERE nombre = 'TK-72 borrado prueba'),
  'TK-72: confirmar audita el pendiente y el motivo previos');
SELECT is((SELECT datos_nuevos FROM public.auditoria_eventos
  WHERE entidad = 'empleado_documentos' AND accion = 'CONFIRMAR_BORRADO'
    AND entidad_id = current_setting('test.doc')::bigint ORDER BY id DESC LIMIT 1),
  (SELECT jsonb_build_object('empresa_id', id, 'clasificacion', 'NO_SENSIBLE', 'borrado_pendiente', false, 'motivo', 'Duplicado')
     FROM public.empresas WHERE nombre = 'TK-72 borrado prueba'),
  'TK-72: confirmar audita el cierre sin datos del archivo');
SELECT is(private.confirmar_borrado_documento('LEGAJO',
  current_setting('test.empleado')::bigint, current_setting('test.doc')::bigint),
  true, 'TK-72: confirmar de nuevo es idempotente tras el borrado');
SELECT is((SELECT count(*)::integer FROM public.auditoria_eventos
  WHERE entidad = 'empleado_documentos' AND accion = 'CONFIRMAR_BORRADO'
    AND entidad_id = current_setting('test.doc')::bigint),
  1, 'TK-72: la confirmacion idempotente no audita de nuevo');
SELECT is((SELECT ruta IS NULL AND error IS NULL FROM private.preparar_borrado_documento('LEGAJO',
  current_setting('test.empleado')::bigint, current_setting('test.doc')::bigint, 'Duplicado')),
  true, 'TK-72 · UC-79: preparar tras la confirmacion devuelve ruta y error null (ya confirmado, sin auditar)');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is((SELECT error FROM private.preparar_borrado_documento('LEGAJO',
  current_setting('test.empleado')::bigint, current_setting('test.doc')::bigint, 'Duplicado')),
  'AUT-SIN-PERMISO', 'TK-72 · UC-79: sin permiso, preparar un ya confirmado devuelve error y no el par null');
SELECT is(private.confirmar_borrado_documento('LEGAJO',
  current_setting('test.empleado')::bigint, current_setting('test.doc')::bigint),
  false, 'TK-72: sin permiso tampoco vale la confirmacion idempotente');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);

-- ===== EPP: referencia existente bloquea; referencia nueva valida pasa =====
SELECT is((SELECT error FROM private.registrar_entrega(current_setting('test.empleado')::bigint,
  '2026-01-10', 'tk72-borrado-epp', NULL, current_setting('test.doc_sensible')::bigint, '[]'::jsonb)),
  NULL::text, 'TK-72/EPP: una constancia vigente y no pendiente se acepta como siempre');
SELECT is((SELECT error FROM private.preparar_borrado_documento('LEGAJO',
  current_setting('test.empleado')::bigint, current_setting('test.doc_sensible')::bigint, 'Duplicado')),
  'DOC-REFERENCIA-EPP', 'TK-72/EPP: una constancia referenciada bloquea preparar el borrado');
SELECT is((SELECT ruta FROM private.preparar_borrado_documento('LEGAJO',
  current_setting('test.empleado')::bigint, current_setting('test.doc_sensible')::bigint, 'Duplicado')),
  NULL::text, 'TK-72/EPP: el bloqueo no devuelve ruta');
SELECT ok((SELECT borrado_pendiente_en IS NULL AND motivo_borrado IS NULL
  FROM public.empleado_documentos WHERE id = current_setting('test.doc_sensible')::bigint),
  'TK-72/EPP: el documento referenciado queda intacto, sin pendiente');
SELECT throws_ok(
  $$ UPDATE public.empleado_documentos SET motivo_borrado = 'x'
     WHERE id = current_setting('test.doc_sensible')::bigint $$,
  '23514', NULL, 'TK-72: el motivo de borrado solo existe con el pendiente');
SELECT set_config('app.empresa_id', '', true);
SELECT is((SELECT error FROM private.preparar_borrado_documento('LEGAJO',
  current_setting('test.empleado')::bigint, current_setting('test.doc_sensible')::bigint, 'Duplicado')),
  'AUT-SIN-PERMISO', 'TK-72: sin empresa activa no se prepara ningun borrado');
SELECT set_config('app.empresa_id', current_setting('test.empresa'), true);

-- ===== CERTIFICADO: autorizacion y preparar =====
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is((SELECT error FROM private.preparar_borrado_documento('CERTIFICADO',
  current_setting('test.falta')::bigint, current_setting('test.cert')::bigint, 'Duplicado')),
  'AUT-SIN-PERMISO', 'TK-72: el titular no prepara el borrado de un certificado');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT is((SELECT error FROM private.preparar_borrado_documento('CERTIFICADO',
  current_setting('test.falta')::bigint, current_setting('test.cert')::bigint, 'Duplicado')),
  'AUT-SIN-PERMISO', 'TK-72: el jefe de unidad no prepara el borrado de un certificado');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is((SELECT error FROM private.preparar_borrado_documento('CERTIFICADO',
  current_setting('test.falta')::bigint, current_setting('test.cert')::bigint, '   ')),
  'DOC-BORRADO-MOTIVO-REQUERIDO', 'TK-72: preparar un certificado exige motivo');
SELECT set_config('app.empresa_id', current_setting('test.empresa_otra'), true);
SELECT is((SELECT error FROM private.preparar_borrado_documento('CERTIFICADO',
  current_setting('test.falta')::bigint, current_setting('test.cert')::bigint, 'Duplicado')),
  'AUT-FUERA-DE-ALCANCE', 'TK-72 · RN-AUT-04: RRHH de otra empresa no prepara el borrado del certificado');
SELECT set_config('app.empresa_id', current_setting('test.empresa'), true);
SELECT is((SELECT error FROM private.preparar_borrado_documento('CERTIFICADO',
  current_setting('test.falta')::bigint, 999999999::bigint, 'Duplicado')),
  'AUT-FUERA-DE-ALCANCE', 'TK-72: un certificado inexistente no se prepara');
SELECT is((SELECT error FROM private.preparar_borrado_documento('CERTIFICADO',
  current_setting('test.falta')::bigint, current_setting('test.cert')::bigint, '  Certificado duplicado  ')),
  NULL::text, 'TK-72: RRHH prepara el borrado de un certificado');
SELECT is((SELECT ruta FROM private.preparar_borrado_documento('CERTIFICADO',
  current_setting('test.falta')::bigint, current_setting('test.cert')::bigint, '  Certificado duplicado  ')),
  'tk72-borrado/certificado.pdf', 'TK-72: preparar devuelve la ruta del certificado');
SELECT ok((SELECT borrado_pendiente_en IS NOT NULL AND motivo_borrado = 'Certificado duplicado'
  AND borrado_pendiente_por = '00000000-0000-4000-8000-000000000102'
  FROM public.falta_adjuntos WHERE id = current_setting('test.cert')::bigint),
  'TK-72: el certificado queda pendiente con motivo y autor');
SELECT is((SELECT estado_justificacion::text FROM public.faltas
  WHERE id = current_setting('test.falta')::bigint),
  'PENDIENTE_REVISION', 'TK-72: preparar no cambia el estado de la falta');
SELECT is((SELECT datos_anteriores FROM public.auditoria_eventos
  WHERE entidad = 'falta_adjuntos' AND accion = 'PREPARAR_BORRADO'
    AND entidad_id = current_setting('test.cert')::bigint ORDER BY id DESC LIMIT 1),
  (SELECT jsonb_build_object('empresa_id', id, 'estado_justificacion', 'PENDIENTE_REVISION', 'borrado_pendiente', false)
     FROM public.empresas WHERE nombre = 'TK-72 borrado prueba'),
  'TK-72: preparar audita el estado previo de la falta sin contenido');
SELECT is((SELECT datos_nuevos FROM public.auditoria_eventos
  WHERE entidad = 'falta_adjuntos' AND accion = 'PREPARAR_BORRADO'
    AND entidad_id = current_setting('test.cert')::bigint ORDER BY id DESC LIMIT 1),
  (SELECT jsonb_build_object('empresa_id', id, 'estado_justificacion', 'PENDIENTE_REVISION', 'borrado_pendiente', true, 'motivo', 'Certificado duplicado')
     FROM public.empresas WHERE nombre = 'TK-72 borrado prueba'),
  'TK-72: preparar audita el pendiente del certificado y el motivo');
SELECT is((SELECT count(*)::integer FROM public.auditoria_eventos
  WHERE entidad = 'falta_adjuntos' AND accion = 'PREPARAR_BORRADO'
    AND entidad_id = current_setting('test.cert')::bigint
    AND (datos_nuevos ? 'storage_path' OR datos_nuevos ? 'nombre_archivo'
         OR datos_anteriores ? 'storage_path')),
  0, 'TK-72: la auditoria del certificado no incluye ruta ni nombre');
SELECT is((private.certificados_de_falta(current_setting('test.falta')::bigint))->>'estado',
  'PENDIENTE_REVISION', 'TK-72: el listado del certificado conserva el estado de la falta');
SELECT is((SELECT elem->>'borradoPendiente' FROM jsonb_array_elements(
  (private.certificados_de_falta(current_setting('test.falta')::bigint))->'archivos') elem
  WHERE (elem->>'id')::bigint = current_setting('test.cert')::bigint),
  'true', 'TK-72: RRHH ve el certificado pendiente con borradoPendiente para reintentar');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(private.certificados_de_falta(current_setting('test.falta')::bigint),
  NULL::jsonb, 'TK-72: el titular no ve el certificado pendiente (ni ninguno)');
SELECT is((SELECT count(*)::integer FROM private.certificado_falta_para_enlace(
  current_setting('test.falta')::bigint, current_setting('test.cert')::bigint, true)),
  0, 'TK-72: el titular no descarga el certificado pendiente');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is((SELECT count(*)::integer FROM private.certificado_falta_para_enlace(
  current_setting('test.falta')::bigint, current_setting('test.cert')::bigint, true)),
  0, 'TK-72: ni RRHH descarga un certificado con borrado pendiente');
SELECT is((SELECT ruta FROM private.preparar_borrado_documento('CERTIFICADO',
  current_setting('test.falta')::bigint, current_setting('test.cert')::bigint, 'Otro motivo')),
  'tk72-borrado/certificado.pdf', 'TK-72: el reintento del certificado devuelve la misma ruta');
SELECT is((SELECT count(*)::integer FROM public.auditoria_eventos
  WHERE entidad = 'falta_adjuntos' AND accion = 'PREPARAR_BORRADO'
    AND entidad_id = current_setting('test.cert')::bigint),
  1, 'TK-72: el reintento del certificado no audita de nuevo');
SELECT is(private.confirmar_borrado_documento('CERTIFICADO',
  current_setting('test.falta')::bigint, current_setting('test.cert')::bigint),
  true, 'TK-72: RRHH confirma el borrado del certificado');
SELECT is((SELECT count(*)::integer FROM public.falta_adjuntos
  WHERE id = current_setting('test.cert')::bigint),
  0, 'TK-72: la confirmacion elimina el adjunto');
SELECT results_eq(
  $$ SELECT estado_justificacion::text, justificacion FROM public.faltas
     WHERE id = current_setting('test.falta')::bigint $$,
  $$ VALUES ('PENDIENTE_REVISION'::text, 'En revisión'::text) $$,
  'TK-72: borrar el certificado conserva el estado y la justificación de la falta'
);
SELECT is((SELECT datos_nuevos FROM public.auditoria_eventos
  WHERE entidad = 'falta_adjuntos' AND accion = 'CONFIRMAR_BORRADO'
    AND entidad_id = current_setting('test.cert')::bigint ORDER BY id DESC LIMIT 1),
  (SELECT jsonb_build_object('empresa_id', id, 'estado_justificacion', 'PENDIENTE_REVISION', 'borrado_pendiente', false, 'motivo', 'Certificado duplicado')
     FROM public.empresas WHERE nombre = 'TK-72 borrado prueba'),
  'TK-72: confirmar audita el cierre conservando el estado de la falta');
SELECT is(private.confirmar_borrado_documento('CERTIFICADO',
  current_setting('test.falta')::bigint, current_setting('test.cert')::bigint),
  true, 'TK-72: confirmar el certificado de nuevo es idempotente');
SELECT is((SELECT count(*)::integer FROM public.auditoria_eventos
  WHERE entidad = 'falta_adjuntos' AND accion = 'CONFIRMAR_BORRADO'
    AND entidad_id = current_setting('test.cert')::bigint),
  1, 'TK-72: la confirmacion idempotente del certificado no audita de nuevo');
SELECT is((SELECT ruta IS NULL AND error IS NULL FROM private.preparar_borrado_documento('CERTIFICADO',
  current_setting('test.falta')::bigint, current_setting('test.cert')::bigint, 'Duplicado')),
  true, 'TK-72 · UC-79 · RN-DOC-01: preparar tras confirmar el certificado devuelve el par null solo por ya confirmado');

-- ===== Grants =====
SELECT is(has_function_privilege('rrhh_app', 'private.preparar_borrado_documento(text,bigint,bigint,text)', 'EXECUTE'),
  true, 'TK-72: rrhh_app puede ejecutar preparar_borrado_documento');
SELECT is(has_function_privilege('rrhh_app', 'private.confirmar_borrado_documento(text,bigint,bigint)', 'EXECUTE'),
  true, 'TK-72: rrhh_app puede ejecutar confirmar_borrado_documento');
SELECT is(has_function_privilege('anon', 'private.preparar_borrado_documento(text,bigint,bigint,text)', 'EXECUTE'),
  false, 'TK-72: anon no ejecuta preparar_borrado_documento');
SELECT is(has_table_privilege('rrhh_app', 'public.falta_adjuntos', 'SELECT'),
  false, 'TK-72: rrhh_app no accede directo a falta_adjuntos');
SELECT * FROM finish();
ROLLBACK;
