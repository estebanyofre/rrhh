BEGIN;
SELECT plan(28);

-- TK-73: empresa, unidad, empleado y actores.
INSERT INTO public.empresas (nombre) VALUES ('TK73 licencias');
SELECT set_config('test.empresa_tk73', (SELECT id::text FROM public.empresas WHERE nombre = 'TK73 licencias'), true);

INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre, activa)
VALUES (current_setting('test.empresa_tk73')::bigint, 'ADM73', 'Administración TK73', true);
SELECT set_config('test.unidad_tk73', (SELECT id::text FROM public.unidades_negocio
  WHERE empresa_id = current_setting('test.empresa_tk73')::bigint AND codigo = 'ADM73'), true);

INSERT INTO public.empleados (empresa_id, usuario_id, dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT current_setting('test.empresa_tk73')::bigint, '00000000-0000-4000-8000-000000000105'::uuid,
  '99170001', 'Propia', 'Empleado TK73', '2026-01-01', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.empresa_tk73')::bigint LIMIT 1;
SELECT set_config('test.emp_tk73', (SELECT id::text FROM public.empleados WHERE dni = '99170001'), true);
INSERT INTO public.empleados (empresa_id, dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT current_setting('test.empresa_tk73')::bigint, '99170002', 'Otro', 'Empleado TK73', '2026-01-01', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.empresa_tk73')::bigint LIMIT 1;
SELECT set_config('test.emp2_tk73', (SELECT id::text FROM public.empleados WHERE dni = '99170002'), true);

INSERT INTO public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
VALUES (current_setting('test.emp_tk73')::bigint, current_setting('test.unidad_tk73')::bigint, '2026-01-01'),
  (current_setting('test.emp2_tk73')::bigint, current_setting('test.unidad_tk73')::bigint, '2026-01-01');

-- TK-39: los actores sembrados actúan en la empresa de la prueba.
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT current_setting('test.empresa_tk73')::bigint, u.id, p.id, true, 'ACTIVA'
FROM public.usuarios u
JOIN public.perfiles p ON p.codigo = CASE u.id
  WHEN '00000000-0000-4000-8000-000000000102' THEN 'RRHH'
  WHEN '00000000-0000-4000-8000-000000000104' THEN 'JEFE_UNIDAD'
  ELSE 'EMPLEADO' END
WHERE u.id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000104',
               '00000000-0000-4000-8000-000000000105')
ON CONFLICT (empresa_id, usuario_id) DO UPDATE
  SET perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'ACTIVA';
DELETE FROM public.empresa_usuarios
WHERE usuario_id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000104',
                     '00000000-0000-4000-8000-000000000105')
  AND empresa_id <> current_setting('test.empresa_tk73')::bigint;
INSERT INTO public.usuario_unidad_negocio (empresa_id, usuario_id, unidad_negocio_id)
VALUES (current_setting('test.empresa_tk73')::bigint, '00000000-0000-4000-8000-000000000104'::uuid,
  current_setting('test.unidad_tk73')::bigint)
ON CONFLICT DO NOTHING;

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT set_config('app.empresa_id', current_setting('test.empresa_tk73'), true);

-- TK-73 · RN-LIC-01 (UC-85): sin licencias:administrar no se guarda un tipo.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is((SELECT error FROM private.guardar_tipo_licencia('MATRIMONIO_TK73', 'Matrimonio TK73', 'CORRIDOS', 10::smallint, true, false, 'ESPECIAL')),
  'AUT-SIN-PERMISO', 'TK-73 · UC-85: un empleado sin licencias:administrar no guarda tipos');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);

-- TK-73 · RN-LIC-01 (UC-85): RRHH guarda los tipos de la empresa.
SELECT is((SELECT error FROM private.guardar_tipo_licencia('MATRIMONIO_TK73', 'Matrimonio TK73', 'CORRIDOS', 10::smallint, true, false, 'ESPECIAL')),
  NULL, 'TK-73 · UC-85: RRHH guarda un tipo de licencia');
SELECT set_config('test.tipo_mat_tk73', (SELECT id::text FROM public.tipos_licencia
  WHERE codigo = 'MATRIMONIO_TK73' AND empresa_id = current_setting('test.empresa_tk73')::bigint), true);
SELECT is((SELECT error FROM private.guardar_tipo_licencia('ENFERMEDAD_TK73', 'Enfermedad TK73', 'CORRIDOS', NULL, true, true, 'ENFERMEDAD_INCULPABLE')),
  NULL, 'TK-73 · UC-85: RRHH guarda el tipo enfermedad con certificado exigido');
SELECT set_config('test.tipo_enf_tk73', (SELECT id::text FROM public.tipos_licencia
  WHERE codigo = 'ENFERMEDAD_TK73' AND empresa_id = current_setting('test.empresa_tk73')::bigint), true);
SELECT results_eq(
  $$ SELECT count(*)::text FROM jsonb_array_elements(private.listar_tipos_licencia()) t WHERE t->>'codigo' = 'ENFERMEDAD_TK73' $$,
  $$ VALUES ('1') $$,
  'TK-73 · UC-85: el listado incluye el tipo guardado en la empresa activa');

-- TK-73 · RN-LIC-02 (UC-86): el empleado solo pide para sí.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(private.solicitar_licencia(current_setting('test.emp2_tk73')::bigint,
    current_setting('test.tipo_mat_tk73')::bigint, '2027-03-02'::date, '2027-03-04'::date, NULL, false, 'PROPIA'),
  'AUT-FUERA-DE-ALCANCE', 'TK-73 · UC-86: un empleado no pide licencias para otro legajo');
SELECT is(private.solicitar_licencia(current_setting('test.emp_tk73')::bigint,
    current_setting('test.tipo_mat_tk73')::bigint, '2027-03-02'::date, '2027-03-04'::date, 'Texto propio', false, 'PROPIA'),
  NULL, 'TK-73 · UC-86: el empleado pide su propia licencia');
SELECT set_config('test.lic_mat_tk73', (SELECT id::text FROM public.solicitudes_licencia
  WHERE empleado_id = current_setting('test.emp_tk73')::bigint AND tipo_licencia_id = current_setting('test.tipo_mat_tk73')::bigint), true);

-- TK-73 · RN-LIC-02: el solapamiento con una licencia viva bloquea.
SELECT is(private.solicitar_licencia(current_setting('test.emp_tk73')::bigint,
    current_setting('test.tipo_mat_tk73')::bigint, '2027-03-04'::date, '2027-03-06'::date, NULL, false, 'PROPIA'),
  'LIC-SOLAPADA', 'TK-73 · RN-LIC-02: una fecha solapada con la licencia viva se rechaza');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);

-- TK-73 · RN-LIC-02 (UC-86): RRHH carga una enfermedad sin certificado y otra con él.
SELECT is(private.solicitar_licencia(current_setting('test.emp_tk73')::bigint,
    current_setting('test.tipo_enf_tk73')::bigint, '2027-05-04'::date, '2027-05-06'::date, 'Reposo', false, 'AUTORIZADA'),
  NULL, 'TK-73 · UC-86: RRHH carga una enfermedad autorizada sin certificado');
SELECT set_config('test.lic_enf1_tk73', (SELECT id::text FROM public.solicitudes_licencia
  WHERE empleado_id = current_setting('test.emp_tk73')::bigint AND certificado_presentado = false
    AND tipo_licencia_id = current_setting('test.tipo_enf_tk73')::bigint), true);
SELECT is(private.solicitar_licencia(current_setting('test.emp_tk73')::bigint,
    current_setting('test.tipo_enf_tk73')::bigint, '2027-06-01'::date, '2027-06-03'::date, NULL, true, 'AUTORIZADA'),
  NULL, 'TK-73 · UC-86: RRHH carga una enfermedad autorizada con certificado');
SELECT set_config('test.lic_enf2_tk73', (SELECT id::text FROM public.solicitudes_licencia
  WHERE empleado_id = current_setting('test.emp_tk73')::bigint AND certificado_presentado = true
    AND tipo_licencia_id = current_setting('test.tipo_enf_tk73')::bigint), true);

-- TK-73 · RN-LIC-03 (UC-87): sin constancia, la enfermedad no se aprueba; el jefe tampoco la resuelve.
SELECT is(private.aprobar_licencia(current_setting('test.lic_enf1_tk73')::bigint),
  'LIC-CERTIFICADO-REQUERIDO', 'TK-73 · RN-LIC-03: sin certificado presentado la enfermedad no se aprueba');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT is(private.aprobar_licencia(current_setting('test.lic_enf2_tk73')::bigint),
  'LIC-CERTIFICADO-REQUIERE-RRHH', 'TK-73 · RN-LIC-03/04: el jefe no resuelve licencias con certificado');
SELECT is(private.aprobar_licencia(current_setting('test.lic_mat_tk73')::bigint),
  NULL, 'TK-73 · UC-87: el jefe de la unidad aprueba una licencia sin certificado');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.aprobar_licencia(current_setting('test.lic_enf2_tk73')::bigint),
  NULL, 'TK-73 · UC-87: RRHH aprueba la enfermedad con certificado presentado');

-- TK-73 · RN-LIC-03: rechazar exige motivo; con motivo queda rechazada.
SELECT is(private.rechazar_licencia(current_setting('test.lic_enf1_tk73')::bigint, '  '),
  'LIC-MOTIVO-REQUERIDO', 'TK-73 · UC-87: el rechazo exige motivo');
SELECT is(private.rechazar_licencia(current_setting('test.lic_enf1_tk73')::bigint, 'Falta el certificado'),
  NULL, 'TK-73 · UC-87: RRHH rechaza con motivo registrado');

-- TK-73 · RN-LIC-04: el jefe ve datos operativos (sin motivo); RRHH sí lo ve.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT is((SELECT (e->>'motivo') IS NULL FROM jsonb_array_elements(private.licencias_en_revision('historial')) e
    WHERE (e->>'id') = current_setting('test.lic_enf1_tk73')),
  true, 'TK-73 · RN-LIC-04: el jefe no ve el motivo de la licencia');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is((SELECT e->>'motivo' FROM jsonb_array_elements(private.licencias_en_revision('historial')) e
    WHERE (e->>'id') = current_setting('test.lic_enf1_tk73')),
  'Reposo', 'TK-73 · RN-LIC-04: RRHH sí ve el motivo cargado');

-- TK-73 · RN-LIC-06 (UC-88): la novedad lista la aprobada que comienza en el período, sin faltas.
SELECT results_eq(
  $$ SELECT count(*)::text FROM jsonb_array_elements(private.novedades_inicio_licencias('2027-06-01'::date, '2027-06-30'::date)) n
     WHERE n->>'tipoNombre' = 'Enfermedad TK73' $$,
  $$ VALUES ('1') $$,
  'TK-73 · UC-88: la novedad de inicio lista la enfermedad aprobada de junio de 2027');
SELECT is((SELECT count(*)::text FROM public.faltas f WHERE f.empleado_id = current_setting('test.emp_tk73')::bigint),
  '0', 'TK-73 · RN-LIC-06: la licencia aprobada no genera ninguna falta');

-- TK-73 · RN-LIC-05 (UC-89): cancelar la propia aprobada ya iniciada no se puede; la futura sí.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(private.cancelar_licencia(current_setting('test.lic_mat_tk73')::bigint, NULL),
  NULL, 'TK-73 · UC-89: el empleado cancela su licencia aprobada que todavía no comenzó');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.solicitar_licencia(current_setting('test.emp_tk73')::bigint,
    current_setting('test.tipo_mat_tk73')::bigint, '2020-01-06'::date, '2020-01-08'::date, NULL, false, 'AUTORIZADA'),
  NULL, 'TK-73 · UC-86: RRHH carga una licencia pasada para probar la cancelación');
SELECT set_config('test.lic_pasada_tk73', (SELECT id::text FROM public.solicitudes_licencia
  WHERE empleado_id = current_setting('test.emp_tk73')::bigint AND fecha_desde = '2020-01-06'::date), true);
SELECT is(private.aprobar_licencia(current_setting('test.lic_pasada_tk73')::bigint),
  NULL, 'TK-73 · UC-87: RRHH aprueba la licencia pasada cargada');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(private.cancelar_licencia(current_setting('test.lic_pasada_tk73')::bigint, NULL),
  'LIC-TRANSICION-INVALIDA', 'TK-73 · UC-89: una licencia aprobada ya iniciada no se cancela');

-- TK-73 · RN-LIC-01: desactivar un tipo con solicitudes vivas se bloquea; sin vivas, se desactiva y deja de estar disponible.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.desactivar_tipo_licencia(current_setting('test.tipo_enf_tk73')::bigint),
  'LIC-TIPO-CON-SOLICITUDES', 'TK-73 · UC-85: un tipo con solicitudes vivas no se desactiva');
SELECT is((SELECT error FROM private.guardar_tipo_licencia('EXTRA_TK73', 'Extra TK73', 'CORRIDOS', 1::smallint, true, false, 'OTRA')),
  NULL, 'TK-73 · UC-85: se guarda un tipo temporario');
SELECT set_config('test.tipo_extra_tk73', (SELECT id::text FROM public.tipos_licencia
  WHERE codigo = 'EXTRA_TK73' AND empresa_id = current_setting('test.empresa_tk73')::bigint), true);
SELECT is(private.desactivar_tipo_licencia(current_setting('test.tipo_extra_tk73')::bigint),
  NULL, 'TK-73 · UC-85: sin solicitudes vivas el tipo se desactiva');
SELECT is(private.solicitar_licencia(current_setting('test.emp_tk73')::bigint,
    current_setting('test.tipo_extra_tk73')::bigint, '2027-01-04'::date, '2027-01-04'::date, NULL, false, 'AUTORIZADA'),
  'LIC-TIPO-NO-DISPONIBLE', 'TK-73 · RN-LIC-02: un tipo inactivo no se puede solicitar');

-- TK-73 · RN-LIC-01: la semilla LCT existe para la empresa de demostración ya migrada.
SELECT set_config('app.empresa_id', (SELECT id::text FROM public.empresas WHERE nombre = 'RRHH Demo S.A.'), true);
SELECT is((SELECT count(*)::text FROM public.tipos_licencia t
    JOIN public.empresas e ON e.id = t.empresa_id WHERE e.nombre = 'RRHH Demo S.A.'),
  '8', 'TK-73 · RN-LIC-01: la migración sembró los 8 tipos LCT en las empresas existentes');

SELECT * FROM finish();
ROLLBACK;
