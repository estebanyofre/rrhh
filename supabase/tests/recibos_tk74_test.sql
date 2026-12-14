BEGIN;
SELECT plan(20);

-- TK-74: empresa con CUIT, unidad, período pagado y actores.
INSERT INTO public.empresas (nombre, razon_social, cuit) VALUES ('TK74 recibos', 'Empresa TK74 S.A.', '30712345678');
SELECT set_config('test.empresa_tk74', (SELECT id::text FROM public.empresas WHERE nombre = 'TK74 recibos'), true);
INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre, activa)
VALUES (current_setting('test.empresa_tk74')::bigint, 'ADM74', 'Administración TK74', true);
SELECT set_config('test.unidad_tk74', (SELECT id::text FROM public.unidades_negocio
  WHERE empresa_id = current_setting('test.empresa_tk74')::bigint AND codigo = 'ADM74'), true);
SELECT set_config('test.forma_tk74',
  (SELECT id::text FROM public.formas_pago WHERE empresa_id = current_setting('test.empresa_tk74')::bigint ORDER BY id LIMIT 1), true);

INSERT INTO public.empleados (empresa_id, usuario_id, dni, cuit_cuil, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT current_setting('test.empresa_tk74')::bigint, '00000000-0000-4000-8000-000000000105'::uuid,
  '99174001', '27123456789', 'Propia', 'Trabajadora TK74', '2024-02-01', current_setting('test.forma_tk74')::bigint;
SELECT set_config('test.emp_tk74', (SELECT id::text FROM public.empleados WHERE dni = '99174001'), true);
INSERT INTO public.empleados (empresa_id, dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT current_setting('test.empresa_tk74')::bigint, '99174002', 'Sin', 'CUIT TK74', '2024-02-01',
  current_setting('test.forma_tk74')::bigint;
SELECT set_config('test.emp2_tk74', (SELECT id::text FROM public.empleados WHERE dni = '99174002'), true);
INSERT INTO public.empleados (empresa_id, usuario_id, dni, cuit_cuil, nombres, apellido, fecha_ingreso, fecha_egreso, forma_pago_default_id)
SELECT current_setting('test.empresa_tk74')::bigint, '00000000-0000-4000-8000-000000000106'::uuid,
  '99174003', '20987654321', 'Ex', 'Empleada TK74', '2023-01-01', '2025-12-31',
  current_setting('test.forma_tk74')::bigint;
SELECT set_config('test.emp3_tk74', (SELECT id::text FROM public.empleados WHERE dni = '99174003'), true);

INSERT INTO public.periodos_liquidacion (empresa_id, anio, mes, fecha_desde, fecha_hasta)
VALUES (current_setting('test.empresa_tk74')::bigint, 2026, 3, '2026-03-01', '2026-03-31')
RETURNING id;
SELECT set_config('test.periodo_tk74', (SELECT id::text FROM public.periodos_liquidacion
  WHERE empresa_id = current_setting('test.empresa_tk74')::bigint AND anio = 2026 AND mes = 3), true);
INSERT INTO public.planillas (periodo_id, estado)
VALUES (current_setting('test.periodo_tk74')::bigint, 'BORRADOR');
SELECT set_config('test.planilla_tk74', (SELECT id::text FROM public.planillas
  WHERE periodo_id = current_setting('test.periodo_tk74')::bigint), true);
INSERT INTO public.periodos_liquidacion (empresa_id, anio, mes, fecha_desde, fecha_hasta)
VALUES (current_setting('test.empresa_tk74')::bigint, 2026, 4, '2026-04-01', '2026-04-30');
INSERT INTO public.planillas (periodo_id, estado)
SELECT id, 'BORRADOR' FROM public.periodos_liquidacion
WHERE empresa_id = current_setting('test.empresa_tk74')::bigint AND anio = 2026 AND mes = 4;
SELECT set_config('test.planilla_borrador_tk74', (SELECT p.id::text FROM public.planillas p
  JOIN public.periodos_liquidacion pe ON pe.id = p.periodo_id
  WHERE pe.empresa_id = current_setting('test.empresa_tk74')::bigint AND pe.mes = 4), true);

INSERT INTO public.lineas_planilla (
  planilla_id, empleado_id, legajo, nombre_completo, cuit_cuil, unidad_negocio_id, unidad_negocio_nombre,
  categoria_nombre, forma_pago_id, porcentaje_rd, porcentaje_mt, dias_periodo, dias_con_actividad, estado,
  remuneracion_bruta, neto_pagar)
VALUES
  (current_setting('test.planilla_tk74')::bigint, current_setting('test.emp_tk74')::bigint, 'A001',
   'Trabajadora TK74, Propia', '27123456789', current_setting('test.unidad_tk74')::bigint, 'Administración TK74',
   'Administrativo', current_setting('test.forma_tk74')::bigint, 100, 0, 31, 31, 'BLOQUEADA', 1000000, 850000),
  (current_setting('test.planilla_tk74')::bigint, current_setting('test.emp2_tk74')::bigint, 'A002',
   'CUIT TK74, Sin', NULL, current_setting('test.unidad_tk74')::bigint, 'Administración TK74',
   'Administrativo', current_setting('test.forma_tk74')::bigint, 100, 0, 31, 31, 'BLOQUEADA', 900000, 700000),
  (current_setting('test.planilla_tk74')::bigint, current_setting('test.emp3_tk74')::bigint, 'A003',
   'Empleada TK74, Ex', '20987654321', current_setting('test.unidad_tk74')::bigint, 'Administración TK74',
   'Administrativo', current_setting('test.forma_tk74')::bigint, 100, 0, 31, 31, 'BLOQUEADA', 800000, 600000),
  (current_setting('test.planilla_borrador_tk74')::bigint, current_setting('test.emp_tk74')::bigint, 'A001',
   'Trabajadora TK74, Propia', '27123456789', current_setting('test.unidad_tk74')::bigint, 'Administración TK74',
   'Administrativo', current_setting('test.forma_tk74')::bigint, 100, 0, 31, 31, 'BLOQUEADA', 1000000, 850000);
SELECT set_config('test.linea_tk74', (SELECT id::text FROM public.lineas_planilla
  WHERE planilla_id = current_setting('test.planilla_tk74')::bigint AND empleado_id = current_setting('test.emp_tk74')::bigint), true);
SELECT set_config('test.linea2_tk74', (SELECT id::text FROM public.lineas_planilla
  WHERE planilla_id = current_setting('test.planilla_tk74')::bigint AND empleado_id = current_setting('test.emp2_tk74')::bigint), true);
SELECT set_config('test.linea3_tk74', (SELECT id::text FROM public.lineas_planilla
  WHERE planilla_id = current_setting('test.planilla_tk74')::bigint AND empleado_id = current_setting('test.emp3_tk74')::bigint), true);
SELECT set_config('test.linea_borrador_tk74', (SELECT id::text FROM public.lineas_planilla
  WHERE planilla_id = current_setting('test.planilla_borrador_tk74')::bigint), true);

-- La fixture pasa la planilla a PAGADA por la vía que usa el cierre cuando
-- ya nomás están las líneas (el trigger de protección no admite insertarlas después).
ALTER TABLE public.planillas DISABLE TRIGGER proteger_planilla_pagada;
UPDATE public.planillas SET estado = 'PAGADA', pagada_en = '2026-04-05'::date
WHERE id = current_setting('test.planilla_tk74')::bigint;
ALTER TABLE public.planillas ENABLE TRIGGER proteger_planilla_pagada;

-- TK-39: actores (el exempleado queda con la membresía inactiva).
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT current_setting('test.empresa_tk74')::bigint, u.id, p.id, true, 'ACTIVA'
FROM public.usuarios u
JOIN public.perfiles p ON p.codigo = CASE u.id
  WHEN '00000000-0000-4000-8000-000000000102' THEN 'RRHH'
  ELSE 'EMPLEADO' END
WHERE u.id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000105',
               '00000000-0000-4000-8000-000000000106')
ON CONFLICT (empresa_id, usuario_id) DO UPDATE
  SET perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'ACTIVA';
UPDATE public.empresa_usuarios SET activo = false
WHERE empresa_id = current_setting('test.empresa_tk74')::bigint
  AND usuario_id = '00000000-0000-4000-8000-000000000106'::uuid;
DELETE FROM public.empresa_usuarios
WHERE usuario_id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000105',
                     '00000000-0000-4000-8000-000000000106')
  AND empresa_id <> current_setting('test.empresa_tk74')::bigint;

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT set_config('app.empresa_id', current_setting('test.empresa_tk74'), true);

-- TK-74 · UC-90/RN-REC-02: sin permisos no se emite, ni de planillas no pagadas.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is((SELECT error FROM private.emitir_recibo(current_setting('test.linea_tk74')::bigint)),
  'AUT-SIN-PERMISO', 'TK-74 · UC-90: un empleado sin recibos:emitir no emite recibos');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is((SELECT error FROM private.emitir_recibo(current_setting('test.linea_borrador_tk74')::bigint)),
  'REC-LINEA-NO-PAGADA', 'TK-74 · RN-REC-02: una línea de planilla no pagada no se emite');

-- TK-74 · RN-REC-01: sin CUIT del trabajador no hay contenido completo.
SELECT is((SELECT error FROM private.emitir_recibo(current_setting('test.linea2_tk74')::bigint)),
  'REC-CONTENIDO-INCOMPLETO', 'TK-74 · RN-REC-01: sin CUIT del trabajador la emisión se rechaza');

-- TK-74 · RN-REC-02 (UC-90): emisión versionada e idempotente.
SELECT is((SELECT error FROM private.emitir_recibo(current_setting('test.linea_tk74')::bigint)),
  NULL, 'TK-74 · UC-90: RRHH emite el recibo de la línea pagada');
SELECT set_config('test.recibo_tk74', (SELECT id::text FROM public.recibos_emitidos
  WHERE linea_planilla_id = current_setting('test.linea_tk74')::bigint), true);
SELECT is((SELECT version FROM public.recibos_emitidos WHERE id = current_setting('test.recibo_tk74')::bigint),
  1, 'TK-74 · RN-REC-02: la primera emisión es la versión 1');
SELECT is((SELECT length(huella) FROM public.recibos_emitidos WHERE id = current_setting('test.recibo_tk74')::bigint),
  64, 'TK-74 · RN-REC-02: la huella es un SHA-256 completo');
SELECT is((SELECT repetida FROM private.emitir_recibo(current_setting('test.linea_tk74')::bigint)),
  true, 'TK-74 · RN-REC-02: reemitir sin cambios devuelve la misma versión');
SELECT is((SELECT count(*)::text FROM public.recibos_emitidos
    WHERE linea_planilla_id = current_setting('test.linea_tk74')::bigint),
  '1', 'TK-74 · RN-REC-02: la reemisión idempotente no crea otra versión');
UPDATE public.empresas SET razon_social = 'Empresa TK74 Renombrada S.A.'
WHERE id = current_setting('test.empresa_tk74')::bigint;
SELECT is((SELECT version FROM private.emitir_recibo(current_setting('test.linea_tk74')::bigint)),
  2, 'TK-74 · RN-REC-02: si el contenido cambió, la reemisión crea la versión 2');
SELECT is((SELECT contenido->>'empleador' FROM public.recibos_emitidos
    WHERE linea_planilla_id = current_setting('test.linea_tk74')::bigint AND version = 1),
  'Empresa TK74 S.A.', 'TK-74 · RN-REC-02: la versión 1 conserva el snapshot original');
SELECT is((SELECT neto_pagar::text FROM public.lineas_planilla WHERE id = current_setting('test.linea_tk74')::bigint),
  '850000.00', 'TK-74 · RN-REC-02: la planilla pagada no se modificó al emitir');

-- TK-74 · RN-REC-03 (UC-91): entrega manual idempotente por medio.
SELECT is(private.registrar_entrega_manual(current_setting('test.recibo_tk74')::bigint, 'WEB', 'SIN_FIRMA', NULL),
  'REC-MEDIO-INVALIDO', 'TK-74 · UC-91: el medio manual no acepta WEB');
SELECT is(private.registrar_entrega_manual(current_setting('test.recibo_tk74')::bigint, 'PAPEL', 'ESCRITA', NULL),
  NULL, 'TK-74 · UC-91: RRHH registra la entrega en papel firmada');
SELECT is(private.registrar_entrega_manual(current_setting('test.recibo_tk74')::bigint, 'PAPEL', 'ESCRITA', NULL),
  NULL, 'TK-74 · RN-REC-03: el reintento de la entrega es idempotente');
SELECT is((SELECT count(*)::text FROM public.recibos_entregas
    WHERE recibo_id = current_setting('test.recibo_tk74')::bigint AND medio = 'PAPEL'),
  '1', 'TK-74 · RN-REC-03: la entrega en papel no se duplicó');

-- TK-74 · RN-REC-03/04 (UC-38/91): descarga propia registra la entrega web; la línea ajena no.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(private.registrar_entrega_web(current_setting('test.linea_tk74')::bigint),
  true, 'TK-74 · UC-91: la descarga propia registra la entrega web');
SELECT is(private.registrar_entrega_web(current_setting('test.linea_tk74')::bigint),
  true, 'TK-74 · RN-REC-03: la segunda descarga no duplica la evidencia');
SELECT is((SELECT count(*)::text FROM public.recibos_entregas en
    JOIN public.recibos_emitidos r ON r.id = en.recibo_id
    WHERE r.linea_planilla_id = current_setting('test.linea_tk74')::bigint AND en.medio = 'WEB'),
  '1', 'TK-74 · RN-REC-03: la entrega web quedó registrada una sola vez');
SELECT is(private.registrar_entrega_web(current_setting('test.linea2_tk74')::bigint),
  false, 'TK-74 · RN-REC-04: la línea ajena no registra entrega ni se expone');

-- TK-74 · RN-REC-04: el exempleado sin membresía activa sigue viendo su recibo pago.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000106', true);
SELECT set_config('app.empresa_id', '', true);
SELECT is((SELECT count(*)::text FROM jsonb_array_elements(private.mis_recibos(NULL::bigint)) r
    WHERE (r->>'legajo') = 'A003'),
  '1', 'TK-74 · RN-REC-04: la exempleada accede solo a su línea pagada');

SELECT * FROM finish();
ROLLBACK;
