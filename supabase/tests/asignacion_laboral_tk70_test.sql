BEGIN;
SELECT plan(21);

-- TK-70: empresas, empleado y actores.
INSERT INTO public.empresas (nombre) VALUES ('TK70 laboral');
SELECT set_config('test.empresa_tk70', (SELECT id::text FROM public.empresas WHERE nombre = 'TK70 laboral'), true);
INSERT INTO public.empresas (nombre) VALUES ('TK70 otra empresa');
SELECT set_config('test.empresa_ajena_tk70', (SELECT id::text FROM public.empresas WHERE nombre = 'TK70 otra empresa'), true);

INSERT INTO public.empleados (empresa_id, dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT current_setting('test.empresa_tk70')::bigint, '99169001', 'Activo', 'Laboral TK70', '2026-01-01', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.empresa_tk70')::bigint LIMIT 1;
SELECT set_config('test.emp_tk70', (SELECT id::text FROM public.empleados WHERE dni = '99169001'), true);
INSERT INTO public.empleados (empresa_id, dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT current_setting('test.empresa_ajena_tk70')::bigint, '99169002', 'Ajena', 'Laboral TK70', '2026-01-01', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.empresa_ajena_tk70')::bigint LIMIT 1;
SELECT set_config('test.emp_ajena_tk70', (SELECT id::text FROM public.empleados WHERE dni = '99169002'), true);

-- TK-39: los actores sembrados actúan en la empresa de la prueba.
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT current_setting('test.empresa_tk70')::bigint, u.id, p.id, true, 'ACTIVA'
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
  AND empresa_id <> current_setting('test.empresa_tk70')::bigint;

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT set_config('app.empresa_id', current_setting('test.empresa_tk70'), true);

-- TK-70 · RN-LAB-04 (UC-83): RRHH crea el establecimiento; el código no se duplica en la empresa.
SELECT is((SELECT error FROM private.guardar_establecimiento('PLANTA1', 'Planta principal', 'Buenos Aires')),
  NULL, 'TK-70 · RN-LAB-04: RRHH guarda el establecimiento de su empresa');
SELECT set_config('test.est_tk70', (SELECT id::text FROM public.establecimientos
  WHERE codigo = 'PLANTA1' AND empresa_id = current_setting('test.empresa_tk70')::bigint), true);
SELECT is((SELECT error FROM private.guardar_establecimiento('PLANTA1', 'Otra planta', NULL)),
  'LAB-CODIGO-DUPLICADO', 'TK-70 · RN-LAB-04: el mismo código no se carga dos veces en la empresa');
SELECT is((SELECT error FROM private.guardar_establecimiento('PLANTA2', '   ', NULL)),
  'LAB-NOMBRE-REQUERIDO', 'TK-70 · RN-LAB-04: el nombre del establecimiento es obligatorio');

-- TK-70 · RN-AUT-03: sin personal:escribir no se crea un establecimiento.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is((SELECT error FROM private.guardar_establecimiento('PLANTA3', 'Planta tres', NULL)),
  'AUT-SIN-PERMISO', 'TK-70 · RN-AUT-03: un empleado sin personal:escribir no crea establecimientos');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);

-- TK-70 · RN-LAB-01 (UC-82): RRHH asigna régimen, convenio, establecimiento y fuente.
SELECT is(private.guardar_asignacion_laboral(current_setting('test.emp_tk70')::bigint,
    current_setting('test.est_tk70')::bigint, 'Relación de dependencia', 'CCT 130/75',
    'Contrato validado por el estudio', 'Estudio contable', '2026-01-01'::date, 'Alta inicial'),
  NULL, 'TK-70 · RN-LAB-01: RRHH asigna el régimen laboral con fuente');

-- TK-70 · RN-LAB-03: el detalle del legajo muestra el régimen vigente, sin bloquear a quien no lo tiene.
SELECT is((SELECT regimen_laboral FROM private.consultar_legajo(current_setting('test.emp_tk70')::bigint)),
  'Relación de dependencia · CCT 130/75 · Planta principal',
  'TK-70 · RN-LAB-01: el legajo muestra su régimen laboral vigente');

-- TK-70 · RN-LAB-02: una vigencia que empieza el mismo día que la abierta se rechaza por solapada.
SELECT is(private.guardar_asignacion_laboral(current_setting('test.emp_tk70')::bigint,
    current_setting('test.est_tk70')::bigint, 'Otro régimen', NULL, 'Fuente', NULL,
    '2026-01-01'::date, NULL),
  'EMP-VIGENCIA-SOLAPADA', 'TK-70 · RN-LAB-02: el inicio igual al de la asignación abierta se rechaza');

-- TK-70 · RN-LAB-02: cambiar el convenio cierra la anterior el día previo y la historia queda consultable.
SELECT is(private.guardar_asignacion_laboral(current_setting('test.emp_tk70')::bigint,
    current_setting('test.est_tk70')::bigint, 'Relación de dependencia', 'CCT 130/75 nuevo',
    'Acuerdo homologado validado por el estudio', 'Estudio contable', '2026-07-01'::date, 'Cambio de convenio'),
  NULL, 'TK-70 · RN-LAB-02: el cambio de convenio abre una nueva asignación');
SELECT is((SELECT vigente_hasta::text FROM public.empleado_asignacion_laboral
    WHERE empleado_id = current_setting('test.emp_tk70')::bigint AND vigente_desde = '2026-01-01'::date),
  '2026-06-30', 'TK-70 · RN-LAB-02: la asignación anterior cierra el día previo al cambio');
SELECT results_eq(
  $$ SELECT count(*)::text FROM private.historia_asignaciones_legajo(current_setting('test.emp_tk70')::bigint, true) h WHERE h.tipo = 'LABORAL' $$,
  $$ VALUES ('2') $$,
  'TK-70 · UC-13: la historia del legajo conserva ambas asignaciones laborales');

-- TK-70 · RN-LAB-01: régimen y fuente obligatorios; antes del ingreso no rige ninguna.
SELECT is(private.guardar_asignacion_laboral(current_setting('test.emp_tk70')::bigint,
    NULL, '   ', NULL, 'Fuente', NULL, '2026-08-01'::date, NULL),
  'LAB-REGIMEN-REQUERIDO', 'TK-70 · RN-LAB-01: el régimen laboral es obligatorio');
SELECT is(private.guardar_asignacion_laboral(current_setting('test.emp_tk70')::bigint,
    NULL, 'Relación de dependencia', NULL, '  ', NULL, '2026-08-01'::date, NULL),
  'LAB-FUENTE-REQUERIDA', 'TK-70 · RN-LAB-01: la fuente de la asignación es obligatoria');
SELECT is(private.guardar_asignacion_laboral(current_setting('test.emp_tk70')::bigint,
    NULL, 'Relación de dependencia', NULL, 'Fuente', NULL, '2025-12-01'::date, NULL),
  'EMP-VIGENCIA-SOLAPADA', 'TK-70 · RN-LAB-02: una asignación anterior al ingreso se rechaza');

-- TK-70 · RN-LAB-04: un establecimiento de otra empresa no se asigna; el de la empresa propia, inactivo, tampoco.
INSERT INTO public.establecimientos (empresa_id, codigo, nombre)
VALUES (current_setting('test.empresa_ajena_tk70')::bigint, 'AJENA1', 'Planta ajena');
SELECT set_config('test.est_ajeno_tk70', (SELECT id::text FROM public.establecimientos
  WHERE codigo = 'AJENA1' AND empresa_id = current_setting('test.empresa_ajena_tk70')::bigint), true);
SELECT is(private.guardar_asignacion_laboral(current_setting('test.emp_tk70')::bigint,
    current_setting('test.est_ajeno_tk70')::bigint, 'Relación de dependencia', NULL, 'Fuente', NULL,
    '2026-08-01'::date, NULL),
  'LAB-ESTABLECIMIENTO-NO-DISPONIBLE', 'TK-70 · RN-LAB-04: un establecimiento de otra empresa no se asigna');

-- TK-70 · RN-LAB-04 (UC-83): no se desactiva un establecimiento con asignación vigente.
SELECT is(private.desactivar_establecimiento(current_setting('test.est_tk70')::bigint),
  'LAB-ESTABLECIMIENTO-CON-ASIGNACIONES', 'TK-70 · RN-LAB-04: con asignación vigente el establecimiento no se desactiva');
SELECT is(private.desactivar_establecimiento(999999999::bigint),
  'LAB-NO-ENCONTRADO', 'TK-70 · RN-LAB-04: desactivar un establecimiento inexistente lo informa');

-- TK-70 · RN-AUT-03/RN-LAB-04: el jefe sin personal:escribir y el legajo de otra empresa quedan fuera.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT is(private.guardar_asignacion_laboral(current_setting('test.emp_tk70')::bigint,
    NULL, 'Relación de dependencia', NULL, 'Fuente', NULL, '2026-08-01'::date, NULL),
  'AUT-SIN-PERMISO', 'TK-70 · RN-AUT-03: el jefe de unidad sin personal:escribir no asigna el régimen');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.guardar_asignacion_laboral(current_setting('test.emp_ajena_tk70')::bigint,
    NULL, 'Relación de dependencia', NULL, 'Fuente', NULL, '2026-08-01'::date, NULL),
  'EMP-NO-ENCONTRADO', 'TK-70 · RN-LAB-04: un legajo de otra empresa no recibe la asignación');

-- TK-70 · RN-LAB-04 (UC-83): el listado trae el establecimiento de la empresa; uno sin asignaciones sí se desactiva.
SELECT results_eq(
  $$ SELECT count(*)::text FROM jsonb_array_elements(private.listar_establecimientos()) e WHERE e->>'codigo' = 'PLANTA1' $$,
  $$ VALUES ('1') $$,
  'TK-70 · RN-LAB-04: el listado incluye el establecimiento de la empresa activa');
SELECT is((SELECT error FROM private.guardar_establecimiento('PLANTA9', 'Planta temporaria', NULL)),
  NULL, 'TK-70 · RN-LAB-04: se crea un establecimiento temporario');
SELECT set_config('test.est_libre_tk70', (SELECT id::text FROM public.establecimientos
  WHERE codigo = 'PLANTA9' AND empresa_id = current_setting('test.empresa_tk70')::bigint), true);
SELECT is(private.desactivar_establecimiento(current_setting('test.est_libre_tk70')::bigint),
  NULL, 'TK-70 · RN-LAB-04: sin asignaciones vigentes el establecimiento se desactiva');

SELECT * FROM finish();
ROLLBACK;
