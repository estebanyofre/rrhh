-- TK-72: documentos del legajo sensibles hasta clasificarlos (ADMIN/RRHH).
-- Todo documento nace PENDIENTE (incluidos los historicos, por el DEFAULT) y
-- solo ADMIN/RRHH con personal:leer (lectura/descarga) o personal:escribir
-- (clasificar), en la empresa activa y con alcance, ven todo; el titular
-- solo ve/descarga los NO_SENSIBLE. Otros perfiles no ven ninguno.
BEGIN;
SELECT plan(36);
INSERT INTO public.empresas (nombre) VALUES ('TK-72 docs prueba');
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id, usuario_id)
SELECT '00000072', 'Titular', 'TK-72 docs prueba', '2020-01-01', f.id, '00000000-0000-4000-8000-000000000105'
FROM public.formas_pago f JOIN public.empresas e ON e.id = f.empresa_id
WHERE e.nombre = 'TK-72 docs prueba' AND f.codigo = 'DEPENDENCIA_100';
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT '00000073', 'Otro', 'TK-72 docs prueba', '2020-01-01', forma_pago_default_id
FROM public.empleados WHERE dni = '00000072';
-- 101 ADMIN, 102 RRHH, 103 FINANZAS, 104 JEFE_UNIDAD, 105 EMPLEADO (titular).
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT (SELECT id FROM public.empresas WHERE nombre = 'TK-72 docs prueba'), u.id, p.id, true, 'ACTIVA'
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
SELECT id, 'TK72U', 'Unidad TK72' FROM public.empresas WHERE nombre = 'TK-72 docs prueba';
INSERT INTO public.usuario_unidad_negocio (empresa_id, usuario_id, unidad_negocio_id)
SELECT e.id, '00000000-0000-4000-8000-000000000104'::uuid, un.id
FROM public.empresas e
JOIN public.unidades_negocio un ON un.empresa_id = e.id AND un.codigo = 'TK72U'
WHERE e.nombre = 'TK-72 docs prueba';
INSERT INTO public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
SELECT (SELECT id FROM public.empleados WHERE dni = '00000072'), id, '2020-01-01'
FROM public.unidades_negocio WHERE codigo = 'TK72U';
INSERT INTO public.empresas (nombre) VALUES ('TK-72 docs otra empresa');
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT e.id, '00000000-0000-4000-8000-000000000102', p.id, true, 'ACTIVA'
FROM public.empresas e JOIN public.perfiles p ON p.codigo = 'RRHH'
WHERE e.nombre = 'TK-72 docs otra empresa';

SELECT set_config('test.empresa', (SELECT id::text FROM public.empresas WHERE nombre = 'TK-72 docs prueba'), true);
SELECT set_config('test.empresa_otra', (SELECT id::text FROM public.empresas WHERE nombre = 'TK-72 docs otra empresa'), true);
SELECT set_config('test.empleado', (SELECT id::text FROM public.empleados WHERE dni = '00000072'), true);
SELECT set_config('test.empleado_otro', (SELECT id::text FROM public.empleados WHERE dni = '00000073'), true);
-- Sin clasificacion explicita: nace PENDIENTE (como los historicos al migrar).
INSERT INTO public.empleado_documentos (empleado_id, titulo, storage_path, nombre_archivo, mime_type, tamano_bytes)
VALUES ((SELECT id FROM public.empleados WHERE dni = '00000072'), 'Pendiente', 'tk72/pendiente.pdf', 'pendiente.pdf', 'application/pdf', 8);
INSERT INTO public.empleado_documentos (empleado_id, titulo, storage_path, nombre_archivo, mime_type, tamano_bytes, clasificacion)
VALUES ((SELECT id FROM public.empleados WHERE dni = '00000072'), 'Sensible', 'tk72/sensible.pdf', 'sensible.pdf', 'application/pdf', 8, 'SENSIBLE');
INSERT INTO public.empleado_documentos (empleado_id, titulo, storage_path, nombre_archivo, mime_type, tamano_bytes, clasificacion)
VALUES ((SELECT id FROM public.empleados WHERE dni = '00000072'), 'No sensible', 'tk72/no-sensible.pdf', 'no-sensible.pdf', 'application/pdf', 8, 'NO_SENSIBLE');
SELECT set_config('test.doc_pendiente', (SELECT id::text FROM public.empleado_documentos WHERE storage_path = 'tk72/pendiente.pdf'), true);
SELECT set_config('test.doc_sensible', (SELECT id::text FROM public.empleado_documentos WHERE storage_path = 'tk72/sensible.pdf'), true);
SELECT set_config('test.doc_no_sensible', (SELECT id::text FROM public.empleado_documentos WHERE storage_path = 'tk72/no-sensible.pdf'), true);

-- (1) Estado inicial y dominio cerrado de la clasificacion.
SELECT is((SELECT clasificacion FROM public.empleado_documentos WHERE id = current_setting('test.doc_pendiente')::bigint),
  'PENDIENTE', 'TK-72: todo documento nace PENDIENTE (sensible hasta clasificar)');
SELECT throws_ok(
  $$ UPDATE public.empleado_documentos SET clasificacion = 'OTRO'
     WHERE id = current_setting('test.doc_pendiente')::bigint $$,
  '23514', NULL, 'TK-72: la clasificacion solo admite PENDIENTE, SENSIBLE o NO_SENSIBLE'
);

-- RRHH autorizado: ve los tres, con la clave clasificacion.
SELECT set_config('app.empresa_id', current_setting('test.empresa'), true);
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT results_eq(
  $$ SELECT elem->>'clasificacion' FROM jsonb_array_elements(
       private.listar_documentos_legajo(current_setting('test.empleado')::bigint)) elem
     ORDER BY (elem->>'id')::bigint DESC $$,
  $$ VALUES ('NO_SENSIBLE'::text), ('SENSIBLE'::text), ('PENDIENTE'::text) $$,
  'TK-72: RRHH lista todos los documentos con su clasificacion'
);
SELECT is((SELECT bool_and(elem ? 'clasificacion' AND elem ? 'id' AND elem ? 'nombre')
             FROM jsonb_array_elements(private.listar_documentos_legajo(current_setting('test.empleado')::bigint)) elem),
  true, 'TK-72: el listado expone id, nombre y clasificacion'
);

-- Titular: solo NO_SENSIBLE.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT results_eq(
  $$ SELECT elem->>'clasificacion' FROM jsonb_array_elements(
       private.listar_documentos_legajo(current_setting('test.empleado')::bigint)) elem $$,
  $$ VALUES ('NO_SENSIBLE'::text) $$,
  'TK-72: el titular solo lista los NO_SENSIBLE'
);
SELECT is((SELECT ruta FROM private.documento_legajo_para_descarga(
             current_setting('test.empleado')::bigint, current_setting('test.doc_no_sensible')::bigint)),
  'tk72/no-sensible.pdf', 'TK-72: el titular descarga su NO_SENSIBLE'
);
SELECT is((SELECT count(*)::integer FROM private.documento_legajo_para_descarga(
             current_setting('test.empleado')::bigint, current_setting('test.doc_sensible')::bigint)),
  0, 'TK-72: el titular no descarga un SENSIBLE'
);
SELECT is((SELECT count(*)::integer FROM private.documento_legajo_para_descarga(
             current_setting('test.empleado')::bigint, current_setting('test.doc_pendiente')::bigint)),
  0, 'TK-72: el titular no descarga un PENDIENTE'
);
SELECT is((SELECT count(*)::integer FROM public.auditoria_eventos
             WHERE entidad = 'empleado_documentos' AND accion = 'SOLICITAR_ACCESO'
               AND entidad_id = current_setting('test.doc_sensible')::bigint),
  0, 'TK-72: una descarga denegada no audita'
);
SELECT is(private.clasificar_documento_legajo(current_setting('test.empleado')::bigint,
             current_setting('test.doc_pendiente')::bigint, false),
  false, 'TK-72: el titular no clasifica'
);

-- Otros perfiles: ni listado ni descarga (incluido el jefe en su unidad: EPP).
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT is(private.listar_documentos_legajo(current_setting('test.empleado')::bigint),
  NULL::jsonb, 'TK-72: el jefe de unidad no lista documentos del legajo'
);
SELECT is((SELECT count(*)::integer FROM jsonb_array_elements(coalesce(
             private.listar_documentos_legajo(current_setting('test.empleado')::bigint), '[]'::jsonb))),
  0, 'TK-72/EPP: opcionesEntrega del jefe recibe la lista vacia, sin romper'
);
SELECT is((SELECT count(*)::integer FROM private.documento_legajo_para_descarga(
             current_setting('test.empleado')::bigint, current_setting('test.doc_no_sensible')::bigint)),
  0, 'TK-72: el jefe de unidad no descarga ni un NO_SENSIBLE ajeno'
);
SELECT is(private.clasificar_documento_legajo(current_setting('test.empleado')::bigint,
             current_setting('test.doc_pendiente')::bigint, false),
  false, 'TK-72: el jefe de unidad no clasifica'
);
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000103', true);
SELECT is(private.listar_documentos_legajo(current_setting('test.empleado')::bigint),
  NULL::jsonb, 'TK-72: Finanzas no lista documentos del legajo'
);
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000100', true);
SELECT is(private.listar_documentos_legajo(current_setting('test.empleado')::bigint),
  NULL::jsonb, 'TK-72: el super admin sin membresia no lista documentos del legajo'
);

-- RRHH autorizado: descarga todo y cada solicitud autorizada audita (como cert).
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is((SELECT ruta FROM private.documento_legajo_para_descarga(
             current_setting('test.empleado')::bigint, current_setting('test.doc_sensible')::bigint)),
  'tk72/sensible.pdf', 'TK-72: RRHH descarga un SENSIBLE'
);
SELECT is((SELECT datos_nuevos FROM public.auditoria_eventos
             WHERE entidad = 'empleado_documentos' AND accion = 'SOLICITAR_ACCESO'
               AND entidad_id = current_setting('test.doc_sensible')::bigint ORDER BY id DESC LIMIT 1),
  (SELECT jsonb_build_object('empresa_id', id, 'modo', 'DESCARGA')
     FROM public.empresas WHERE nombre = 'TK-72 docs prueba'),
  'TK-72: la descarga audita SOLICITAR_ACCESO con empresa y modo, sin nombre ni ruta'
);
SELECT is((SELECT count(*)::integer FROM private.documento_legajo_para_descarga(
             current_setting('test.empleado')::bigint, current_setting('test.doc_pendiente')::bigint, false)),
  1, 'TK-72: RRHH puede pedir la vista previa de un PENDIENTE'
);
SELECT is((SELECT datos_nuevos->>'modo' FROM public.auditoria_eventos
             WHERE entidad = 'empleado_documentos' AND accion = 'SOLICITAR_ACCESO'
               AND entidad_id = current_setting('test.doc_pendiente')::bigint ORDER BY id DESC LIMIT 1),
  'VISTA_PREVIA', 'TK-72: la vista previa audita como VISTA_PREVIA'
);

-- Clasificar: RRHH pasa PENDIENTE -> NO_SENSIBLE y audita sin contenido.
SELECT is(private.clasificar_documento_legajo(current_setting('test.empleado')::bigint,
             current_setting('test.doc_pendiente')::bigint, false),
  true, 'TK-72: RRHH clasifica un PENDIENTE como NO_SENSIBLE'
);
SELECT is((SELECT clasificacion FROM public.empleado_documentos WHERE id = current_setting('test.doc_pendiente')::bigint),
  'NO_SENSIBLE', 'TK-72: la clasificacion queda guardada'
);
SELECT is((SELECT datos_anteriores FROM public.auditoria_eventos
             WHERE entidad = 'empleado_documentos' AND accion = 'CAMBIAR_CLASIFICACION'
               AND entidad_id = current_setting('test.doc_pendiente')::bigint ORDER BY id DESC LIMIT 1),
  (SELECT jsonb_build_object('empresa_id', id, 'clasificacion', 'PENDIENTE')
     FROM public.empresas WHERE nombre = 'TK-72 docs prueba'),
  'TK-72: audita la clasificacion anterior sin contenido'
);
SELECT is((SELECT datos_nuevos FROM public.auditoria_eventos
             WHERE entidad = 'empleado_documentos' AND accion = 'CAMBIAR_CLASIFICACION'
               AND entidad_id = current_setting('test.doc_pendiente')::bigint ORDER BY id DESC LIMIT 1),
  (SELECT jsonb_build_object('empresa_id', id, 'clasificacion', 'NO_SENSIBLE')
     FROM public.empresas WHERE nombre = 'TK-72 docs prueba'),
  'TK-72: audita la clasificacion nueva sin contenido'
);
SELECT is((SELECT count(*)::integer FROM public.auditoria_eventos
             WHERE entidad = 'empleado_documentos' AND accion = 'CAMBIAR_CLASIFICACION'
               AND entidad_id = current_setting('test.doc_pendiente')::bigint
               AND (datos_nuevos ? 'storage_path' OR datos_nuevos ? 'nombre_archivo'
                    OR datos_nuevos ? 'titulo' OR datos_anteriores ? 'storage_path')),
  0, 'TK-72: la auditoria de clasificacion no incluye nombre, ruta ni titulo'
);
-- Recambio redundante: autorizado pero sin cambio ni auditoria nueva.
SELECT is(private.clasificar_documento_legajo(current_setting('test.empleado')::bigint,
             current_setting('test.doc_pendiente')::bigint, false),
  true, 'TK-72: reclasificar igual es idempotente para RRHH'
);
SELECT is((SELECT count(*)::integer FROM public.auditoria_eventos
             WHERE entidad = 'empleado_documentos' AND accion = 'CAMBIAR_CLASIFICACION'
               AND entidad_id = current_setting('test.doc_pendiente')::bigint),
  1, 'TK-72: el recambio redundante no audita de nuevo'
);
SELECT is(private.clasificar_documento_legajo(current_setting('test.empleado')::bigint,
             current_setting('test.doc_pendiente')::bigint, true),
  true, 'TK-72: RRHH puede volver a marcarlo SENSIBLE'
);
SELECT is(private.clasificar_documento_legajo(current_setting('test.empleado_otro')::bigint,
             current_setting('test.doc_pendiente')::bigint, false),
  false, 'TK-72: no clasifica un documento de otro legajo'
);
SELECT is(private.clasificar_documento_legajo(current_setting('test.empleado')::bigint,
             current_setting('test.doc_pendiente')::bigint, NULL),
  false, 'TK-72: sensible NULL no clasifica'
);

-- Sin empresa activa o en otra empresa: denegado siempre.
SELECT set_config('app.empresa_id', current_setting('test.empresa_otra'), true);
SELECT is(private.clasificar_documento_legajo(current_setting('test.empleado')::bigint,
             current_setting('test.doc_sensible')::bigint, false),
  false, 'TK-72 · RN-AUT-04: RRHH de otra empresa no clasifica'
);
SELECT is(private.listar_documentos_legajo(current_setting('test.empleado')::bigint),
  NULL::jsonb, 'TK-72 · RN-AUT-04: RRHH de otra empresa no lista'
);
SELECT is((SELECT count(*)::integer FROM private.documento_legajo_para_descarga(
             current_setting('test.empleado')::bigint, current_setting('test.doc_sensible')::bigint)),
  0, 'TK-72 · RN-AUT-04: RRHH de otra empresa no descarga'
);
SELECT set_config('app.empresa_id', '', true);
SELECT is(private.listar_documentos_legajo(current_setting('test.empleado')::bigint),
  NULL::jsonb, 'TK-72: sin empresa activa no se lista nada'
);

-- ADMIN en la empresa tambien clasifica; la tabla sigue cerrada para rrhh_app.
SELECT set_config('app.empresa_id', current_setting('test.empresa'), true);
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000101', true);
SELECT is(private.clasificar_documento_legajo(current_setting('test.empleado')::bigint,
             current_setting('test.doc_sensible')::bigint, false),
  true, 'TK-72: ADMIN clasifica un SENSIBLE como NO_SENSIBLE'
);
SELECT is(has_table_privilege('rrhh_app', 'public.empleado_documentos', 'SELECT'),
  false, 'TK-72: rrhh_app no accede directo a empleado_documentos'
);
SELECT * FROM finish();
ROLLBACK;
