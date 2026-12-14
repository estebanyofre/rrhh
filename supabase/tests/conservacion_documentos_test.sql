-- TK-88 · UC-79 (extension): conservacion de documentos sin vencimiento
-- automatico. ADMIN/RRHH de la empresa exacta registran y levantan
-- bloqueos con motivo (1..500 tras trim) sobre documentos del legajo y
-- certificados de faltas; un bloqueo activo frena preparar_borrado
-- (DOC-CONSERVACION) y confirmar_borrado (false, sin auditar ni borrar,
-- aunque el bloqueo se registre con el borrado ya pendiente). Los
-- listados solo agregan bloqueadoConservacion=true con bloqueo activo.
-- Solicitudes del titular (ACCESO/RECTIFICACION/SUPRESION, sin mensajes
-- libres): el titular vinculado crea y lista las suyas; ADMIN/RRHH de la
-- empresa exacta lista todas y atiende. El actor sale del contexto
-- app.usuario_id/app.empresa_id (empresa exacta, sin fallback); la
-- sesion verificada/2FA no la chequea esta SQL.
BEGIN;
SELECT plan(87);
INSERT INTO public.empresas (nombre) VALUES ('TK-88 conservacion prueba');
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id, usuario_id)
SELECT '00000088', 'Titular', 'TK-88 conservacion prueba', '2020-01-01', f.id, '00000000-0000-4000-8000-000000000105'
FROM public.formas_pago f JOIN public.empresas e ON e.id = f.empresa_id
WHERE e.nombre = 'TK-88 conservacion prueba' AND f.codigo = 'DEPENDENCIA_100';
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT '00000089', 'Otro', 'TK-88 conservacion prueba', '2020-01-01', forma_pago_default_id
FROM public.empleados WHERE dni = '00000088';
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id, usuario_id)
SELECT '00000090', 'Segundo', 'TK-88 conservacion prueba', '2020-01-01', forma_pago_default_id, '00000000-0000-4000-8000-000000000104'
FROM public.empleados WHERE dni = '00000088';
-- 101 ADMIN, 102 RRHH, 103 FINANZAS, 104 JEFE_UNIDAD, 105 EMPLEADO (titular).
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT (SELECT id FROM public.empresas WHERE nombre = 'TK-88 conservacion prueba'), u.id, p.id, true, 'ACTIVA'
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
INSERT INTO public.empresas (nombre) VALUES ('TK-88 conservacion otra empresa');
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT e.id, '00000000-0000-4000-8000-000000000102', p.id, true, 'ACTIVA'
FROM public.empresas e JOIN public.perfiles p ON p.codigo = 'RRHH'
WHERE e.nombre = 'TK-88 conservacion otra empresa';
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT '00000091', 'Ajeno', 'TK-88 otra empresa', '2020-01-01', f.id
FROM public.formas_pago f JOIN public.empresas e ON e.id = f.empresa_id
WHERE e.nombre = 'TK-88 conservacion otra empresa' AND f.codigo = 'DEPENDENCIA_100';

SELECT set_config('test.empresa', (SELECT id::text FROM public.empresas WHERE nombre = 'TK-88 conservacion prueba'), true);
SELECT set_config('test.empresa_otra', (SELECT id::text FROM public.empresas WHERE nombre = 'TK-88 conservacion otra empresa'), true);
SELECT set_config('test.empleado', (SELECT id::text FROM public.empleados WHERE dni = '00000088'), true);
SELECT set_config('test.empleado_otro', (SELECT id::text FROM public.empleados WHERE dni = '00000089'), true);
SELECT set_config('test.empleado_otra', (SELECT id::text FROM public.empleados WHERE dni = '00000091'), true);

INSERT INTO public.empleado_documentos (empleado_id, titulo, storage_path, nombre_archivo, mime_type, tamano_bytes, clasificacion)
VALUES ((SELECT id FROM public.empleados WHERE dni = '00000088'), 'Bloqueo', 'tk88/legajo-bloqueo.pdf', 'bloqueo.pdf', 'application/pdf', 8, 'NO_SENSIBLE');
INSERT INTO public.empleado_documentos (empleado_id, titulo, storage_path, nombre_archivo, mime_type, tamano_bytes, clasificacion)
VALUES ((SELECT id FROM public.empleados WHERE dni = '00000088'), 'Pendiente', 'tk88/legajo-pendiente.pdf', 'pendiente.pdf', 'application/pdf', 8, 'NO_SENSIBLE');
INSERT INTO public.empleado_documentos (empleado_id, titulo, storage_path, nombre_archivo, mime_type, tamano_bytes, clasificacion)
VALUES ((SELECT id FROM public.empleados WHERE dni = '00000088'), 'Libre', 'tk88/legajo-libre.pdf', 'libre.pdf', 'application/pdf', 8, 'NO_SENSIBLE');
INSERT INTO public.empleado_documentos (empleado_id, titulo, storage_path, nombre_archivo, mime_type, tamano_bytes, clasificacion)
VALUES ((SELECT id FROM public.empleados WHERE dni = '00000089'), 'Ajeno', 'tk88/legajo-ajeno.pdf', 'ajeno.pdf', 'application/pdf', 8, 'NO_SENSIBLE');
INSERT INTO public.empleado_documentos (empleado_id, titulo, storage_path, nombre_archivo, mime_type, tamano_bytes, clasificacion)
VALUES ((SELECT id FROM public.empleados WHERE dni = '00000091'), 'Otra empresa', 'tk88/legajo-otra.pdf', 'otra.pdf', 'application/pdf', 8, 'NO_SENSIBLE');
SELECT set_config('test.doc', (SELECT id::text FROM public.empleado_documentos WHERE storage_path = 'tk88/legajo-bloqueo.pdf'), true);
SELECT set_config('test.doc_pendiente', (SELECT id::text FROM public.empleado_documentos WHERE storage_path = 'tk88/legajo-pendiente.pdf'), true);
SELECT set_config('test.doc_libre', (SELECT id::text FROM public.empleado_documentos WHERE storage_path = 'tk88/legajo-libre.pdf'), true);
SELECT set_config('test.doc_ajeno', (SELECT id::text FROM public.empleado_documentos WHERE storage_path = 'tk88/legajo-ajeno.pdf'), true);
SELECT set_config('test.doc_otra', (SELECT id::text FROM public.empleado_documentos WHERE storage_path = 'tk88/legajo-otra.pdf'), true);

INSERT INTO public.faltas (empleado_id, tipo_falta_id, fecha_desde, fecha_hasta, descuenta_sueldo, exige_certificado)
SELECT e.id, t.id, '2026-01-01', '2026-01-02', t.descuenta_sueldo, true FROM public.empleados e
JOIN public.formas_pago f ON f.id = e.forma_pago_default_id
JOIN public.tipos_falta t ON t.empresa_id = f.empresa_id AND t.codigo = 'ENFERMEDAD'
WHERE e.dni = '00000088';
SELECT set_config('test.falta', (SELECT f.id::text FROM public.faltas f JOIN public.empleados e ON e.id = f.empleado_id WHERE e.dni = '00000088'), true);
UPDATE public.faltas SET estado_justificacion = 'PENDIENTE_REVISION', justificacion = 'En revisión'
WHERE id = current_setting('test.falta')::bigint;
INSERT INTO public.falta_adjuntos (falta_id, storage_path, nombre_archivo, mime_type, tamano_bytes, subido_por)
VALUES (current_setting('test.falta')::bigint, 'tk88/cert-bloqueo.pdf', 'cert-bloqueo.pdf', 'application/pdf', 8, '00000000-0000-4000-8000-000000000105');
INSERT INTO public.falta_adjuntos (falta_id, storage_path, nombre_archivo, mime_type, tamano_bytes, subido_por)
VALUES (current_setting('test.falta')::bigint, 'tk88/cert-pendiente.pdf', 'cert-pendiente.pdf', 'application/pdf', 8, '00000000-0000-4000-8000-000000000105');
SELECT set_config('test.cert', (SELECT id::text FROM public.falta_adjuntos WHERE storage_path = 'tk88/cert-bloqueo.pdf'), true);
SELECT set_config('test.cert_pendiente', (SELECT id::text FROM public.falta_adjuntos WHERE storage_path = 'tk88/cert-pendiente.pdf'), true);

-- ===== LEGAJO: registrar bloqueo, validaciones previas =====
SELECT set_config('app.empresa_id', current_setting('test.empresa'), true);
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is((SELECT error FROM private.registrar_bloqueo_conservacion_documento('OTRO',
  current_setting('test.doc')::bigint, 'Conservacion')),
  'DOC-TIPO-INVALIDO', 'TK-88: un tipo distinto de LEGAJO/CERTIFICADO no registra el bloqueo');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is((SELECT error FROM private.registrar_bloqueo_conservacion_documento('LEGAJO',
  current_setting('test.doc')::bigint, 'Conservacion')),
  'AUT-SIN-PERMISO', 'TK-88: el titular no registra el bloqueo de su documento');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT is((SELECT error FROM private.registrar_bloqueo_conservacion_documento('LEGAJO',
  current_setting('test.doc')::bigint, 'Conservacion')),
  'AUT-SIN-PERMISO', 'TK-88: el jefe de unidad no registra bloqueos');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000103', true);
SELECT is((SELECT error FROM private.registrar_bloqueo_conservacion_documento('LEGAJO',
  current_setting('test.doc')::bigint, 'Conservacion')),
  'AUT-SIN-PERMISO', 'TK-88: Finanzas no registra bloqueos');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT set_config('app.empresa_id', current_setting('test.empresa_otra'), true);
SELECT is((SELECT error FROM private.registrar_bloqueo_conservacion_documento('LEGAJO',
  current_setting('test.doc')::bigint, 'Conservacion')),
  'AUT-FUERA-DE-ALCANCE', 'TK-88: RRHH de otra empresa no registra el bloqueo');
SELECT set_config('app.empresa_id', current_setting('test.empresa'), true);
SELECT is((SELECT error FROM private.registrar_bloqueo_conservacion_documento('LEGAJO',
  current_setting('test.doc_otra')::bigint, 'Conservacion')),
  'AUT-FUERA-DE-ALCANCE', 'TK-88: un documento de otra empresa no se bloquea');
SELECT is((SELECT error FROM private.registrar_bloqueo_conservacion_documento('LEGAJO',
  999999999::bigint, 'Conservacion')),
  'AUT-FUERA-DE-ALCANCE', 'TK-88: un documento inexistente no se bloquea');
SELECT set_config('app.empresa_id', '', true);
SELECT is((SELECT error FROM private.registrar_bloqueo_conservacion_documento('LEGAJO',
  current_setting('test.doc')::bigint, 'Conservacion')),
  'AUT-FUERA-DE-ALCANCE', 'TK-88: sin empresa exacta del actor no se registra ningun bloqueo');
SELECT set_config('app.empresa_id', current_setting('test.empresa'), true);
SELECT is((SELECT error FROM private.registrar_bloqueo_conservacion_documento('LEGAJO',
  current_setting('test.doc')::bigint, '   ')),
  'DOC-CONSERVACION-MOTIVO-REQUERIDO', 'TK-88: registrar exige un motivo de conservacion');
SELECT is((SELECT error FROM private.registrar_bloqueo_conservacion_documento('LEGAJO',
  current_setting('test.doc')::bigint, repeat('x', 501))),
  'DOC-CONSERVACION-MOTIVO-REQUERIDO', 'TK-88: el motivo de conservacion supera los 500 caracteres');
SELECT set_config('test.bloqueo_legajo', (SELECT id::text FROM private.registrar_bloqueo_conservacion_documento('LEGAJO',
  current_setting('test.doc')::bigint, '  Conservacion legal  ')), true);
SELECT is((SELECT motivo FROM private.bloqueos_conservacion_documentos
  WHERE id = current_setting('test.bloqueo_legajo')::bigint),
  'Conservacion legal', 'TK-88: RRHH registra el bloqueo del legajo con el motivo recortado');
SELECT ok((SELECT empresa_id = current_setting('test.empresa')::bigint
  AND empleado_id = current_setting('test.empleado')::bigint
  AND creado_por = '00000000-0000-4000-8000-000000000102'
  AND tipo_documento = 'LEGAJO' AND documento_id = current_setting('test.doc')::bigint
  AND creado_en IS NOT NULL AND levantado_en IS NULL
  FROM private.bloqueos_conservacion_documentos WHERE id = current_setting('test.bloqueo_legajo')::bigint),
  'TK-88: el bloqueo guarda empresa, empleado, autor y documento');
SELECT is((SELECT error FROM private.registrar_bloqueo_conservacion_documento('LEGAJO',
  current_setting('test.doc')::bigint, 'Otro motivo')),
  'DOC-CONSERVACION-YA-BLOQUEADO', 'TK-88: un documento ya bloqueado no admite un segundo bloqueo activo');
SELECT is((SELECT elem->>'bloqueadoConservacion' FROM jsonb_array_elements(
  private.listar_documentos_legajo(current_setting('test.empleado')::bigint)) elem
  WHERE (elem->>'id')::bigint = current_setting('test.doc')::bigint),
  'true', 'TK-88: el listado del legajo marca bloqueadoConservacion en el bloqueado');
SELECT is((SELECT elem ? 'bloqueadoConservacion' FROM jsonb_array_elements(
  private.listar_documentos_legajo(current_setting('test.empleado')::bigint)) elem
  WHERE (elem->>'id')::bigint = current_setting('test.doc_libre')::bigint),
  false, 'TK-88: sin bloqueo activo el archivo no lleva la clave bloqueadoConservacion');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is((SELECT count(*)::integer FROM private.listar_bloqueos_conservacion_documentos()),
  0, 'TK-88: el titular no lista bloqueos de conservacion');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is((SELECT documento_nombre FROM private.listar_bloqueos_conservacion_documentos()
  WHERE id = current_setting('test.bloqueo_legajo')::bigint),
  'bloqueo.pdf', 'TK-88: RRHH lista el bloqueo con el nombre del archivo');
SELECT is((SELECT error FROM private.preparar_borrado_documento('LEGAJO',
  current_setting('test.empleado')::bigint, current_setting('test.doc')::bigint, 'Duplicado')),
  'DOC-CONSERVACION', 'TK-88: preparar el borrado de un bloqueado devuelve DOC-CONSERVACION');
SELECT is((SELECT ruta FROM private.preparar_borrado_documento('LEGAJO',
  current_setting('test.empleado')::bigint, current_setting('test.doc')::bigint, 'Duplicado')),
  NULL::text, 'TK-88: el bloqueo no devuelve ruta para borrar');
SELECT ok((SELECT borrado_pendiente_en IS NULL AND motivo_borrado IS NULL
  FROM public.empleado_documentos WHERE id = current_setting('test.doc')::bigint),
  'TK-88: el documento bloqueado no queda con borrado pendiente');

-- ===== LEGAJO: levantar =====
SELECT is(private.levantar_bloqueo_conservacion_documento(current_setting('test.bloqueo_legajo')::bigint, '   '),
  'DOC-CONSERVACION-MOTIVO-REQUERIDO', 'TK-88: levantar exige un motivo');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(private.levantar_bloqueo_conservacion_documento(current_setting('test.bloqueo_legajo')::bigint, 'Resuelto'),
  'AUT-SIN-PERMISO', 'TK-88: el titular no levanta el bloqueo');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT set_config('app.empresa_id', current_setting('test.empresa_otra'), true);
SELECT is(private.levantar_bloqueo_conservacion_documento(current_setting('test.bloqueo_legajo')::bigint, 'Resuelto'),
  'AUT-FUERA-DE-ALCANCE', 'TK-88: RRHH de otra empresa no levanta el bloqueo');
SELECT set_config('app.empresa_id', current_setting('test.empresa'), true);
SELECT is(private.levantar_bloqueo_conservacion_documento(current_setting('test.bloqueo_legajo')::bigint, '  Resuelto  '),
  NULL::text, 'TK-88: RRHH levanta el bloqueo de la empresa exacta');
SELECT ok((SELECT levantado_por = '00000000-0000-4000-8000-000000000102' AND levantado_en IS NOT NULL
  AND motivo_levantamiento = 'Resuelto'
  FROM private.bloqueos_conservacion_documentos WHERE id = current_setting('test.bloqueo_legajo')::bigint),
  'TK-88: el levantamiento guarda autor, fecha y motivo recortado');
SELECT is(private.levantar_bloqueo_conservacion_documento(current_setting('test.bloqueo_legajo')::bigint, 'Resuelto'),
  'DOC-CONSERVACION-YA-LEVANTADO', 'TK-88: un bloqueo levantado no se levanta de nuevo');
SELECT is((SELECT elem ? 'bloqueadoConservacion' FROM jsonb_array_elements(
  private.listar_documentos_legajo(current_setting('test.empleado')::bigint)) elem
  WHERE (elem->>'id')::bigint = current_setting('test.doc')::bigint),
  false, 'TK-88: levantado el bloqueo el listado ya no marca el archivo');

-- ===== LEGAJO: bloquear tras preparar frena confirmar =====
SELECT is((SELECT error FROM private.preparar_borrado_documento('LEGAJO',
  current_setting('test.empleado')::bigint, current_setting('test.doc')::bigint, 'Duplicado')),
  NULL::text, 'TK-88: levantado el bloqueo, preparar el borrado vuelve a funcionar');
SELECT is((SELECT error FROM private.preparar_borrado_documento('LEGAJO',
  current_setting('test.empleado')::bigint, current_setting('test.doc_pendiente')::bigint, 'Duplicado')),
  NULL::text, 'TK-88: preparar el pendiente a bloquear funciona');
SELECT set_config('test.bloqueo_pendiente', (SELECT id::text FROM private.registrar_bloqueo_conservacion_documento('LEGAJO',
  current_setting('test.doc_pendiente')::bigint, 'Conservacion')), true);
SELECT ok((SELECT EXISTS (SELECT 1 FROM private.bloqueos_conservacion_documentos
    WHERE id = current_setting('test.bloqueo_pendiente')::bigint AND levantado_en IS NULL)
  AND EXISTS (SELECT 1 FROM public.empleado_documentos
    WHERE id = current_setting('test.doc_pendiente')::bigint AND borrado_pendiente_en IS NOT NULL)),
  'TK-88: el bloqueo se registra aunque el documento ya este con borrado pendiente');
SELECT is(private.confirmar_borrado_documento('LEGAJO',
  current_setting('test.empleado')::bigint, current_setting('test.doc_pendiente')::bigint),
  false, 'TK-88: confirmar con bloqueo activo devuelve false y no borra');
SELECT ok((SELECT EXISTS (SELECT 1 FROM public.empleado_documentos
    WHERE id = current_setting('test.doc_pendiente')::bigint AND borrado_pendiente_en IS NOT NULL)),
  'TK-88: tras el confirmar frenado el documento sigue pendiente');
SELECT is((SELECT count(*)::integer FROM public.auditoria_eventos
  WHERE entidad = 'empleado_documentos' AND accion = 'CONFIRMAR_BORRADO'
    AND entidad_id = current_setting('test.doc_pendiente')::bigint),
  0, 'TK-88: el confirmar frenado no audita');
SELECT is(private.levantar_bloqueo_conservacion_documento(current_setting('test.bloqueo_pendiente')::bigint, 'Resuelto'),
  NULL::text, 'TK-88: se levanta el bloqueo del pendiente');
SELECT is(private.confirmar_borrado_documento('LEGAJO',
  current_setting('test.empleado')::bigint, current_setting('test.doc_pendiente')::bigint),
  true, 'TK-88: levantado el bloqueo, confirmar el pendiente borra');
SELECT is(private.confirmar_borrado_documento('LEGAJO',
  current_setting('test.empleado')::bigint, current_setting('test.doc')::bigint),
  true, 'TK-88: el primer documento tambien se confirma tras levantar');

-- ===== CERTIFICADO: bloqueo, preparar frenado y flujo pendiente =====
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is((SELECT error FROM private.registrar_bloqueo_conservacion_documento('CERTIFICADO',
  current_setting('test.cert')::bigint, 'Conservacion')),
  'AUT-SIN-PERMISO', 'TK-88: el titular no bloquea un certificado');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT set_config('test.bloqueo_cert', (SELECT id::text FROM private.registrar_bloqueo_conservacion_documento('CERTIFICADO',
  current_setting('test.cert')::bigint, '  Conservacion certificado  ')), true);
SELECT is((SELECT motivo || '|' || tipo_documento FROM private.bloqueos_conservacion_documentos
  WHERE id = current_setting('test.bloqueo_cert')::bigint),
  'Conservacion certificado|CERTIFICADO', 'TK-88: RRHH bloquea el certificado con el motivo recortado');
SELECT ok((SELECT empleado_id = current_setting('test.empleado')::bigint
  FROM private.bloqueos_conservacion_documentos WHERE id = current_setting('test.bloqueo_cert')::bigint),
  'TK-88: el bloqueo del certificado guarda el empleado dueno de la falta');
SELECT is((SELECT error FROM private.registrar_bloqueo_conservacion_documento('CERTIFICADO',
  current_setting('test.cert')::bigint, 'Otro motivo')),
  'DOC-CONSERVACION-YA-BLOQUEADO', 'TK-88: el certificado ya bloqueado no admite otro bloqueo');
SELECT is((SELECT elem->>'bloqueadoConservacion' FROM jsonb_array_elements(
  (private.certificados_de_falta(current_setting('test.falta')::bigint))->'archivos') elem
  WHERE (elem->>'id')::bigint = current_setting('test.cert')::bigint),
  'true', 'TK-88: el listado de certificados marca bloqueadoConservacion en el bloqueado');
SELECT is((SELECT elem ? 'bloqueadoConservacion' FROM jsonb_array_elements(
  (private.certificados_de_falta(current_setting('test.falta')::bigint))->'archivos') elem
  WHERE (elem->>'id')::bigint = current_setting('test.cert_pendiente')::bigint),
  false, 'TK-88: el certificado sin bloqueo no lleva la clave');
SELECT is((SELECT documento_nombre FROM private.listar_bloqueos_conservacion_documentos()
  WHERE id = current_setting('test.bloqueo_cert')::bigint),
  'cert-bloqueo.pdf', 'TK-88: el listado de bloqueos nombra el certificado');
SELECT is((SELECT error FROM private.preparar_borrado_documento('CERTIFICADO',
  current_setting('test.falta')::bigint, current_setting('test.cert')::bigint, 'Duplicado')),
  'DOC-CONSERVACION', 'TK-88: preparar el certificado bloqueado devuelve DOC-CONSERVACION');
SELECT ok((SELECT borrado_pendiente_en IS NULL
  FROM public.falta_adjuntos WHERE id = current_setting('test.cert')::bigint),
  'TK-88: el certificado bloqueado no queda pendiente');
SELECT is((SELECT error FROM private.preparar_borrado_documento('CERTIFICADO',
  current_setting('test.falta')::bigint, current_setting('test.cert_pendiente')::bigint, 'Duplicado')),
  NULL::text, 'TK-88: RRHH prepara el segundo certificado');
SELECT set_config('test.bloqueo_cert_pendiente', (SELECT id::text FROM private.registrar_bloqueo_conservacion_documento('CERTIFICADO',
  current_setting('test.cert_pendiente')::bigint, 'Conservacion')), true);
SELECT is(private.confirmar_borrado_documento('CERTIFICADO',
  current_setting('test.falta')::bigint, current_setting('test.cert_pendiente')::bigint),
  false, 'TK-88: confirmar el certificado bloqueado devuelve false');
SELECT ok((SELECT EXISTS (SELECT 1 FROM public.falta_adjuntos
    WHERE id = current_setting('test.cert_pendiente')::bigint AND borrado_pendiente_en IS NOT NULL)),
  'TK-88: el certificado sigue pendiente tras el confirmar frenado');
SELECT is(private.levantar_bloqueo_conservacion_documento(current_setting('test.bloqueo_cert_pendiente')::bigint, 'Resuelto'),
  NULL::text, 'TK-88: se levanta el bloqueo del certificado pendiente');
SELECT is(private.confirmar_borrado_documento('CERTIFICADO',
  current_setting('test.falta')::bigint, current_setting('test.cert_pendiente')::bigint),
  true, 'TK-88: levantado el bloqueo, el certificado se confirma');
SELECT is(private.levantar_bloqueo_conservacion_documento(current_setting('test.bloqueo_cert')::bigint, 'Resuelto'),
  NULL::text, 'TK-88: tambien se levanta el bloqueo del primer certificado');

-- ===== Solicitudes del titular: crear =====
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is((SELECT error FROM private.crear_solicitud_titular_documento('OTRO', NULL, NULL)),
  'DOC-SOLICITUD-TIPO-INVALIDO', 'TK-88: un tipo de solicitud distinto no se crea');
SELECT is((SELECT error FROM private.crear_solicitud_titular_documento('ACCESO', 'OTRO', current_setting('test.doc_libre')::bigint)),
  'DOC-TIPO-INVALIDO', 'TK-88: un tipo de documento invalido no se crea');
SELECT is((SELECT error FROM private.crear_solicitud_titular_documento('ACCESO', 'LEGAJO', NULL)),
  'DOC-SOLICITUD-DOCUMENTO-INVALIDO', 'TK-88: tipo de documento sin documento no se crea');
SELECT is((SELECT error FROM private.crear_solicitud_titular_documento('ACCESO', 'LEGAJO', current_setting('test.doc_ajeno')::bigint)),
  'AUT-FUERA-DE-ALCANCE', 'TK-88: el titular no solicita un documento ajeno');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is((SELECT error FROM private.crear_solicitud_titular_documento('ACCESO', NULL, NULL)),
  'AUT-FUERA-DE-ALCANCE', 'TK-88: quien no es titular vinculado no crea solicitudes');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT set_config('app.empresa_id', current_setting('test.empresa_otra'), true);
SELECT is((SELECT error FROM private.crear_solicitud_titular_documento('ACCESO', NULL, NULL)),
  'AUT-FUERA-DE-ALCANCE', 'TK-88: el titular de otra empresa pedida no crea la solicitud aca');
SELECT set_config('app.empresa_id', '', true);
SELECT is((SELECT error FROM private.crear_solicitud_titular_documento('ACCESO', NULL, NULL)),
  'AUT-FUERA-DE-ALCANCE', 'TK-88: sin empresa exacta el titular no crea solicitudes');
SELECT set_config('app.empresa_id', current_setting('test.empresa'), true);
SELECT set_config('test.solicitud_acceso', (SELECT id::text FROM private.crear_solicitud_titular_documento('ACCESO', NULL, NULL)), true);
SELECT ok((SELECT estado = 'PENDIENTE' AND empresa_id = current_setting('test.empresa')::bigint
  AND empleado_id = current_setting('test.empleado')::bigint
  AND usuario_id = '00000000-0000-4000-8000-000000000105'
  AND documento_tipo IS NULL AND documento_id IS NULL AND atendida_en IS NULL
  FROM private.solicitudes_titulares_documentos WHERE id = current_setting('test.solicitud_acceso')::bigint),
  'TK-88: el titular crea su solicitud de acceso sin documento');
SELECT set_config('test.solicitud_rectificacion', (SELECT id::text FROM private.crear_solicitud_titular_documento('RECTIFICACION', 'LEGAJO', current_setting('test.doc_libre')::bigint)), true);
SELECT ok((SELECT estado = 'PENDIENTE' AND documento_tipo = 'LEGAJO'
  AND documento_id = current_setting('test.doc_libre')::bigint
  FROM private.solicitudes_titulares_documentos WHERE id = current_setting('test.solicitud_rectificacion')::bigint),
  'TK-88: el titular crea la rectificacion de su documento del legajo');
SELECT set_config('test.solicitud_supresion', (SELECT id::text FROM private.crear_solicitud_titular_documento('SUPRESION', 'CERTIFICADO', current_setting('test.cert')::bigint)), true);
SELECT ok((SELECT estado = 'PENDIENTE' AND documento_tipo = 'CERTIFICADO'
  AND documento_id = current_setting('test.cert')::bigint
  FROM private.solicitudes_titulares_documentos WHERE id = current_setting('test.solicitud_supresion')::bigint),
  'TK-88: el titular crea la supresion de su certificado');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT set_config('test.solicitud_ajena', (SELECT id::text FROM private.crear_solicitud_titular_documento('ACCESO', NULL, NULL)), true);

-- ===== Solicitudes: listar segun el actor =====
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is((SELECT count(*)::integer FROM private.listar_solicitudes_titulares_mcp()),
  3, 'TK-88: el titular lista solo sus tres solicitudes');
SELECT is((SELECT count(*)::integer FROM private.listar_solicitudes_titulares_mcp()
  WHERE id = current_setting('test.solicitud_ajena')::bigint),
  0, 'TK-88: el titular no ve la solicitud ajena');
SELECT is((SELECT solicitante FROM private.listar_solicitudes_titulares_mcp()
  WHERE id = current_setting('test.solicitud_acceso')::bigint),
  'Elena Vargas', 'TK-88: el titular ve su propio nombre en su solicitud');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT is((SELECT count(*)::integer FROM private.listar_solicitudes_titulares_mcp()),
  1, 'TK-88: el segundo titular lista solo la suya');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000103', true);
SELECT is((SELECT count(*)::integer FROM private.listar_solicitudes_titulares_mcp()),
  0, 'TK-88: Finanzas no lista solicitudes de titulares');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is((SELECT count(*)::integer FROM private.listar_solicitudes_titulares_mcp()),
  4, 'TK-88: RRHH lista todas las solicitudes de su empresa exacta');
SELECT is((SELECT solicitante FROM private.listar_solicitudes_titulares_mcp()
  WHERE id = current_setting('test.solicitud_ajena')::bigint),
  'Diego Sosa', 'TK-88: RRHH ve el nombre del solicitante ajeno');
SELECT set_config('app.empresa_id', current_setting('test.empresa_otra'), true);
SELECT is((SELECT count(*)::integer FROM private.listar_solicitudes_titulares_mcp()),
  0, 'TK-88: RRHH de otra empresa no lista solicitudes');
SELECT set_config('app.empresa_id', current_setting('test.empresa'), true);

-- ===== Solicitudes: atender =====
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(private.atender_solicitud_titular_documento(current_setting('test.solicitud_acceso')::bigint),
  'AUT-SIN-PERMISO', 'TK-88: el titular no atiende su propia solicitud');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT set_config('app.empresa_id', current_setting('test.empresa_otra'), true);
SELECT is(private.atender_solicitud_titular_documento(current_setting('test.solicitud_acceso')::bigint),
  'AUT-FUERA-DE-ALCANCE', 'TK-88: RRHH de otra empresa no atiende la solicitud');
SELECT set_config('app.empresa_id', current_setting('test.empresa'), true);
SELECT is(private.atender_solicitud_titular_documento(999999999::bigint),
  'AUT-FUERA-DE-ALCANCE', 'TK-88: una solicitud inexistente no se atiende');
SELECT is(private.atender_solicitud_titular_documento(current_setting('test.solicitud_acceso')::bigint),
  NULL::text, 'TK-88: RRHH atiende la solicitud de su empresa exacta');
SELECT ok((SELECT estado = 'ATENDIDA'
  AND atendida_por = '00000000-0000-4000-8000-000000000102' AND atendida_en IS NOT NULL
  FROM private.solicitudes_titulares_documentos WHERE id = current_setting('test.solicitud_acceso')::bigint),
  'TK-88: la solicitud queda ATENDIDA con autor y fecha');
SELECT is(private.atender_solicitud_titular_documento(current_setting('test.solicitud_acceso')::bigint),
  'DOC-SOLICITUD-YA-ATENDIDA', 'TK-88: una solicitud atendida no se atiende de nuevo');
SELECT is((SELECT estado FROM private.listar_solicitudes_titulares_mcp()
  WHERE id = current_setting('test.solicitud_acceso')::bigint),
  'ATENDIDA', 'TK-88: el listado de RRHH muestra la solicitud atendida');

-- ===== Coherencia de tablas y grants =====
SELECT throws_ok(
  $$ INSERT INTO private.bloqueos_conservacion_documentos
       (empresa_id, empleado_id, creado_por, tipo_documento, documento_id, motivo, levantado_por)
     VALUES (current_setting('test.empresa')::bigint, current_setting('test.empleado')::bigint,
       '00000000-0000-4000-8000-000000000102', 'LEGAJO', current_setting('test.doc_libre')::bigint,
       'Motivo', '00000000-0000-4000-8000-000000000102') $$,
  '23514', NULL, 'TK-88: el levantamiento exige autor, fecha y motivo juntos');
SELECT is(has_function_privilege('rrhh_app', 'private.registrar_bloqueo_conservacion_documento(text,bigint,text)', 'EXECUTE'),
  true, 'TK-88: rrhh_app ejecuta registrar_bloqueo_conservacion_documento');
SELECT is(has_function_privilege('rrhh_app', 'private.levantar_bloqueo_conservacion_documento(bigint,text)', 'EXECUTE'),
  true, 'TK-88: rrhh_app ejecuta levantar_bloqueo_conservacion_documento');
SELECT is(has_function_privilege('rrhh_app', 'private.listar_bloqueos_conservacion_documentos()', 'EXECUTE'),
  true, 'TK-88: rrhh_app ejecuta listar_bloqueos_conservacion_documentos');
SELECT is(has_function_privilege('rrhh_app', 'private.crear_solicitud_titular_documento(text,text,bigint)', 'EXECUTE'),
  true, 'TK-88: rrhh_app ejecuta crear_solicitud_titular_documento');
SELECT is(has_function_privilege('rrhh_app', 'private.listar_solicitudes_titulares_mcp()', 'EXECUTE'),
  true, 'TK-88: rrhh_app ejecuta listar_solicitudes_titulares_mcp');
SELECT is(has_function_privilege('rrhh_app', 'private.atender_solicitud_titular_documento(bigint)', 'EXECUTE'),
  true, 'TK-88: rrhh_app ejecuta atender_solicitud_titular_documento');
SELECT is(has_function_privilege('anon', 'private.listar_bloqueos_conservacion_documentos()', 'EXECUTE'),
  false, 'TK-88: anon no ejecuta el listado de bloqueos');
SELECT is(has_function_privilege('rrhh_app', 'private._documento_conservacion_bloqueado(text,bigint)', 'EXECUTE'),
  false, 'TK-88: rrhh_app no ejecuta el helper privado de bloqueo');
SELECT is(has_table_privilege('rrhh_app', 'private.bloqueos_conservacion_documentos', 'SELECT'),
  false, 'TK-88: rrhh_app no lee directo la tabla de bloqueos');
SELECT is(has_table_privilege('rrhh_app', 'private.solicitudes_titulares_documentos', 'SELECT'),
  false, 'TK-88: rrhh_app no lee directo la tabla de solicitudes');
SELECT * FROM finish();
ROLLBACK;
