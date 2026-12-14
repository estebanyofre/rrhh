BEGIN;
SELECT plan(17);

-- TK-76: empresa con CUIT, período pagado y dos líneas.
INSERT INTO public.empresas (nombre, razon_social, cuit) VALUES ('TK76 conciliación', 'Empresa TK76 S.A.', '30712345678');
SELECT set_config('test.empresa_tk76', (SELECT id::text FROM public.empresas WHERE nombre = 'TK76 conciliación'), true);
INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre, activa)
VALUES (current_setting('test.empresa_tk76')::bigint, 'ADM76', 'Administración TK76', true);
SELECT set_config('test.unidad_tk76', (SELECT id::text FROM public.unidades_negocio
  WHERE empresa_id = current_setting('test.empresa_tk76')::bigint AND codigo = 'ADM76'), true);
SELECT set_config('test.forma_tk76',
  (SELECT id::text FROM public.formas_pago WHERE empresa_id = current_setting('test.empresa_tk76')::bigint ORDER BY id LIMIT 1), true);

INSERT INTO public.empleados (empresa_id, dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT e, '99176001', 'Ana', 'Torres TK76', '2024-02-01', current_setting('test.forma_tk76')::bigint
FROM (SELECT current_setting('test.empresa_tk76')::bigint AS e) s;
SELECT set_config('test.emp1_tk76', (SELECT id::text FROM public.empleados WHERE dni = '99176001'), true);
INSERT INTO public.empleados (empresa_id, dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT e, '99176002', 'Luis', 'Pérez TK76', '2024-02-01', current_setting('test.forma_tk76')::bigint
FROM (SELECT current_setting('test.empresa_tk76')::bigint AS e) s;
SELECT set_config('test.emp2_tk76', (SELECT id::text FROM public.empleados WHERE dni = '99176002'), true);

INSERT INTO public.periodos_liquidacion (empresa_id, anio, mes, fecha_desde, fecha_hasta)
VALUES (current_setting('test.empresa_tk76')::bigint, 2026, 3, '2026-03-01', '2026-03-31');
SELECT set_config('test.periodo_tk76', (SELECT id::text FROM public.periodos_liquidacion
  WHERE empresa_id = current_setting('test.empresa_tk76')::bigint AND anio = 2026 AND mes = 3), true);
INSERT INTO public.planillas (periodo_id, estado)
VALUES (current_setting('test.periodo_tk76')::bigint, 'BORRADOR');
SELECT set_config('test.planilla_tk76', (SELECT id::text FROM public.planillas
  WHERE periodo_id = current_setting('test.periodo_tk76')::bigint), true);

INSERT INTO public.lineas_planilla (
  planilla_id, empleado_id, legajo, nombre_completo, unidad_negocio_id, unidad_negocio_nombre,
  categoria_nombre, forma_pago_id, porcentaje_rd, porcentaje_mt, dias_periodo, dias_con_actividad, estado,
  remuneracion_bruta, neto_pagar)
VALUES
  (current_setting('test.planilla_tk76')::bigint, current_setting('test.emp1_tk76')::bigint, 'A001',
   'Torres TK76, Ana', current_setting('test.unidad_tk76')::bigint, 'Administración TK76',
   'Administrativo', current_setting('test.forma_tk76')::bigint, 100, 0, 31, 31, 'BLOQUEADA', 10000, 8500),
  (current_setting('test.planilla_tk76')::bigint, current_setting('test.emp2_tk76')::bigint, 'A002',
   'Pérez TK76, Luis', current_setting('test.unidad_tk76')::bigint, 'Administración TK76',
   'Administrativo', current_setting('test.forma_tk76')::bigint, 100, 0, 31, 31, 'BLOQUEADA', 9000, 7000);

ALTER TABLE public.planillas DISABLE TRIGGER proteger_planilla_pagada;
UPDATE public.planillas SET estado = 'PAGADA', pagada_en = '2026-04-05'::date
WHERE id = current_setting('test.planilla_tk76')::bigint;
ALTER TABLE public.planillas ENABLE TRIGGER proteger_planilla_pagada;

-- Período en borrador para la rectificativa rechazada.
INSERT INTO public.periodos_liquidacion (empresa_id, anio, mes, fecha_desde, fecha_hasta)
VALUES (current_setting('test.empresa_tk76')::bigint, 2026, 4, '2026-04-01', '2026-04-30');
INSERT INTO public.planillas (periodo_id, estado)
SELECT id, 'BORRADOR' FROM public.periodos_liquidacion
WHERE empresa_id = current_setting('test.empresa_tk76')::bigint AND anio = 2026 AND mes = 4;
SELECT set_config('test.planilla_borrador_tk76', (SELECT p.id::text FROM public.planillas p
  JOIN public.periodos_liquidacion pe ON pe.id = p.periodo_id
  WHERE pe.empresa_id = current_setting('test.empresa_tk76')::bigint AND pe.mes = 4), true);
SELECT set_config('test.periodo_borrador_tk76', (SELECT pe.id::text FROM public.periodos_liquidacion pe
  WHERE pe.empresa_id = current_setting('test.empresa_tk76')::bigint AND pe.mes = 4), true);
INSERT INTO public.lineas_planilla (
  planilla_id, empleado_id, legajo, nombre_completo, unidad_negocio_id, unidad_negocio_nombre,
  categoria_nombre, forma_pago_id, porcentaje_rd, porcentaje_mt, dias_periodo, dias_con_actividad, estado,
  remuneracion_bruta, neto_pagar)
VALUES
  (current_setting('test.planilla_borrador_tk76')::bigint, current_setting('test.emp1_tk76')::bigint, 'A001',
   'Torres TK76, Ana', current_setting('test.unidad_tk76')::bigint, 'Administración TK76',
   'Administrativo', current_setting('test.forma_tk76')::bigint, 100, 0, 31, 31, 'BLOQUEADA', 10000, 8500);

INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT current_setting('test.empresa_tk76')::bigint, u.id, p.id, true, 'ACTIVA'
FROM public.usuarios u
JOIN public.perfiles p ON p.codigo = CASE u.id
  WHEN '00000000-0000-4000-8000-000000000102' THEN 'RRHH'
  ELSE 'EMPLEADO' END
WHERE u.id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000105')
ON CONFLICT (empresa_id, usuario_id) DO UPDATE
  SET perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'ACTIVA';
DELETE FROM public.empresa_usuarios
WHERE usuario_id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000105')
  AND empresa_id <> current_setting('test.empresa_tk76')::bigint;

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT set_config('app.empresa_id', current_setting('test.empresa_tk76'), true);

-- TK-76 · RN-CON-01 (UC-94): versión exportada idempotente por huella.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is((SELECT error FROM private.registrar_exportacion_estudio(
    current_setting('test.periodo_tk76')::bigint, 'huella-tk76-a', '{}'::jsonb)),
  'AUT-SIN-PERMISO', 'TK-76 · UC-94: sin conciliacion:exportar no se registra la exportación');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is((SELECT version FROM private.registrar_exportacion_estudio(
    current_setting('test.periodo_tk76')::bigint, 'huella-tk76-a', '{"lineas":2}'::jsonb)),
  1, 'TK-76 · RN-CON-01: la primera exportación es la versión 1');
SELECT is((SELECT repetida FROM private.registrar_exportacion_estudio(
    current_setting('test.periodo_tk76')::bigint, 'huella-tk76-a', '{"lineas":2}'::jsonb)),
  true, 'TK-76 · RN-CON-01: reexportar el mismo contenido devuelve la versión vigente');
SELECT is((SELECT count(*)::text FROM public.exportaciones_estudio
    WHERE periodo_id = current_setting('test.periodo_tk76')::bigint),
  '1', 'TK-76 · RN-CON-01: la reexportación idempotente no crea otra versión');
SELECT is((SELECT version FROM private.registrar_exportacion_estudio(
    current_setting('test.periodo_tk76')::bigint, 'huella-tk76-b', '{"lineas":2}'::jsonb)),
  2, 'TK-76 · RN-CON-01: un contenido distinto crea la versión 2');

-- TK-76 · RN-CON-02 (UC-95): importación atómica e idempotente por huella.
SELECT set_config('test.resultados_tk76', '[{"empresaCuit":"30712345678","periodo":"2026-03","legajo":"A001","netoOficialCentavos":850000,"aportesOficialCentavos":170000,"estado":"OK","constanciaNumero":"123456789012","observacion":null},{"empresaCuit":"30712345678","periodo":"2026-03","legajo":"A002","netoOficialCentavos":690000,"aportesOficialCentavos":null,"estado":"DIFERENCIA","constanciaNumero":null,"observacion":"Difiere en aportes"}]'::jsonb::text, true);
SELECT is((SELECT error FROM private.registrar_importacion_estudio(
    current_setting('test.periodo_tk76')::bigint, 'archivo-tk76-1', current_setting('test.resultados_tk76')::jsonb)),
  NULL, 'TK-76 · UC-95: RRHH importa los resultados del estudio');
SELECT is((SELECT repetida FROM private.registrar_importacion_estudio(
    current_setting('test.periodo_tk76')::bigint, 'archivo-tk76-1', current_setting('test.resultados_tk76')::jsonb)),
  true, 'TK-76 · RN-CON-02: reimportar el mismo archivo no duplica');
SELECT is((SELECT count(*)::text FROM public.resultados_importados),
  '2', 'TK-76 · RN-CON-02: los resultados quedaron registrados una sola vez');
SELECT is((SELECT error FROM private.registrar_importacion_estudio(
    current_setting('test.periodo_tk76')::bigint, 'archivo-tk76-2',
    '[{"empresaCuit":"30712345678","periodo":"2026-03","legajo":"ZZZZ","netoOficialCentavos":1,"aportesOficialCentavos":null,"estado":"OK","constanciaNumero":null,"observacion":null}]'::jsonb)),
  'CON-LEGAJO-DESCONOCIDO', 'TK-76 · RN-CON-02: un legajo desconocido rechaza el archivo completo');
SELECT is((SELECT count(*)::text FROM public.resultados_importados),
  '2', 'TK-76 · RN-CON-02: el archivo rechazado no registró nada');

-- TK-76 · RN-CON-03 (UC-96): el resumen compara oficial contra sistema.
SELECT is((SELECT l->>'estadoConciliacion' FROM jsonb_array_elements(
    (private.resumen_conciliacion(current_setting('test.periodo_tk76')::bigint))->'lineas') l
    WHERE (l->>'legajo') = 'A001'),
  'CONCILIADO', 'TK-76 · RN-CON-03: el neto igual con OK concilia');
SELECT is((SELECT l->>'diferenciaCentavos' FROM jsonb_array_elements(
    (private.resumen_conciliacion(current_setting('test.periodo_tk76')::bigint))->'lineas') l
    WHERE (l->>'legajo') = 'A002'),
  '-10000', 'TK-76 · RN-CON-03: la diferencia queda visible en centavos');

-- TK-76 · RN-CON-04 (UC-96): rectificativa sobre la pagada, sin tocarla.
SELECT set_config('test.resultado_a002_tk76', (SELECT id::text FROM public.resultados_importados
  WHERE legajo = 'A002'), true);
SELECT is(private.registrar_rectificativa(current_setting('test.resultado_a002_tk76')::bigint, 0, 'Ajuste'),
  'CON-IMPORTE-INVALIDO', 'TK-76 · RN-CON-04: la rectificativa exige importe distinto de cero');
SELECT is(private.registrar_rectificativa(current_setting('test.resultado_a002_tk76')::bigint, -10000, 'Diferencia de aportes del estudio'),
  NULL, 'TK-76 · RN-CON-04: la rectificativa queda registrada sobre la pagada');
SELECT is((SELECT neto_pagar::text FROM public.lineas_planilla
    WHERE planilla_id = current_setting('test.planilla_tk76')::bigint AND legajo = 'A002'),
  '7000.00', 'TK-76 · RN-CON-04: la planilla pagada no se modificó');

-- TK-76 · RN-CON-04: sin pagar no hay rectificativa; la corrección va por ajustes.
SELECT is((SELECT error FROM private.registrar_importacion_estudio(
    current_setting('test.periodo_borrador_tk76')::bigint, 'archivo-tk76-borrador',
    '[{"empresaCuit":"30712345678","periodo":"2026-04","legajo":"A001","netoOficialCentavos":840000,"aportesOficialCentavos":null,"estado":"DIFERENCIA","constanciaNumero":null,"observacion":null}]'::jsonb)),
  NULL, 'TK-76 · UC-95: el borrador también importa resultados para anticipar diferencias');
SELECT is(private.registrar_rectificativa(
    (SELECT id FROM public.resultados_importados WHERE legajo = 'A001'
       AND importacion_id IN (SELECT id FROM public.importaciones_estudio
         WHERE periodo_id = current_setting('test.periodo_borrador_tk76')::bigint)), -10000, 'Anticipada'),
  'CON-RECTIFICATIVA-NO-PAGADA', 'TK-76 · RN-CON-04: la rectificativa solo aplica a planillas pagadas');

SELECT * FROM finish();
ROLLBACK;
