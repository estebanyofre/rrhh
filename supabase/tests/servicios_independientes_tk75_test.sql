BEGIN;
SELECT plan(15);

-- TK-75: empresa (con formas sembradas por trigger), unidad y tres legajos:
-- dependiente puro, mixto dudoso y mixto a validar.
INSERT INTO public.empresas (nombre, razon_social, cuit) VALUES ('TK75 reparto', 'Empresa TK75 S.A.', '30712345678');
SELECT set_config('test.empresa_tk75', (SELECT id::text FROM public.empresas WHERE nombre = 'TK75 reparto'), true);
INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre, activa)
VALUES (current_setting('test.empresa_tk75')::bigint, 'ADM75', 'Administración TK75', true);
SELECT set_config('test.unidad_tk75', (SELECT id::text FROM public.unidades_negocio
  WHERE empresa_id = current_setting('test.empresa_tk75')::bigint AND codigo = 'ADM75'), true);
SELECT set_config('test.forma_dep_tk75', (SELECT id::text FROM public.formas_pago
  WHERE empresa_id = current_setting('test.empresa_tk75')::bigint AND codigo = 'DEPENDENCIA_100'), true);
SELECT set_config('test.forma_mix_tk75', (SELECT id::text FROM public.formas_pago
  WHERE empresa_id = current_setting('test.empresa_tk75')::bigint AND codigo = 'MIXTO_50_50'), true);

INSERT INTO public.empleados (empresa_id, dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT e, '99175001', 'Dependiente', 'Pura TK75', '2026-01-01', current_setting('test.forma_dep_tk75')::bigint
FROM (SELECT current_setting('test.empresa_tk75')::bigint AS e) s;
SELECT set_config('test.emp_dep', (SELECT id::text FROM public.empleados WHERE dni = '99175001'), true);
INSERT INTO public.empleados (empresa_id, dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT e, '99175002', 'Dudoso', 'Mixto TK75', '2026-01-01', current_setting('test.forma_mix_tk75')::bigint
FROM (SELECT current_setting('test.empresa_tk75')::bigint AS e) s;
SELECT set_config('test.emp_dudoso', (SELECT id::text FROM public.empleados WHERE dni = '99175002'), true);
INSERT INTO public.empleados (empresa_id, dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT e, '99175003', 'Validado', 'Mixto TK75', '2026-01-01', current_setting('test.forma_mix_tk75')::bigint
FROM (SELECT current_setting('test.empresa_tk75')::bigint AS e) s;
SELECT set_config('test.emp_validado', (SELECT id::text FROM public.empleados WHERE dni = '99175003'), true);

-- TK-39: actores en la empresa de la prueba.
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT current_setting('test.empresa_tk75')::bigint, u.id, p.id, true, 'ACTIVA'
FROM public.usuarios u
JOIN public.perfiles p ON p.codigo = CASE u.id
  WHEN '00000000-0000-4000-8000-000000000102' THEN 'RRHH'
  ELSE 'EMPLEADO' END
WHERE u.id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000105')
ON CONFLICT (empresa_id, usuario_id) DO UPDATE
  SET perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'ACTIVA';
DELETE FROM public.empresa_usuarios
WHERE usuario_id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000105')
  AND empresa_id <> current_setting('test.empresa_tk75')::bigint;

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT set_config('app.empresa_id', current_setting('test.empresa_tk75'), true);

-- TK-75 · RN-MIX-01 (UC-92): fuente obligatoria y permiso.
SELECT is(private.guardar_validacion_servicio(current_setting('test.emp_validado')::bigint,
    '2026-01-01'::date, '  ', 'Estudio LP', NULL),
  'MIX-FUENTE-REQUERIDA', 'TK-75 · RN-MIX-01: la validación exige la fuente del estudio');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(private.guardar_validacion_servicio(current_setting('test.emp_validado')::bigint,
    '2026-01-01'::date, 'Dictamen estudio', NULL, NULL),
  'AUT-SIN-PERMISO', 'TK-75 · UC-92: un empleado sin personal:escribir no valida servicios');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.guardar_validacion_servicio(current_setting('test.emp_validado')::bigint,
    '2026-01-01'::date, 'Dictamen estudio 2026-01', 'Estudio LP', 'Servicio de desarrollo genuino'),
  NULL, 'TK-75 · UC-92: RRHH guarda la validación con la fuente del estudio');

-- TK-75 · RN-MIX-01/02: la vigencia se consulta por fecha; el dudoso queda fuera.
SELECT is((SELECT count(*)::text FROM jsonb_array_elements(private.validaciones_servicio_vigentes('2026-03-01'::date)) v
    WHERE v::text = current_setting('test.emp_validado')),
  '1', 'TK-75 · RN-MIX-02: el legajo validado figura vigente en marzo');
SELECT is((SELECT count(*)::text FROM jsonb_array_elements(private.validaciones_servicio_vigentes('2026-03-01'::date)) v
    WHERE v::text = current_setting('test.emp_dudoso')),
  '0', 'TK-75 · RN-MIX-02/04: el mixto sin validar no figura vigente (caso dudoso)');

-- TK-75 · RN-MIX-04: el detalle del legajo expone forma, % monotributista y validación.
SELECT is((SELECT porcentaje_mt::text FROM private.consultar_legajo(current_setting('test.emp_dudoso')::bigint)),
  '50.00', 'TK-75 · RN-MIX-04: el legajo dudoso muestra su 50 % monotributista');
SELECT is((SELECT servicio_validado::text FROM private.consultar_legajo(current_setting('test.emp_dudoso')::bigint)),
  'false', 'TK-75 · RN-MIX-04: el legajo dudoso no tiene validación vigente');
SELECT is((SELECT servicio_validado::text FROM private.consultar_legajo(current_setting('test.emp_validado')::bigint)),
  'true', 'TK-75 · RN-MIX-01: el legajo validado lo muestra vigente');

-- TK-75 · RN-MIX-03 (UC-93): el circuito separado exige validación en su fecha.
SELECT is(private.registrar_pago_servicio(current_setting('test.emp_dudoso')::bigint,
    '2026-03-05'::date, 150000, 'FACTURA_C', '00001-00000042', 'Desarrollo'),
  'MIX-SERVICIO-SIN-VALIDACION', 'TK-75 · RN-MIX-03: sin validar no hay pago por el circuito separado');
SELECT is(private.registrar_pago_servicio(current_setting('test.emp_validado')::bigint,
    '2026-03-05'::date, 0, 'FACTURA_C', '00001-00000042', 'Desarrollo'),
  'MIX-IMPORTE-INVALIDO', 'TK-75 · UC-93: el importe del servicio debe ser positivo');
SELECT is(private.registrar_pago_servicio(current_setting('test.emp_validado')::bigint,
    '2026-03-05'::date, 150000, 'FACTURA_C', '  ', 'Desarrollo'),
  'SER-COMPROBANTE-REQUERIDO', 'TK-75 · RN-MIX-03: el comprobante (tipo y número) es obligatorio');
SELECT is(private.registrar_pago_servicio(current_setting('test.emp_validado')::bigint,
    '2026-03-05'::date, 150000, 'FACTURA_C', '00001-00000042', 'Desarrollo'),
  NULL, 'TK-75 · UC-93: el servicio validado se paga por el circuito separado');
SELECT is((SELECT count(*)::text FROM jsonb_array_elements(
    private.listar_pagos_servicio('2026-03-01'::date, '2026-03-31'::date)) p
    WHERE (p->>'comprobanteNumero') = '00001-00000042'),
  '1', 'TK-75 · UC-93: el pago con comprobante queda listado en el circuito separado');

-- TK-75 · RN-MIX-01: una segunda validación cierra la anterior el día previo.
SELECT is(private.guardar_validacion_servicio(current_setting('test.emp_validado')::bigint,
    '2026-06-01'::date, 'Dictamen estudio 2026-06', 'Estudio LP', NULL),
  NULL, 'TK-75 · RN-MIX-01: RRHH renueva la validación desde junio');
SELECT is((SELECT vigente_hasta::text FROM public.validaciones_servicio_independiente
    WHERE empleado_id = current_setting('test.emp_validado')::bigint AND vigente_desde = '2026-01-01'::date),
  '2026-05-31', 'TK-75 · RN-MIX-01: la validación anterior cierra el día previo');

SELECT * FROM finish();
ROLLBACK;
