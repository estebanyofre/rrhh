BEGIN;
SELECT plan(36);

-- TK-89: confirmar feriado MCP con aprobacion web (preparar/confirmar/
-- ejecutar consumiendo la confirmacion) y justificar falta MCP solo
-- texto cuando la condicion guardada no exige certificado. Cada intento
-- con error se revierte con SAVEPOINT/ROLLBACK TO SAVEPOINT, como hace
-- el llamador ante cualquier error no nulo.

SELECT set_config('test.demo1',
  (SELECT id::text FROM public.empresas WHERE nombre = 'RRHH Demo S.A.'), true);
SELECT set_config('test.demo2',
  (SELECT id::text FROM public.empresas WHERE nombre = 'Segunda Demo S.A.'), true);
SELECT set_config('test.admin', '00000000-0000-4000-8000-000000000101', true);
SELECT set_config('test.rrhh', '00000000-0000-4000-8000-000000000102', true);
SELECT set_config('test.huella1', repeat('ab', 32), true);
SELECT set_config('test.huella2', repeat('cd', 32), true);
SELECT set_config('test.corr_inv', 'a8900000-0001-4000-8000-000000000099', true);
SELECT set_config('test.corr01', 'a8900000-0001-4000-8000-000000000001', true);
SELECT set_config('test.corr02', 'a8900000-0001-4000-8000-000000000002', true);
SELECT set_config('test.corr03', 'a8900000-0001-4000-8000-000000000003', true);
SELECT set_config('test.corr04', 'a8900000-0001-4000-8000-000000000004', true);
SELECT set_config('test.corr05', 'a8900000-0001-4000-8000-000000000005', true);
SELECT set_config('test.corr06', 'a8900000-0001-4000-8000-000000000006', true);
SELECT set_config('test.corr07', 'a8900000-0001-4000-8000-000000000007', true);
SELECT set_config('test.corr08', 'a8900000-0001-4000-8000-000000000008', true);
SELECT set_config('test.corr09', 'a8900000-0001-4000-8000-000000000009', true);
SELECT set_config('test.corr10', 'a8900000-0001-4000-8000-000000000010', true);
SELECT set_config('test.corr11', 'a8900000-0001-4000-8000-000000000011', true);
SELECT set_config('test.corr12', 'a8900000-0001-4000-8000-000000000012', true);
SELECT set_config('test.corr13', 'a8900000-0001-4000-8000-000000000013', true);
SELECT set_config('test.corr14', 'a8900000-0001-4000-8000-000000000014', true);
SELECT set_config('test.corr15', 'a8900000-0001-4000-8000-000000000015', true);
SELECT set_config('test.corr16', 'a8900000-0001-4000-8000-000000000016', true);
SELECT set_config('test.corr17', 'a8900000-0001-4000-8000-000000000017', true);
SELECT set_config('test.corr18', 'a8900000-0001-4000-8000-000000000018', true);
SELECT set_config('test.corr19', 'a8900000-0001-4000-8000-000000000019', true);
SELECT set_config('test.corr20', 'a8900000-0001-4000-8000-000000000020', true);
SELECT set_config('test.corr21', 'a8900000-0001-4000-8000-000000000021', true);
SELECT set_config('test.corr22', 'a8900000-0001-4000-8000-000000000022', true);
SELECT set_config('test.corr23', 'a8900000-0001-4000-8000-000000000023', true);
SELECT set_config('test.corr24', 'a8900000-0001-4000-8000-000000000024', true);
SELECT set_config('test.corr25', 'a8900000-0001-4000-8000-000000000025', true);
SELECT set_config('test.corr26', 'a8900000-0001-4000-8000-000000000026', true);
SELECT set_config('test.corr27', 'a8900000-0001-4000-8000-000000000027', true);
SELECT set_config('test.corr28', 'a8900000-0001-4000-8000-000000000028', true);
SELECT set_config('test.corr29', 'a8900000-0001-4000-8000-000000000029', true);
SELECT set_config('test.corr30', 'a8900000-0001-4000-8000-000000000030', true);
SELECT set_config('test.corr31', 'a8900000-0001-4000-8000-000000000031', true);
SELECT set_config('test.corr32', 'a8900000-0001-4000-8000-000000000032', true);
SELECT set_config('test.corr33', 'a8900000-0001-4000-8000-000000000033', true);
SELECT set_config('test.forma_pago1',
  (SELECT id::text FROM public.formas_pago
   WHERE empresa_id = current_setting('test.demo1')::bigint ORDER BY id LIMIT 1), true);
SELECT set_config('test.forma_pago2',
  (SELECT id::text FROM public.formas_pago
   WHERE empresa_id = current_setting('test.demo2')::bigint ORDER BY id LIMIT 1), true);

INSERT INTO public.empleados
  (empresa_id, dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
VALUES
  (current_setting('test.demo1')::bigint, '99189301', 'Feriado Uno', 'TK89FJ',
   '2020-01-01', current_setting('test.forma_pago1')::bigint),
  (current_setting('test.demo1')::bigint, '99189302', 'Feriado Dos', 'TK89FJ',
   '2020-01-01', current_setting('test.forma_pago1')::bigint),
  (current_setting('test.demo2')::bigint, '99189304', 'Feriado Ajena', 'TK89FJ',
   '2020-01-01', current_setting('test.forma_pago2')::bigint);
INSERT INTO public.empleados
  (empresa_id, dni, nombres, apellido, fecha_ingreso, fecha_egreso, forma_pago_default_id)
VALUES
  (current_setting('test.demo1')::bigint, '99189303', 'Feriado Inactivo', 'TK89FJ',
   '2020-01-01', '2026-11-30', current_setting('test.forma_pago1')::bigint);
SELECT set_config('test.emp1',
  (SELECT id::text FROM public.empleados WHERE dni = '99189301'), true);
SELECT set_config('test.emp2',
  (SELECT id::text FROM public.empleados WHERE dni = '99189302'), true);
SELECT set_config('test.emp_inactivo',
  (SELECT id::text FROM public.empleados WHERE dni = '99189303'), true);
SELECT set_config('test.emp_demo2',
  (SELECT id::text FROM public.empleados WHERE dni = '99189304'), true);

INSERT INTO public.calendario_empresa (empresa_id, fecha, nombre, tipo) VALUES
  (current_setting('test.demo1')::bigint, '2026-12-25', 'Navidad TK89FJ',
   'FERIADO_NACIONAL'::public.calendario_tipo),
  (current_setting('test.demo1')::bigint, '2026-12-24', 'No laborable TK89FJ',
   'DIA_NO_LABORABLE'::public.calendario_tipo),
  (current_setting('test.demo1')::bigint, '2026-12-26', 'Feriado objetivo TK89FJ',
   'FERIADO_NACIONAL'::public.calendario_tipo),
  (current_setting('test.demo1')::bigint, '2026-12-27', 'Feriado vencido TK89FJ',
   'FERIADO_NACIONAL'::public.calendario_tipo),
  (current_setting('test.demo1')::bigint, '2026-12-28', 'Feriado rechazado TK89FJ',
   'FERIADO_NACIONAL'::public.calendario_tipo),
  (current_setting('test.demo1')::bigint, '2026-12-29', 'Feriado sin trabajo TK89FJ',
   'FERIADO_NACIONAL'::public.calendario_tipo);
SELECT set_config('test.cal1', (SELECT id::text FROM public.calendario_empresa
  WHERE empresa_id = current_setting('test.demo1')::bigint AND fecha = '2026-12-25'), true);
SELECT set_config('test.cal_nolab', (SELECT id::text FROM public.calendario_empresa
  WHERE empresa_id = current_setting('test.demo1')::bigint AND fecha = '2026-12-24'), true);
SELECT set_config('test.cal_obj', (SELECT id::text FROM public.calendario_empresa
  WHERE empresa_id = current_setting('test.demo1')::bigint AND fecha = '2026-12-26'), true);
SELECT set_config('test.cal_exp', (SELECT id::text FROM public.calendario_empresa
  WHERE empresa_id = current_setting('test.demo1')::bigint AND fecha = '2026-12-27'), true);
SELECT set_config('test.cal_rech', (SELECT id::text FROM public.calendario_empresa
  WHERE empresa_id = current_setting('test.demo1')::bigint AND fecha = '2026-12-28'), true);
SELECT set_config('test.cal_sin', (SELECT id::text FROM public.calendario_empresa
  WHERE empresa_id = current_setting('test.demo1')::bigint AND fecha = '2026-12-29'), true);

INSERT INTO public.faltas
  (empleado_id, tipo_falta_id, fecha_desde, fecha_hasta, descuenta_sueldo, exige_certificado)
SELECT e.id, t.id, v.desde, v.hasta, t.descuenta_sueldo, v.exige
FROM (VALUES
  ('2026-01-05'::date, '2026-01-06'::date, false),
  ('2026-01-07'::date, '2026-01-08'::date, true),
  ('2026-01-09'::date, '2026-01-10'::date, false)
) AS v(desde, hasta, exige)
JOIN public.empleados AS e ON e.id = current_setting('test.emp1')::bigint
JOIN public.tipos_falta AS t
  ON t.empresa_id = current_setting('test.demo1')::bigint AND t.codigo = 'ENFERMEDAD';
INSERT INTO public.faltas
  (empleado_id, tipo_falta_id, fecha_desde, fecha_hasta, descuenta_sueldo, exige_certificado)
SELECT e.id, t.id, '2026-01-05'::date, '2026-01-06'::date, t.descuenta_sueldo, false
FROM public.empleados AS e
JOIN public.tipos_falta AS t
  ON t.empresa_id = current_setting('test.demo2')::bigint AND t.codigo = 'ENFERMEDAD'
WHERE e.id = current_setting('test.emp_demo2')::bigint;
SELECT set_config('test.falta1', (SELECT id::text FROM public.faltas
  WHERE empleado_id = current_setting('test.emp1')::bigint AND fecha_desde = '2026-01-05'), true);
SELECT set_config('test.falta_cert', (SELECT id::text FROM public.faltas
  WHERE empleado_id = current_setting('test.emp1')::bigint AND fecha_desde = '2026-01-07'), true);
SELECT set_config('test.falta_estado', (SELECT id::text FROM public.faltas
  WHERE empleado_id = current_setting('test.emp1')::bigint AND fecha_desde = '2026-01-09'), true);
SELECT set_config('test.falta_ajena', (SELECT id::text FROM public.faltas
  WHERE empleado_id = current_setting('test.emp_demo2')::bigint), true);

INSERT INTO private.conexiones_mcp
  (empresa_id, usuario_id, integracion, nombre, tipo, estado, puede_conectar,
   permite_escritura, huella_clave, expira_en, revocado_en)
VALUES
  (current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
   'script', 'Completa feriado justific TK89FJ', 'CLAVE', 'ACTIVA', true, true,
   repeat('a', 64), statement_timestamp() + interval '1 day', NULL),
  (current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
   'script', 'Solo feriado TK89FJ', 'CLAVE', 'ACTIVA', true, true,
   repeat('b', 64), statement_timestamp() + interval '1 day', NULL),
  (current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
   'script', 'Solo faltas TK89FJ', 'CLAVE', 'ACTIVA', true, true,
   repeat('c', 64), statement_timestamp() + interval '1 day', NULL);
SELECT set_config('test.c_ok',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('a', 64)), true);
SELECT set_config('test.c_solo_feriado',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('b', 64)), true);
SELECT set_config('test.c_solo_falta',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('c', 64)), true);

INSERT INTO private.conexion_mcp_permisos (conexion_id, permiso_id)
SELECT v.conexion, p.id
FROM (VALUES
  (current_setting('test.c_ok')::bigint, 'feriados:administrar'),
  (current_setting('test.c_ok')::bigint, 'faltas:justificar'),
  (current_setting('test.c_solo_feriado')::bigint, 'feriados:administrar'),
  (current_setting('test.c_solo_falta')::bigint, 'faltas:justificar')
) AS v(conexion, codigo)
JOIN public.permisos AS p ON p.codigo = v.codigo;

INSERT INTO private.evidencia_sesion_web_mcp
  (conexion_id, empresa_id, usuario_id, sesion_origen_id, tenia_doble_factor,
   factor_id, sesion_origen_aal2)
VALUES
  (current_setting('test.c_ok')::bigint, current_setting('test.demo1')::bigint,
   current_setting('test.rrhh')::uuid, gen_random_uuid(), false, NULL, false),
  (current_setting('test.c_solo_feriado')::bigint, current_setting('test.demo1')::bigint,
   current_setting('test.rrhh')::uuid, gen_random_uuid(), false, NULL, false),
  (current_setting('test.c_solo_falta')::bigint, current_setting('test.demo1')::bigint,
   current_setting('test.rrhh')::uuid, gen_random_uuid(), false, NULL, false);

SELECT set_config('app.usuario_id', current_setting('test.rrhh'), true);
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);

-- La falta de estado invalido ya quedo PENDIENTE_REVISION por la via web.
SELECT private.justificar_falta(current_setting('test.falta_estado')::bigint,
  'Ya presentada TK89FJ');

-- 1. Privilegios: wrappers solo rrhh_app, helper sin EXECUTE, CHECK ampliado.
SELECT ok(
  has_function_privilege('rrhh_app', 'private.preparar_confirmacion_feriado_mcp(bigint, text, text, uuid, bigint, bigint, jsonb, text)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.confirmar_feriado_mcp(bigint, text, text, uuid, bigint, bigint, bigint, jsonb, text)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.justificar_falta_mcp(bigint, text, text, uuid, bigint, text)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'private.preparar_confirmacion_feriado_mcp(bigint, text, text, uuid, bigint, bigint, jsonb, text)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'private.confirmar_feriado_mcp(bigint, text, text, uuid, bigint, bigint, bigint, jsonb, text)', 'EXECUTE')
  AND NOT has_function_privilege('service_role', 'private.justificar_falta_mcp(bigint, text, text, uuid, bigint, text)', 'EXECUTE')
  AND NOT has_function_privilege('rrhh_app', 'private._huella_objetivo_confirmacion_feriado_mcp(bigint, bigint, bigint)', 'EXECUTE')
  AND EXISTS (SELECT 1 FROM pg_constraint AS con
              WHERE con.conname = 'conexion_mcp_confirmaciones_operacion_valida'
                AND pg_get_constraintdef(con.oid) LIKE '%confirmar_feriado%'),
  'TK-89FJ: wrappers solo EXECUTE rrhh_app, helper privado sin EXECUTE y CHECK con confirmar_feriado'
);

-- =====================================================================
-- Preparar feriado: sello, permiso, inactivo, replay y conflicto preparan
-- sin crear la confirmacion publica del feriado.
-- =====================================================================
-- 2. Sin feriados:administrar en la conexion no prepara.
SELECT ok(EXISTS (
  SELECT 1 FROM private.preparar_confirmacion_feriado_mcp(
    current_setting('test.c_solo_falta')::bigint, 'preparar-fer-sin-perm89fj',
    current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.emp1')::bigint, current_setting('test.cal1')::bigint,
    '[{"desde":480,"hasta":720}]'::jsonb, 'Trabajo TK89FJ') AS r
  WHERE r.error = 'AUT-SIN-PERMISO' AND r.confirmacion_id IS NULL AND NOT r.repetida
    AND r.expira_en IS NULL AND r.resumen IS NULL
), 'TK-89FJ: preparar sin feriados:administrar en la conexion se rechaza');

-- 3. Sello invalido.
SELECT ok(EXISTS (
  SELECT 1 FROM private.preparar_confirmacion_feriado_mcp(
    current_setting('test.c_ok')::bigint, 'corta',
    current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.emp1')::bigint, current_setting('test.cal1')::bigint,
    '[{"desde":480,"hasta":720}]'::jsonb, 'Trabajo TK89FJ') AS r
  WHERE r.error = 'MCP-CLAVE-IDEMPOTENCIA-INVALIDA' AND r.confirmacion_id IS NULL
), 'TK-89FJ: preparar con clave corta se rechaza por el sello');

-- 4. Empleado inactivo en la fecha del feriado: huella NULL, generico.
SAVEPOINT sp_prep_inactivo;
SELECT ok(EXISTS (
  SELECT 1 FROM private.preparar_confirmacion_feriado_mcp(
    current_setting('test.c_ok')::bigint, 'preparar-fer-inactivo89fj',
    current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.emp_inactivo')::bigint, current_setting('test.cal1')::bigint,
    '[]'::jsonb, 'Inactivo TK89FJ') AS r
  WHERE r.error = 'MCP-CONFIRMACION-INVALIDA' AND r.confirmacion_id IS NULL
    AND NOT r.repetida AND r.resumen IS NULL
), 'TK-89FJ: preparar con empleado inactivo en la fecha da el generico de confirmacion');
ROLLBACK TO SAVEPOINT sp_prep_inactivo;

SELECT set_config('test.prep1',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.preparar_confirmacion_feriado_mcp(
     current_setting('test.c_ok')::bigint, 'preparar-feriado-principal89fj',
     current_setting('test.huella1'), current_setting('test.corr01')::uuid,
     current_setting('test.emp1')::bigint, current_setting('test.cal1')::bigint,
     '[{"desde":480,"hasta":720}]'::jsonb, 'Trabajó el feriado TK89FJ') AS r), true);
SELECT set_config('test.conf1',
  (SELECT id::text FROM private.conexion_mcp_confirmaciones
   WHERE operacion = 'confirmar_feriado'
     AND (resumen->>'empleadoId')::bigint = current_setting('test.emp1')::bigint
     AND (resumen->>'calendarioId')::bigint = current_setting('test.cal1')::bigint
   ORDER BY id DESC LIMIT 1), true);
-- 5. Preparar crea la PENDIENTE y no crea la confirmacion publica.
SELECT ok(
  (current_setting('test.prep1')::jsonb ->> 'error') IS NULL
  AND (current_setting('test.prep1')::jsonb ->> 'repetida') = 'false'
  AND (current_setting('test.prep1')::jsonb ->> 'confirmacion_id') = current_setting('test.conf1')
  AND EXISTS (
    SELECT 1 FROM private.conexion_mcp_confirmaciones AS c
    WHERE c.id = current_setting('test.conf1')::bigint
      AND c.conexion_id = current_setting('test.c_ok')::bigint
      AND c.usuario_id = current_setting('test.rrhh')::uuid
      AND c.empresa_id = current_setting('test.demo1')::bigint
      AND c.operacion = 'confirmar_feriado'
      AND c.huella_payload = current_setting('test.huella1')
      AND c.huella_objetivo ~ '^[0-9a-f]{64}$'
      AND c.estado = 'PENDIENTE' AND c.operacion_id IS NULL
      AND c.expira_en - c.creada_en = interval '30 minutes'
      AND (c.resumen->>'empleadoId')::bigint = current_setting('test.emp1')::bigint
      AND (c.resumen->>'nombreCompleto') = 'Feriado Uno TK89FJ'
      AND (c.resumen->>'calendarioId')::bigint = current_setting('test.cal1')::bigint
      AND (c.resumen->>'fecha') = '2026-12-25'
      AND (c.resumen->>'nombre') = 'Navidad TK89FJ'
      AND (c.resumen->>'tipo') = 'FERIADO_NACIONAL'
      AND (c.resumen->'tramos') = '[{"desde":480,"hasta":720}]'::jsonb
      AND (c.resumen->>'motivo') = 'Trabajó el feriado TK89FJ'
  )
  AND NOT EXISTS (
    SELECT 1 FROM public.feriado_confirmaciones AS f
    WHERE f.empleado_id = current_setting('test.emp1')::bigint
      AND f.calendario_id = current_setting('test.cal1')::bigint
  ),
  'TK-89FJ: preparar crea la pendiente confirmar_feriado con resumen completo y sin confirmacion publica'
);

SELECT set_config('test.prep1_rep',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.preparar_confirmacion_feriado_mcp(
     current_setting('test.c_ok')::bigint, 'preparar-feriado-principal89fj',
     current_setting('test.huella1'), current_setting('test.corr02')::uuid,
     current_setting('test.emp1')::bigint, current_setting('test.cal1')::bigint,
     '[{"desde":480,"hasta":720}]'::jsonb, 'Trabajó el feriado TK89FJ') AS r), true);
-- 6. Replay de preparar: misma pendiente, sin otra fila ni operacion.
SELECT ok(
  (current_setting('test.prep1_rep')::jsonb ->> 'error') IS NULL
  AND (current_setting('test.prep1_rep')::jsonb ->> 'repetida') = 'true'
  AND (current_setting('test.prep1_rep')::jsonb ->> 'confirmacion_id') = current_setting('test.conf1')
  AND ((current_setting('test.prep1_rep')::jsonb -> 'resumen')
       = (current_setting('test.prep1')::jsonb -> 'resumen'))
  AND (SELECT count(*) FROM private.conexion_mcp_operaciones
       WHERE operacion = 'preparar_confirmar_feriado'
         AND clave_idempotencia = 'preparar-feriado-principal89fj') = 1
  AND (SELECT count(*) FROM private.conexion_mcp_confirmaciones
       WHERE operacion = 'confirmar_feriado'
         AND (resumen->>'empleadoId')::bigint = current_setting('test.emp1')::bigint
         AND (resumen->>'calendarioId')::bigint = current_setting('test.cal1')::bigint) = 1,
  'TK-89FJ: repetir la preparacion devuelve la misma pendiente sin crear otra'
);

-- 7. Conflicto de preparar: misma clave, otra huella (con rollback).
SAVEPOINT sp_prep_conflicto;
SELECT ok(EXISTS (
  SELECT 1 FROM private.preparar_confirmacion_feriado_mcp(
    current_setting('test.c_ok')::bigint, 'preparar-feriado-principal89fj',
    current_setting('test.huella2'), current_setting('test.corr03')::uuid,
    current_setting('test.emp1')::bigint, current_setting('test.cal1')::bigint,
    '[{"desde":480,"hasta":720}]'::jsonb, 'Trabajó el feriado TK89FJ') AS r
  WHERE r.error = 'MCP-IDEMPOTENCIA-CONFLICTO' AND r.confirmacion_id IS NULL
    AND NOT r.repetida
), 'TK-89FJ: preparar con la misma clave y otra huella es conflicto de idempotencia');
ROLLBACK TO SAVEPOINT sp_prep_conflicto;

-- 8. Sin aprobar en la web, ejecutar no consume ni crea la confirmacion.
SAVEPOINT sp_ej_pendiente;
SELECT ok(EXISTS (
  SELECT 1 FROM private.confirmar_feriado_mcp(
    current_setting('test.c_ok')::bigint, 'ejecutar-feriado-principal89fj',
    current_setting('test.huella1'), current_setting('test.corr04')::uuid,
    current_setting('test.conf1')::bigint,
    current_setting('test.emp1')::bigint, current_setting('test.cal1')::bigint,
    '[{"desde":480,"hasta":720}]'::jsonb, 'Trabajó el feriado TK89FJ') AS r
  WHERE r.error = 'MCP-CONFIRMACION-INVALIDA' AND r.id IS NULL AND NOT r.repetida
    AND r.empleado_id IS NULL AND r.calendario_id IS NULL AND r.estado IS NULL
), 'TK-89FJ: ejecutar una confirmacion aun PENDIENTE se rechaza');
ROLLBACK TO SAVEPOINT sp_ej_pendiente;
-- 9. Tras revertir el intento, sigue pendiente y sin negocio.
SELECT is(
  (SELECT estado FROM private.conexion_mcp_confirmaciones
   WHERE id = current_setting('test.conf1')::bigint)::text || '/' ||
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'ejecutar-feriado-principal89fj')::text || '/' ||
  (SELECT count(*) FROM public.feriado_confirmaciones
   WHERE empleado_id = current_setting('test.emp1')::bigint
     AND calendario_id = current_setting('test.cal1')::bigint)::text,
  'PENDIENTE/0/0', 'TK-89FJ: sin aprobacion web no hay consumo, operacion ni confirmacion publica'
);

-- =====================================================================
-- Aprobacion web existente y ejecucion con trabajo.
-- =====================================================================
SELECT set_config('app.usuario_id', current_setting('test.admin'), true);
-- 10. La web lista la pendiente confirmar_feriado.
SELECT ok(EXISTS (
  SELECT 1 FROM private.listar_confirmaciones_mcp_pendientes() AS l
  WHERE l.id = current_setting('test.conf1')::bigint
    AND l.operacion = 'confirmar_feriado' AND l.estado = 'PENDIENTE'
    AND l.solicitante = 'Bruno Ríos'
    AND (l.resumen->>'nombre') = 'Navidad TK89FJ'
), 'TK-89FJ: la web lista la confirmacion de feriado pendiente para aprobarla');
-- 11. El ADMIN de la empresa la aprueba por la via web existente.
SELECT is(
  private.confirmar_confirmacion_mcp(current_setting('test.conf1')::bigint),
  NULL, 'TK-89FJ: el ADMIN confirma la preparacion de feriado desde la web'
);
-- 12. La fila queda CONFIRMADA con quien aprobo.
SELECT is(
  (SELECT c.estado::text || '/' || (c.confirmada_por = current_setting('test.admin')::uuid)::text
   FROM private.conexion_mcp_confirmaciones AS c
   WHERE c.id = current_setting('test.conf1')::bigint),
  'CONFIRMADA/true', 'TK-89FJ: la confirmacion de feriado queda CONFIRMADA por el ADMIN'
);
SELECT set_config('app.usuario_id', current_setting('test.rrhh'), true);

-- 13. Ejecutar con otra huella de payload no consume (rollback del intento).
SAVEPOINT sp_ej_payload;
SELECT ok(EXISTS (
  SELECT 1 FROM private.confirmar_feriado_mcp(
    current_setting('test.c_ok')::bigint, 'ejecutar-feriado-principal89fj',
    current_setting('test.huella2'), current_setting('test.corr05')::uuid,
    current_setting('test.conf1')::bigint,
    current_setting('test.emp1')::bigint, current_setting('test.cal1')::bigint,
    '[{"desde":480,"hasta":720}]'::jsonb, 'Trabajó el feriado TK89FJ') AS r
  WHERE r.error = 'MCP-CONFIRMACION-INVALIDA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89FJ: ejecutar con otra huella que la preparada se rechaza');
ROLLBACK TO SAVEPOINT sp_ej_payload;

SELECT set_config('test.ej1',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.confirmar_feriado_mcp(
     current_setting('test.c_ok')::bigint, 'ejecutar-feriado-principal89fj',
     current_setting('test.huella1'), current_setting('test.corr06')::uuid,
     current_setting('test.conf1')::bigint,
     current_setting('test.emp1')::bigint, current_setting('test.cal1')::bigint,
     '[{"desde":480,"hasta":720}]'::jsonb, 'Trabajó el feriado TK89FJ') AS r), true);
SELECT set_config('test.pub1',
  (SELECT id::text FROM public.feriado_confirmaciones
   WHERE empleado_id = current_setting('test.emp1')::bigint
     AND calendario_id = current_setting('test.cal1')::bigint), true);
-- 14. Ejecutar crea la confirmacion publica con trabajo y devuelve su id.
SELECT ok(
  (current_setting('test.ej1')::jsonb ->> 'error') IS NULL
  AND (current_setting('test.ej1')::jsonb ->> 'repetida') = 'false'
  AND (current_setting('test.ej1')::jsonb ->> 'id') = current_setting('test.pub1')
  AND (current_setting('test.ej1')::jsonb ->> 'empleado_id') = current_setting('test.emp1')
  AND (current_setting('test.ej1')::jsonb ->> 'calendario_id') = current_setting('test.cal1')
  AND (current_setting('test.ej1')::jsonb ->> 'estado') = 'CONFIRMADA_CON_TRABAJO'
  AND current_setting('test.pub1') IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM public.feriado_confirmacion_tramos AS t
    WHERE t.confirmacion_id = current_setting('test.pub1')::bigint
      AND t.desde = 480 AND t.hasta = 720
  ),
  'TK-89FJ: ejecutar devuelve la confirmacion publica exacta, CON trabajo y con el tramo guardado'
);
-- 15. La ejecucion consume la pendiente y enlaza ejecutar_confirmar_feriado.
SELECT ok(EXISTS (
  SELECT 1 FROM private.conexion_mcp_confirmaciones AS c
  JOIN private.conexion_mcp_operaciones AS o
    ON o.id = c.operacion_id AND o.operacion = 'ejecutar_confirmar_feriado'
   AND o.clave_idempotencia = 'ejecutar-feriado-principal89fj'
   AND o.resultado_id = current_setting('test.pub1')::bigint
  WHERE c.id = current_setting('test.conf1')::bigint
    AND c.estado = 'CONSUMIDA' AND c.consumida_en IS NOT NULL
), 'TK-89FJ: ejecutar consume la pendiente y enlaza la operacion ejecutar_confirmar_feriado');

SELECT set_config('test.ej1_rep',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.confirmar_feriado_mcp(
     current_setting('test.c_ok')::bigint, 'ejecutar-feriado-principal89fj',
     current_setting('test.huella1'), current_setting('test.corr07')::uuid,
     current_setting('test.conf1')::bigint,
     current_setting('test.emp1')::bigint, current_setting('test.cal1')::bigint,
     '[{"desde":480,"hasta":720}]'::jsonb, 'Trabajó el feriado TK89FJ') AS r), true);
-- 16. Replay de ejecutar: mismo resultado sin reconsumir ni re-ejecutar.
SELECT ok(
  (current_setting('test.ej1_rep')::jsonb ->> 'error') IS NULL
  AND (current_setting('test.ej1_rep')::jsonb ->> 'repetida') = 'true'
  AND (current_setting('test.ej1_rep')::jsonb ->> 'id') = current_setting('test.pub1')
  AND (current_setting('test.ej1_rep')::jsonb ->> 'empleado_id') = current_setting('test.emp1')
  AND (current_setting('test.ej1_rep')::jsonb ->> 'calendario_id') = current_setting('test.cal1')
  AND (current_setting('test.ej1_rep')::jsonb ->> 'estado') = 'CONFIRMADA_CON_TRABAJO'
  AND (SELECT count(*) FROM private.conexion_mcp_operaciones
       WHERE clave_idempotencia = 'ejecutar-feriado-principal89fj') = 1
  AND (SELECT count(*) FROM public.feriado_confirmaciones
       WHERE empleado_id = current_setting('test.emp1')::bigint
         AND calendario_id = current_setting('test.cal1')::bigint) = 1,
  'TK-89FJ: repetir clave y huella al ejecutar devuelve el resultado sin reconsumir'
);

-- 17. Conflicto de ejecutar: misma clave, otra huella (con rollback).
SAVEPOINT sp_ej_conflicto;
SELECT ok(EXISTS (
  SELECT 1 FROM private.confirmar_feriado_mcp(
    current_setting('test.c_ok')::bigint, 'ejecutar-feriado-principal89fj',
    current_setting('test.huella2'), current_setting('test.corr08')::uuid,
    current_setting('test.conf1')::bigint,
    current_setting('test.emp1')::bigint, current_setting('test.cal1')::bigint,
    '[{"desde":480,"hasta":720}]'::jsonb, 'Trabajó el feriado TK89FJ') AS r
  WHERE r.error = 'MCP-IDEMPOTENCIA-CONFLICTO' AND r.id IS NULL AND NOT r.repetida
), 'TK-89FJ: ejecutar con la misma clave y otra huella es conflicto de idempotencia');
ROLLBACK TO SAVEPOINT sp_ej_conflicto;

-- 18. Otra clave sobre la confirmacion ya consumida no re-ejecuta.
SAVEPOINT sp_ej_otra_clave;
SELECT ok(EXISTS (
  SELECT 1 FROM private.confirmar_feriado_mcp(
    current_setting('test.c_ok')::bigint, 'ejecutar-feriado-otra89fj',
    current_setting('test.huella1'), current_setting('test.corr09')::uuid,
    current_setting('test.conf1')::bigint,
    current_setting('test.emp1')::bigint, current_setting('test.cal1')::bigint,
    '[{"desde":480,"hasta":720}]'::jsonb, 'Trabajó el feriado TK89FJ') AS r
  WHERE r.error = 'MCP-CONFIRMACION-INVALIDA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89FJ: otra clave sobre la confirmacion consumida se rechaza');
ROLLBACK TO SAVEPOINT sp_ej_otra_clave;

-- 19. Sin tramos: el estado derivado es SIN trabajo.
SELECT pg_catalog.to_jsonb(r) FROM private.preparar_confirmacion_feriado_mcp(
  current_setting('test.c_ok')::bigint, 'preparar-feriado-sin-trabajo89fj',
  current_setting('test.huella1'), current_setting('test.corr10')::uuid,
  current_setting('test.emp1')::bigint, current_setting('test.cal_sin')::bigint,
  '[]'::jsonb, 'No trabajó el feriado TK89FJ') AS r;
SELECT set_config('test.conf_sin',
  (SELECT id::text FROM private.conexion_mcp_confirmaciones
   WHERE operacion = 'confirmar_feriado'
     AND (resumen->>'calendarioId')::bigint = current_setting('test.cal_sin')::bigint
   ORDER BY id DESC LIMIT 1), true);
SELECT private.confirmar_confirmacion_mcp(current_setting('test.conf_sin')::bigint);
SELECT set_config('test.ej_sin',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.confirmar_feriado_mcp(
     current_setting('test.c_ok')::bigint, 'ejecutar-feriado-sin-trabajo89fj',
     current_setting('test.huella1'), current_setting('test.corr11')::uuid,
     current_setting('test.conf_sin')::bigint,
     current_setting('test.emp1')::bigint, current_setting('test.cal_sin')::bigint,
     '[]'::jsonb, 'No trabajó el feriado TK89FJ') AS r), true);
SELECT ok(
  (current_setting('test.ej_sin')::jsonb ->> 'error') IS NULL
  AND (current_setting('test.ej_sin')::jsonb ->> 'estado') = 'CONFIRMADA_SIN_TRABAJO'
  AND (current_setting('test.ej_sin')::jsonb ->> 'empleado_id') = current_setting('test.emp1')
  AND (current_setting('test.ej_sin')::jsonb ->> 'calendario_id') = current_setting('test.cal_sin')
  AND EXISTS (
    SELECT 1 FROM public.feriado_confirmaciones AS f
    WHERE f.id = (current_setting('test.ej_sin')::jsonb ->> 'id')::bigint
      AND NOT EXISTS (
        SELECT 1 FROM public.feriado_confirmacion_tramos AS t
        WHERE t.confirmacion_id = f.id
      )
  ),
  'TK-89FJ: ejecutar sin tramos devuelve CONFIRMADA_SIN_TRABAJO y guarda la confirmacion vacia'
);

-- =====================================================================
-- Objetivo cambiado, vencida y rechazada: ejecutar no toca el negocio.
-- =====================================================================
SELECT pg_catalog.to_jsonb(r) FROM private.preparar_confirmacion_feriado_mcp(
  current_setting('test.c_ok')::bigint, 'preparar-feriado-objetivo89fj',
  current_setting('test.huella1'), current_setting('test.corr12')::uuid,
  current_setting('test.emp2')::bigint, current_setting('test.cal_obj')::bigint,
  '[{"desde":480,"hasta":720}]'::jsonb, 'Trabajo objetivo TK89FJ') AS r;
SELECT set_config('test.conf_obj',
  (SELECT id::text FROM private.conexion_mcp_confirmaciones
   WHERE operacion = 'confirmar_feriado'
     AND (resumen->>'calendarioId')::bigint = current_setting('test.cal_obj')::bigint
   ORDER BY id DESC LIMIT 1), true);
SELECT private.confirmar_confirmacion_mcp(current_setting('test.conf_obj')::bigint);
UPDATE public.calendario_empresa
   SET nombre = 'Feriado objetivo cambiado TK89FJ'
 WHERE id = current_setting('test.cal_obj')::bigint;
SAVEPOINT sp_ej_objetivo;
-- 20. Objetivo cambiado entre la aprobacion y la ejecucion.
SELECT ok(EXISTS (
  SELECT 1 FROM private.confirmar_feriado_mcp(
    current_setting('test.c_ok')::bigint, 'ejecutar-feriado-objetivo89fj',
    current_setting('test.huella1'), current_setting('test.corr13')::uuid,
    current_setting('test.conf_obj')::bigint,
    current_setting('test.emp2')::bigint, current_setting('test.cal_obj')::bigint,
    '[{"desde":480,"hasta":720}]'::jsonb, 'Trabajo objetivo TK89FJ') AS r
  WHERE r.error = 'MCP-CONFIRMACION-INVALIDA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89FJ: ejecutar con el objetivo cambiado se rechaza sin consumir');
ROLLBACK TO SAVEPOINT sp_ej_objetivo;
-- 21. Tras revertir, sigue confirmada y sin confirmacion publica.
SELECT is(
  (SELECT estado FROM private.conexion_mcp_confirmaciones
   WHERE id = current_setting('test.conf_obj')::bigint)::text || '/' ||
  (SELECT count(*) FROM public.feriado_confirmaciones
   WHERE empleado_id = current_setting('test.emp2')::bigint
     AND calendario_id = current_setting('test.cal_obj')::bigint)::text,
  'CONFIRMADA/0', 'TK-89FJ: con el objetivo cambiado no hubo consumo ni confirmacion publica'
);

SELECT pg_catalog.to_jsonb(r) FROM private.preparar_confirmacion_feriado_mcp(
  current_setting('test.c_ok')::bigint, 'preparar-feriado-vencida89fj',
  current_setting('test.huella1'), current_setting('test.corr14')::uuid,
  current_setting('test.emp2')::bigint, current_setting('test.cal_exp')::bigint,
  '[]'::jsonb, 'Vencida TK89FJ') AS r;
SELECT set_config('test.conf_exp',
  (SELECT id::text FROM private.conexion_mcp_confirmaciones
   WHERE operacion = 'confirmar_feriado'
     AND (resumen->>'calendarioId')::bigint = current_setting('test.cal_exp')::bigint
   ORDER BY id DESC LIMIT 1), true);
SELECT private.confirmar_confirmacion_mcp(current_setting('test.conf_exp')::bigint);
UPDATE private.conexion_mcp_confirmaciones
   SET expira_en = statement_timestamp() - interval '1 minute'
 WHERE id = current_setting('test.conf_exp')::bigint;
SAVEPOINT sp_ej_vencida;
-- 22. Ejecutar una confirmada vencida no consume ni confirma.
SELECT ok(EXISTS (
  SELECT 1 FROM private.confirmar_feriado_mcp(
    current_setting('test.c_ok')::bigint, 'ejecutar-feriado-vencida89fj',
    current_setting('test.huella1'), current_setting('test.corr15')::uuid,
    current_setting('test.conf_exp')::bigint,
    current_setting('test.emp2')::bigint, current_setting('test.cal_exp')::bigint,
    '[]'::jsonb, 'Vencida TK89FJ') AS r
  WHERE r.error = 'MCP-CONFIRMACION-INVALIDA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89FJ: ejecutar una confirmacion vencida se rechaza');
ROLLBACK TO SAVEPOINT sp_ej_vencida;
-- 23. La vencida no se consume, no aparece en la web y no hay negocio.
SELECT is(
  (SELECT estado FROM private.conexion_mcp_confirmaciones
   WHERE id = current_setting('test.conf_exp')::bigint)::text || '/' ||
  (SELECT count(*) FROM private.listar_confirmaciones_mcp_pendientes() AS l
   WHERE l.id = current_setting('test.conf_exp')::bigint)::text || '/' ||
  (SELECT count(*) FROM public.feriado_confirmaciones
   WHERE empleado_id = current_setting('test.emp2')::bigint
     AND calendario_id = current_setting('test.cal_exp')::bigint)::text,
  'CONFIRMADA/0/0', 'TK-89FJ: la vencida no se consume, sale del listado y no confirma en publico'
);

SELECT pg_catalog.to_jsonb(r) FROM private.preparar_confirmacion_feriado_mcp(
  current_setting('test.c_ok')::bigint, 'preparar-feriado-rechazada89fj',
  current_setting('test.huella1'), current_setting('test.corr16')::uuid,
  current_setting('test.emp2')::bigint, current_setting('test.cal_rech')::bigint,
  '[]'::jsonb, 'Rechazada TK89FJ') AS r;
SELECT set_config('test.conf_rech',
  (SELECT id::text FROM private.conexion_mcp_confirmaciones
   WHERE operacion = 'confirmar_feriado'
     AND (resumen->>'calendarioId')::bigint = current_setting('test.cal_rech')::bigint
   ORDER BY id DESC LIMIT 1), true);
SELECT private.rechazar_confirmacion_mcp(current_setting('test.conf_rech')::bigint);
SAVEPOINT sp_ej_rechazada;
-- 24. Ejecutar una rechazada en la web no consume ni confirma.
SELECT ok(EXISTS (
  SELECT 1 FROM private.confirmar_feriado_mcp(
    current_setting('test.c_ok')::bigint, 'ejecutar-feriado-rechazada89fj',
    current_setting('test.huella1'), current_setting('test.corr17')::uuid,
    current_setting('test.conf_rech')::bigint,
    current_setting('test.emp2')::bigint, current_setting('test.cal_rech')::bigint,
    '[]'::jsonb, 'Rechazada TK89FJ') AS r
  WHERE r.error = 'MCP-CONFIRMACION-INVALIDA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89FJ: ejecutar una confirmacion rechazada en la web se rechaza');
ROLLBACK TO SAVEPOINT sp_ej_rechazada;
-- 25. La rechazada queda intacta y sin confirmacion publica.
SELECT is(
  (SELECT estado FROM private.conexion_mcp_confirmaciones
   WHERE id = current_setting('test.conf_rech')::bigint)::text || '/' ||
  (SELECT count(*) FROM public.feriado_confirmaciones
   WHERE empleado_id = current_setting('test.emp2')::bigint
     AND calendario_id = current_setting('test.cal_rech')::bigint)::text,
  'RECHAZADA/0', 'TK-89FJ: la rechazada no se consume ni crea confirmacion publica'
);

-- =====================================================================
-- Negocio de feriado: desde TK-103 un dia no laborable tambien se confirma.
-- =====================================================================
SELECT pg_catalog.to_jsonb(r) FROM private.preparar_confirmacion_feriado_mcp(
  current_setting('test.c_ok')::bigint, 'preparar-feriado-tipo89fj',
  current_setting('test.huella1'), current_setting('test.corr18')::uuid,
  current_setting('test.emp1')::bigint, current_setting('test.cal_nolab')::bigint,
  '[{"desde":480,"hasta":720}]'::jsonb, 'Tipo TK89FJ') AS r;
SELECT set_config('test.conf_tipo',
  (SELECT id::text FROM private.conexion_mcp_confirmaciones
   WHERE operacion = 'confirmar_feriado'
     AND (resumen->>'calendarioId')::bigint = current_setting('test.cal_nolab')::bigint
   ORDER BY id DESC LIMIT 1), true);
SELECT private.confirmar_confirmacion_mcp(current_setting('test.conf_tipo')::bigint);
SAVEPOINT sp_ej_tipo;
-- 26. El negocio acepta confirmar tramos en un dia no laborable (TK-103).
SELECT ok(EXISTS (
  SELECT 1 FROM private.confirmar_feriado_mcp(
    current_setting('test.c_ok')::bigint, 'ejecutar-feriado-tipo89fj',
    current_setting('test.huella1'), current_setting('test.corr19')::uuid,
    current_setting('test.conf_tipo')::bigint,
    current_setting('test.emp1')::bigint, current_setting('test.cal_nolab')::bigint,
    '[{"desde":480,"hasta":720}]'::jsonb, 'Tipo TK89FJ') AS r
  WHERE r.error IS NULL AND r.id IS NOT NULL AND NOT r.repetida
    AND r.estado = 'CONFIRMADA_CON_TRABAJO'
), 'TK-103: el negocio tambien confirma tramos en un dia no laborable');
ROLLBACK TO SAVEPOINT sp_ej_tipo;
-- 27. Al revertir el intento, el consumo tambien se revierte.
SELECT is(
  (SELECT estado FROM private.conexion_mcp_confirmaciones
   WHERE id = current_setting('test.conf_tipo')::bigint)::text || '/' ||
  (SELECT count(*) FROM public.feriado_confirmaciones
   WHERE empleado_id = current_setting('test.emp1')::bigint
     AND calendario_id = current_setting('test.cal_nolab')::bigint)::text || '/' ||
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'ejecutar-feriado-tipo89fj')::text,
  'CONFIRMADA/0/0', 'TK-89FJ: tras revertir el intento no quedan consumo, operacion ni publico'
);

-- =====================================================================
-- Justificar por MCP: solo texto y solo cuando no exige certificado.
-- =====================================================================
SELECT set_config('test.jus1',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.justificar_falta_mcp(
     current_setting('test.c_ok')::bigint, 'justificar-falta-ok89fj',
     current_setting('test.huella1'), current_setting('test.corr20')::uuid,
     current_setting('test.falta1')::bigint, 'Justificación texto TK89FJ') AS r), true);
-- 28. Justificar sin certificado guarda el texto y pasa a revision.
SELECT ok(
  (current_setting('test.jus1')::jsonb ->> 'error') IS NULL
  AND (current_setting('test.jus1')::jsonb ->> 'repetida') = 'false'
  AND (current_setting('test.jus1')::jsonb ->> 'id') = current_setting('test.falta1')
  AND (current_setting('test.jus1')::jsonb ->> 'empleado_id') = current_setting('test.emp1')
  AND (current_setting('test.jus1')::jsonb ->> 'estado') = 'PENDIENTE_REVISION'
  AND EXISTS (
    SELECT 1 FROM public.faltas AS f
    WHERE f.id = current_setting('test.falta1')::bigint
      AND f.estado_justificacion::text = 'PENDIENTE_REVISION'
      AND f.justificacion = 'Justificación texto TK89FJ'
  )
  AND NOT EXISTS (
    SELECT 1 FROM public.falta_adjuntos AS a
    WHERE a.falta_id = current_setting('test.falta1')::bigint
  ),
  'TK-89FJ: justificar sin certificado queda PENDIENTE_REVISION con el texto y sin adjunto'
);

SELECT set_config('test.jus1_rep',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.justificar_falta_mcp(
     current_setting('test.c_ok')::bigint, 'justificar-falta-ok89fj',
     current_setting('test.huella1'), current_setting('test.corr21')::uuid,
     current_setting('test.falta1')::bigint, 'Justificación texto TK89FJ') AS r), true);
-- 29. Replay de justificar: mismo resultado sin re-ejecutar el negocio.
SELECT ok(
  (current_setting('test.jus1_rep')::jsonb ->> 'error') IS NULL
  AND (current_setting('test.jus1_rep')::jsonb ->> 'repetida') = 'true'
  AND (current_setting('test.jus1_rep')::jsonb ->> 'id') = current_setting('test.falta1')
  AND (current_setting('test.jus1_rep')::jsonb ->> 'empleado_id') = current_setting('test.emp1')
  AND (current_setting('test.jus1_rep')::jsonb ->> 'estado') = 'PENDIENTE_REVISION'
  AND (SELECT count(*) FROM private.conexion_mcp_operaciones
       WHERE operacion = 'justificar_falta'
         AND clave_idempotencia = 'justificar-falta-ok89fj') = 1
  AND (SELECT justificacion FROM public.faltas
       WHERE id = current_setting('test.falta1')::bigint) = 'Justificación texto TK89FJ',
  'TK-89FJ: repetir clave y huella al justificar devuelve el resultado sin re-ejecutar'
);

-- 30. Con certificado exigido, MCP solo-texto rechaza sin negocio.
SAVEPOINT sp_jus_cert;
SELECT ok(EXISTS (
  SELECT 1 FROM private.justificar_falta_mcp(
    current_setting('test.c_ok')::bigint, 'justificar-falta-cert89fj',
    current_setting('test.huella1'), current_setting('test.corr22')::uuid,
    current_setting('test.falta_cert')::bigint, 'Solo texto TK89FJ') AS r
  WHERE r.error = 'MCP-CERTIFICADO-REQUERIDO' AND r.id IS NULL AND NOT r.repetida
    AND r.empleado_id IS NULL AND r.estado IS NULL
), 'TK-89FJ: justificar una falta que exige certificado por MCP se rechaza MCP-CERTIFICADO-REQUERIDO');
ROLLBACK TO SAVEPOINT sp_jus_cert;
-- 31. Sin cambio tras revertir el reclamo: estado, texto y operaciones.
SELECT is(
  (SELECT f.estado_justificacion::text || '/' || coalesce(f.justificacion, '<null>')
   FROM public.faltas AS f
   WHERE f.id = current_setting('test.falta_cert')::bigint)::text || '/' ||
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'justificar-falta-cert89fj')::text,
  'SIN_JUSTIFICAR/<null>/0', 'TK-89FJ: el rechazo por certificado no modifica la falta ni deja operacion'
);

-- 32. Falta ajena (otra empresa): fuera de alcance, sin negocio.
SAVEPOINT sp_jus_ajena;
SELECT ok(EXISTS (
  SELECT 1 FROM private.justificar_falta_mcp(
    current_setting('test.c_ok')::bigint, 'justificar-falta-ajena89fj',
    current_setting('test.huella1'), current_setting('test.corr23')::uuid,
    current_setting('test.falta_ajena')::bigint, 'Ajena TK89FJ') AS r
  WHERE r.error = 'AUT-FUERA-DE-ALCANCE' AND r.id IS NULL AND NOT r.repetida
), 'TK-89FJ: justificar una falta de otra empresa se rechaza AUT-FUERA-DE-ALCANCE');
ROLLBACK TO SAVEPOINT sp_jus_ajena;
-- 33. La ajena no cambia tras revertir el intento.
SELECT is(
  (SELECT estado_justificacion::text FROM public.faltas
   WHERE id = current_setting('test.falta_ajena')::bigint)::text || '/' ||
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'justificar-falta-ajena89fj')::text,
  'SIN_JUSTIFICAR/0', 'TK-89FJ: la falta ajena no se modifica ni deja operacion tras revertir'
);

-- 34. Sin faltas:justificar en la conexion no justifica.
SELECT ok(EXISTS (
  SELECT 1 FROM private.justificar_falta_mcp(
    current_setting('test.c_solo_feriado')::bigint, 'justificar-falta-permiso89fj',
    current_setting('test.huella1'), current_setting('test.corr24')::uuid,
    current_setting('test.falta_estado')::bigint, 'Sin permiso TK89FJ') AS r
  WHERE r.error = 'AUT-SIN-PERMISO' AND r.id IS NULL AND NOT r.repetida
), 'TK-89FJ: justificar sin faltas:justificar en la conexion se rechaza');

-- 35. Estado no justiciable: el negocio devuelve su codigo.
SAVEPOINT sp_jus_estado;
SELECT ok(EXISTS (
  SELECT 1 FROM private.justificar_falta_mcp(
    current_setting('test.c_ok')::bigint, 'justificar-falta-estado89fj',
    current_setting('test.huella1'), current_setting('test.corr25')::uuid,
    current_setting('test.falta_estado')::bigint, 'Otro texto TK89FJ') AS r
  WHERE r.error = 'FAL-TRANSICION-INVALIDA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89FJ: justificar una falta ya pendiente devuelve FAL-TRANSICION-INVALIDA del negocio');
ROLLBACK TO SAVEPOINT sp_jus_estado;
-- 36. Sin cambio tras revertir el intento por estado invalido.
SELECT is(
  (SELECT estado_justificacion::text || '/' || justificacion FROM public.faltas
   WHERE id = current_setting('test.falta_estado')::bigint)::text || '/' ||
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'justificar-falta-estado89fj')::text,
  'PENDIENTE_REVISION/Ya presentada TK89FJ/0',
  'TK-89FJ: el estado invalido conserva texto y estado y no deja operacion tras revertir'
);

SELECT * FROM finish();
ROLLBACK;
