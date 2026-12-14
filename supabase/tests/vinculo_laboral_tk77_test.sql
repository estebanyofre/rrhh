BEGIN;
SELECT plan(20);

-- TK-77: empresa, unidad, categoría y tres legajos en distintos estados.
INSERT INTO public.empresas (nombre) VALUES ('TK77 vínculo');
SELECT set_config('test.empresa_tk77', (SELECT id::text FROM public.empresas WHERE nombre = 'TK77 vínculo'), true);
INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre, activa)
VALUES (current_setting('test.empresa_tk77')::bigint, 'ADM77', 'Administración TK77', true);
SELECT set_config('test.unidad_tk77', (SELECT id::text FROM public.unidades_negocio
  WHERE empresa_id = current_setting('test.empresa_tk77')::bigint AND codigo = 'ADM77'), true);
INSERT INTO public.categorias (empresa_id, codigo, nombre, modalidad, activa)
VALUES (current_setting('test.empresa_tk77')::bigint, 'ADM77', 'Administrativo TK77', 'MENSUAL', true);
SELECT set_config('test.categoria_tk77', (SELECT id::text FROM public.categorias
  WHERE empresa_id = current_setting('test.empresa_tk77')::bigint AND codigo = 'ADM77'), true);

INSERT INTO public.empleados (empresa_id, dni, nombres, apellido, fecha_ingreso, fecha_egreso, forma_pago_default_id)
SELECT e, '99177001', 'Egresada', 'Uno TK77', '2024-02-01', '2025-01-31', id
FROM (SELECT current_setting('test.empresa_tk77')::bigint AS e) s
JOIN public.formas_pago f ON f.empresa_id = s.e AND f.porcentaje_rd = 100;
SELECT set_config('test.emp1_tk77', (SELECT id::text FROM public.empleados WHERE dni = '99177001'), true);
INSERT INTO public.empleados (empresa_id, dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT e, '99177002', 'Activo', 'Dos TK77', '2026-01-15', id
FROM (SELECT current_setting('test.empresa_tk77')::bigint AS e) s
JOIN public.formas_pago f ON f.empresa_id = s.e AND f.porcentaje_rd = 100;
SELECT set_config('test.emp2_tk77', (SELECT id::text FROM public.empleados WHERE dni = '99177002'), true);
INSERT INTO public.empleados (empresa_id, dni, nombres, apellido, fecha_ingreso, fecha_egreso, forma_pago_default_id)
SELECT e, '99177003', 'Egresado', 'Tres TK77', '2024-01-01', '2026-03-06', id
FROM (SELECT current_setting('test.empresa_tk77')::bigint AS e) s
JOIN public.formas_pago f ON f.empresa_id = s.e AND f.porcentaje_rd = 100;
SELECT set_config('test.emp3_tk77', (SELECT id::text FROM public.empleados WHERE dni = '99177003'), true);

INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT current_setting('test.empresa_tk77')::bigint, u.id, p.id, true, 'ACTIVA'
FROM public.usuarios u
JOIN public.perfiles p ON p.codigo = CASE u.id
  WHEN '00000000-0000-4000-8000-000000000102' THEN 'RRHH'
  ELSE 'EMPLEADO' END
WHERE u.id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000105')
ON CONFLICT (empresa_id, usuario_id) DO UPDATE
  SET perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'ACTIVA';
DELETE FROM public.empresa_usuarios
WHERE usuario_id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000105')
  AND empresa_id <> current_setting('test.empresa_tk77')::bigint;

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT set_config('app.empresa_id', current_setting('test.empresa_tk77'), true);

-- TK-77 · RN-LEG-02/01: fin de prueba del alta y vínculo histórico del egresado.
SELECT is((SELECT fin_prueba::text FROM public.empleados WHERE id = current_setting('test.emp2_tk77')::bigint),
  '2026-07-15', 'TK-77 · RN-LEG-02: el alta fija el fin de prueba a los 6 meses');
SELECT is((SELECT hasta::text FROM public.vinculos_empleado
    WHERE empleado_id = current_setting('test.emp1_tk77')::bigint),
  '2025-01-31', 'TK-77 · RN-LEG-01: el egresado conserva su vínculo cerrado');

-- TK-77 · RN-LEG-06 (UC-100): pendientes con plazos antes de registrar nada.
SELECT is((SELECT count(*)::text FROM jsonb_array_elements((private.pendientes_legajo())->'altasPendientes') a
    WHERE (a->>'empleadoId') = current_setting('test.emp2_tk77')),
  '1', 'TK-77 · RN-LEG-06: el alta sin constancia figura pendiente de registración');
SELECT is((SELECT c->>'venceEl' FROM jsonb_array_elements((private.pendientes_legajo())->'certificadosPendientes') c
    WHERE (c->>'empleadoId') = current_setting('test.emp3_tk77')),
  '2026-05-08', 'TK-77 · RN-LEG-05/06: el egreso del viernes vence a los 45 días hábiles');

-- TK-77 · RN-LEG-03 (UC-98): constancia de registración.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(private.guardar_constancia_registracion(current_setting('test.emp2_tk77')::bigint, 'CT-2026-001'),
  'AUT-SIN-PERMISO', 'TK-77 · UC-98: sin personal:escribir no se guarda la constancia');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.guardar_constancia_registracion(current_setting('test.emp2_tk77')::bigint, '  '),
  'LEG-CONSTANCIA-REQUERIDA', 'TK-77 · RN-LEG-03: la constancia vacía no registra el alta');
SELECT is(private.guardar_constancia_registracion(current_setting('test.emp2_tk77')::bigint, 'CT-2026-001'),
  NULL, 'TK-77 · UC-98: RRHH guarda la constancia de registración');
SELECT is((SELECT registracion_estado FROM public.empleados WHERE id = current_setting('test.emp2_tk77')::bigint),
  'REGISTRADA', 'TK-77 · RN-LEG-03: el legajo queda registrado con su constancia');

-- TK-77 · RN-LEG-01/02 (UC-97): reingreso.
SELECT is(private.registrar_reingreso(current_setting('test.emp2_tk77')::bigint, '2026-03-02'::date,
    current_setting('test.unidad_tk77')::bigint, current_setting('test.categoria_tk77')::bigint),
  'LEG-NO-EGRESADO', 'TK-77 · UC-97: un legajo activo no admite reingreso');
SELECT is(private.registrar_reingreso(current_setting('test.emp1_tk77')::bigint, '2025-01-31'::date,
    current_setting('test.unidad_tk77')::bigint, current_setting('test.categoria_tk77')::bigint),
  'LEG-FECHAS-INVALIDAS', 'TK-77 · UC-97: el reingreso debe ser posterior al egreso');
SELECT is(private.registrar_reingreso(current_setting('test.emp1_tk77')::bigint, '2026-06-01'::date,
    current_setting('test.unidad_tk77')::bigint, current_setting('test.categoria_tk77')::bigint),
  NULL, 'TK-77 · UC-97: RRHH registra el reingreso dentro de los 2 años del cese');
SELECT is((SELECT fin_prueba::text FROM public.empleados WHERE id = current_setting('test.emp1_tk77')::bigint),
  NULL, 'TK-77 · RN-LEG-02: el reingreso no abre un nuevo período de prueba');
SELECT is((SELECT antiguedad_reconocida_dias::text FROM private.consultar_legajo(current_setting('test.emp1_tk77')::bigint)),
  '366', 'TK-77 · RN-LEG-01: la antigüedad reconocida suma el vínculo anterior');
SELECT is((SELECT count(*)::text FROM public.vinculos_empleado WHERE empleado_id = current_setting('test.emp1_tk77')::bigint),
  '2', 'TK-77 · RN-LEG-01: el historial conserva ambos vínculos del legajo');

-- TK-77 · RN-LEG-05 (UC-99): certificados solo tras el egreso.
SELECT is(private.registrar_entrega_certificado(current_setting('test.emp1_tk77')::bigint,
    'COMPLETO', 'DIGITAL', '2026-06-02'::date, NULL),
  'LEG-SIN-EGRESO', 'TK-77 · RN-LEG-05: sin egreso no hay entrega de certificados');
UPDATE public.empleados SET fecha_egreso = '2026-12-31'::date
WHERE id = current_setting('test.emp1_tk77')::bigint;
SELECT is((SELECT hasta::text FROM public.vinculos_empleado
    WHERE empleado_id = current_setting('test.emp1_tk77')::bigint AND hasta IS NOT NULL
    ORDER BY desde DESC LIMIT 1),
  '2026-12-31', 'TK-77 · RN-LEG-01: la baja cierra el vínculo vigente en el egreso');
SELECT is(private.registrar_reingreso(current_setting('test.emp1_tk77')::bigint, '2029-01-05'::date,
    current_setting('test.unidad_tk77')::bigint, current_setting('test.categoria_tk77')::bigint),
  NULL, 'TK-77 · UC-97: el segundo reingreso también se registra');
SELECT is((SELECT antiguedad_reconocida_dias::text FROM private.consultar_legajo(current_setting('test.emp1_tk77')::bigint)),
  '0', 'TK-77 · RN-LEG-01: vencido el plazo de 2 años la antigüedad anterior no computa');
SELECT is(private.registrar_entrega_certificado(current_setting('test.emp3_tk77')::bigint,
    'COMPLETO', 'DIGITAL', '2026-03-10'::date, 'Acuse TK77'),
  NULL, 'TK-77 · UC-99: la entrega del certificado del egreso queda evidenciada');
SELECT is(private.registrar_entrega_certificado(current_setting('test.emp3_tk77')::bigint,
    'OTRO', 'DIGITAL', '2026-03-10'::date, NULL),
  'LEG-TIPO-INVALIDO', 'TK-77 · UC-99: el tipo de certificado se valida');

SELECT * FROM finish();
ROLLBACK;
