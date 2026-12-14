BEGIN;
SELECT plan(80);

-- TK-89: flujo humano web obligatorio de confirmaciones MCP. El modelo
-- prepara sin ejecutar negocio (preparar_*), un RRHH/ADMIN de la misma
-- empresa aprueba o rechaza desde la web (listar/confirmar/rechazar) y
-- recien entonces MCP ejecuta (registrar_baja_mcp,
-- registrar_sancion_mcp, anular_sancion_mcp) consumiendo la
-- confirmacion por id, sin ningun token secreto. Cada preparar y cada
-- ejecutar reclama su operacion idempotente en la misma transaccion,
-- completa su resultado minimal y audita OK/REPETIDA; el llamador
-- revierte ante cualquier error (aca SAVEPOINT/ROLLBACK TO SAVEPOINT),
-- lo que tambien revierte el consumo ya hecho en el intento. La huella
-- de objetivo se recalcula desde la DB al ejecutar: si el objetivo
-- cambio entre la preparacion y la ejecucion, no hay negocio.

SELECT set_config('test.demo1',
  (SELECT id::text FROM public.empresas WHERE nombre = 'RRHH Demo S.A.'), true);
SELECT set_config('test.demo2',
  (SELECT id::text FROM public.empresas WHERE nombre = 'Segunda Demo S.A.'), true);
SELECT set_config('test.admin', '00000000-0000-4000-8000-000000000101', true);
SELECT set_config('test.rrhh', '00000000-0000-4000-8000-000000000102', true);
SELECT set_config('test.empleado', '00000000-0000-4000-8000-000000000105', true);
SELECT set_config('test.admin2', '00000000-0000-4000-8000-000000000106', true);
SELECT set_config('test.huella1', repeat('ab', 32), true);
SELECT set_config('test.huella2', repeat('cd', 32), true);
SELECT set_config('test.corr_inv', 'd8900000-0001-4000-8000-000000000099', true);
SELECT set_config('test.corr01', 'd8900000-0001-4000-8000-000000000001', true);
SELECT set_config('test.corr02', 'd8900000-0001-4000-8000-000000000002', true);
SELECT set_config('test.corr03', 'd8900000-0001-4000-8000-000000000003', true);
SELECT set_config('test.corr04', 'd8900000-0001-4000-8000-000000000004', true);
SELECT set_config('test.corr05', 'd8900000-0001-4000-8000-000000000005', true);
SELECT set_config('test.corr06', 'd8900000-0001-4000-8000-000000000006', true);
SELECT set_config('test.corr07', 'd8900000-0001-4000-8000-000000000007', true);
SELECT set_config('test.corr08', 'd8900000-0001-4000-8000-000000000008', true);
SELECT set_config('test.corr09', 'd8900000-0001-4000-8000-000000000009', true);
SELECT set_config('test.corr10', 'd8900000-0001-4000-8000-000000000010', true);
SELECT set_config('test.corr11', 'd8900000-0001-4000-8000-000000000011', true);
SELECT set_config('test.corr12', 'd8900000-0001-4000-8000-000000000012', true);
SELECT set_config('test.corr13', 'd8900000-0001-4000-8000-000000000013', true);
SELECT set_config('test.corr14', 'd8900000-0001-4000-8000-000000000014', true);
SELECT set_config('test.corr15', 'd8900000-0001-4000-8000-000000000015', true);
SELECT set_config('test.corr16', 'd8900000-0001-4000-8000-000000000016', true);
SELECT set_config('test.corr17', 'd8900000-0001-4000-8000-000000000017', true);
SELECT set_config('test.corr18', 'd8900000-0001-4000-8000-000000000018', true);
SELECT set_config('test.corr19', 'd8900000-0001-4000-8000-000000000019', true);
SELECT set_config('test.corr20', 'd8900000-0001-4000-8000-000000000020', true);
SELECT set_config('test.corr21', 'd8900000-0001-4000-8000-000000000021', true);
SELECT set_config('test.corr22', 'd8900000-0001-4000-8000-000000000022', true);
SELECT set_config('test.corr23', 'd8900000-0001-4000-8000-000000000023', true);
SELECT set_config('test.corr24', 'd8900000-0001-4000-8000-000000000024', true);
SELECT set_config('test.corr25', 'd8900000-0001-4000-8000-000000000025', true);
SELECT set_config('test.corr26', 'd8900000-0001-4000-8000-000000000026', true);
SELECT set_config('test.corr27', 'd8900000-0001-4000-8000-000000000027', true);
SELECT set_config('test.corr28', 'd8900000-0001-4000-8000-000000000028', true);
SELECT set_config('test.corr29', 'd8900000-0001-4000-8000-000000000029', true);
SELECT set_config('test.factor_roto', '22222222-2222-4222-8222-222222222222', true);

-- El mismo RRHH titular tiene membresia en demo2, para aislar el
-- rechazo por empresa exacta del de usuario cruzado al aprobar.
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT current_setting('test.demo2')::bigint, current_setting('test.rrhh')::uuid,
       p.id, true, 'ACTIVA'
FROM public.perfiles AS p
WHERE p.codigo = 'RRHH'
ON CONFLICT (empresa_id, usuario_id) DO UPDATE
  SET perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'ACTIVA';

-- Fixture: unidad, categoria, niveles y legajos de demo1.
INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre)
VALUES (current_setting('test.demo1')::bigint, 'TK89CU1', 'Unidad TK89');
INSERT INTO public.categorias (empresa_id, codigo, nombre, modalidad)
VALUES (current_setting('test.demo1')::bigint, 'TK89CC1', 'Categoria TK89', 'MENSUAL');
INSERT INTO public.niveles_sancion
  (empresa_id, codigo, nombre, peso_riesgo, vigencia_meses, activo)
VALUES (current_setting('test.demo1')::bigint, 'TK89N1', 'Nivel uno TK89', 2, 6, true),
       (current_setting('test.demo1')::bigint, 'TK89N2', 'Nivel dos TK89', 3, 6, true);
SELECT set_config('test.unidad1',
  (SELECT id::text FROM public.unidades_negocio WHERE codigo = 'TK89CU1'), true);
SELECT set_config('test.cat1',
  (SELECT id::text FROM public.categorias WHERE codigo = 'TK89CC1'), true);
SELECT set_config('test.nivel1',
  (SELECT id::text FROM public.niveles_sancion WHERE codigo = 'TK89N1'), true);
SELECT set_config('test.nivel2',
  (SELECT id::text FROM public.niveles_sancion WHERE codigo = 'TK89N2'), true);
SELECT set_config('test.forma_pago',
  (SELECT id::text FROM public.formas_pago
   WHERE empresa_id = current_setting('test.demo1')::bigint ORDER BY id LIMIT 1), true);

INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT v.dni, v.nombres, v.apellido, '2020-01-01', current_setting('test.forma_pago')::bigint
FROM (VALUES
  ('99189201', 'Baja Uno', 'TK89'),
  ('99189202', 'Baja Dos', 'TK89'),
  ('99189203', 'Sancion Uno', 'TK89'),
  ('99189204', 'Sancion Dos', 'TK89')
) AS v(dni, nombres, apellido);
SELECT set_config('test.emp_baja1',
  (SELECT id::text FROM public.empleados WHERE dni = '99189201'), true);
SELECT set_config('test.emp_baja2',
  (SELECT id::text FROM public.empleados WHERE dni = '99189202'), true);
SELECT set_config('test.emp_sanc1',
  (SELECT id::text FROM public.empleados WHERE dni = '99189203'), true);
SELECT set_config('test.emp_sanc2',
  (SELECT id::text FROM public.empleados WHERE dni = '99189204'), true);
INSERT INTO public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
VALUES (current_setting('test.emp_baja1')::bigint, current_setting('test.unidad1')::bigint, '2020-01-01'),
       (current_setting('test.emp_baja2')::bigint, current_setting('test.unidad1')::bigint, '2020-01-01');
INSERT INTO public.empleado_categorias (empleado_id, categoria_id, vigente_desde)
VALUES (current_setting('test.emp_baja1')::bigint, current_setting('test.cat1')::bigint, '2020-01-01'),
       (current_setting('test.emp_baja2')::bigint, current_setting('test.cat1')::bigint, '2020-01-01');

INSERT INTO public.sanciones
  (empleado_id, nivel_sancion_id, fecha_hecho, fecha_aplicacion, titulo,
   descripcion, vencimiento_en, impuesta_por)
VALUES (current_setting('test.emp_sanc1')::bigint, current_setting('test.nivel1')::bigint,
        '2024-01-10', '2024-01-15', 'Anulable TK89', 'Descripcion anulable TK89',
        '2024-07-15', current_setting('test.rrhh')::uuid),
       (current_setting('test.emp_sanc2')::bigint, current_setting('test.nivel1')::bigint,
        '2024-01-10', '2024-01-15', 'Anulable objetivo TK89', 'Descripcion objetivo TK89',
        '2024-07-15', current_setting('test.rrhh')::uuid);
SELECT set_config('test.san1',
  (SELECT id::text FROM public.sanciones WHERE titulo = 'Anulable TK89'), true);
SELECT set_config('test.san2',
  (SELECT id::text FROM public.sanciones WHERE titulo = 'Anulable objetivo TK89'), true);

-- Conexiones: completa RRHH, solo sanciones, solo personal, sin
-- escritura, revocada, evidencia 2FA rota, del ADMIN y de demo2.
INSERT INTO private.conexiones_mcp
  (empresa_id, usuario_id, integracion, nombre, tipo, estado, puede_conectar,
   permite_escritura, huella_clave, expira_en, revocado_en)
VALUES
  (current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
   'script', 'Completa confirmaciones TK89', 'CLAVE', 'ACTIVA', true, true,
   repeat('a', 64), statement_timestamp() + interval '1 day', NULL),
  (current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
   'script', 'Solo sanciones TK89', 'CLAVE', 'ACTIVA', true, true,
   repeat('b', 64), statement_timestamp() + interval '1 day', NULL),
  (current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
   'script', 'Solo personal TK89', 'CLAVE', 'ACTIVA', true, true,
   repeat('c', 64), statement_timestamp() + interval '1 day', NULL),
  (current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
   'script', 'Sin escritura TK89', 'CLAVE', 'ACTIVA', true, false,
   repeat('d', 64), statement_timestamp() + interval '1 day', NULL),
  (current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
   'script', 'Revocada TK89', 'CLAVE', 'REVOCADA', true, true,
   repeat('f', 64), statement_timestamp() + interval '1 day', statement_timestamp()),
  (current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
   'script', '2FA rota TK89', 'CLAVE', 'ACTIVA', true, true,
   repeat('e', 64), statement_timestamp() + interval '1 day', NULL),
  (current_setting('test.demo1')::bigint, current_setting('test.admin')::uuid,
   'script', 'Del ADMIN TK89', 'CLAVE', 'ACTIVA', true, true,
   repeat('0', 64), statement_timestamp() + interval '1 day', NULL),
  (current_setting('test.demo2')::bigint, current_setting('test.rrhh')::uuid,
   'script', 'De demo2 TK89', 'CLAVE', 'ACTIVA', true, true,
   repeat('9', 64), statement_timestamp() + interval '1 day', NULL);
SELECT set_config('test.c_ok',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('a', 64)), true);
SELECT set_config('test.c_solo_sanc',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('b', 64)), true);
SELECT set_config('test.c_solo_pers',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('c', 64)), true);
SELECT set_config('test.c_sin_esc',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('d', 64)), true);
SELECT set_config('test.c_rev',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('f', 64)), true);
SELECT set_config('test.c_2farota',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('e', 64)), true);
SELECT set_config('test.c_admin',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('0', 64)), true);
SELECT set_config('test.c_demo2',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('9', 64)), true);

INSERT INTO private.conexion_mcp_permisos (conexion_id, permiso_id)
SELECT v.conexion, p.id
FROM (VALUES
  (current_setting('test.c_ok')::bigint, 'personal:escribir'),
  (current_setting('test.c_ok')::bigint, 'sanciones:registrar'),
  (current_setting('test.c_ok')::bigint, 'sanciones:anular'),
  (current_setting('test.c_solo_sanc')::bigint, 'sanciones:registrar'),
  (current_setting('test.c_solo_sanc')::bigint, 'sanciones:anular'),
  (current_setting('test.c_solo_pers')::bigint, 'personal:escribir'),
  (current_setting('test.c_sin_esc')::bigint, 'personal:escribir'),
  (current_setting('test.c_sin_esc')::bigint, 'sanciones:registrar'),
  (current_setting('test.c_sin_esc')::bigint, 'sanciones:anular'),
  (current_setting('test.c_rev')::bigint, 'personal:escribir'),
  (current_setting('test.c_rev')::bigint, 'sanciones:registrar'),
  (current_setting('test.c_rev')::bigint, 'sanciones:anular'),
  (current_setting('test.c_2farota')::bigint, 'personal:escribir'),
  (current_setting('test.c_2farota')::bigint, 'sanciones:registrar'),
  (current_setting('test.c_2farota')::bigint, 'sanciones:anular'),
  (current_setting('test.c_admin')::bigint, 'personal:escribir'),
  (current_setting('test.c_admin')::bigint, 'sanciones:registrar'),
  (current_setting('test.c_admin')::bigint, 'sanciones:anular'),
  (current_setting('test.c_demo2')::bigint, 'personal:escribir'),
  (current_setting('test.c_demo2')::bigint, 'sanciones:registrar'),
  (current_setting('test.c_demo2')::bigint, 'sanciones:anular')
) AS v(conexion, codigo)
JOIN public.permisos AS p ON p.codigo = v.codigo;

INSERT INTO private.evidencia_sesion_web_mcp
  (conexion_id, empresa_id, usuario_id, sesion_origen_id, tenia_doble_factor,
   factor_id, sesion_origen_aal2)
VALUES
  (current_setting('test.c_ok')::bigint, current_setting('test.demo1')::bigint,
   current_setting('test.rrhh')::uuid, gen_random_uuid(), false, NULL, false),
  (current_setting('test.c_solo_sanc')::bigint, current_setting('test.demo1')::bigint,
   current_setting('test.rrhh')::uuid, gen_random_uuid(), false, NULL, false),
  (current_setting('test.c_solo_pers')::bigint, current_setting('test.demo1')::bigint,
   current_setting('test.rrhh')::uuid, gen_random_uuid(), false, NULL, false),
  (current_setting('test.c_sin_esc')::bigint, current_setting('test.demo1')::bigint,
   current_setting('test.rrhh')::uuid, gen_random_uuid(), false, NULL, false),
  (current_setting('test.c_rev')::bigint, current_setting('test.demo1')::bigint,
   current_setting('test.rrhh')::uuid, gen_random_uuid(), false, NULL, false),
  (current_setting('test.c_admin')::bigint, current_setting('test.demo1')::bigint,
   current_setting('test.admin')::uuid, gen_random_uuid(), false, NULL, false),
  (current_setting('test.c_demo2')::bigint, current_setting('test.demo2')::bigint,
   current_setting('test.rrhh')::uuid, gen_random_uuid(), false, NULL, false),
  (current_setting('test.c_2farota')::bigint, current_setting('test.demo1')::bigint,
   current_setting('test.rrhh')::uuid, gen_random_uuid(), true,
   current_setting('test.factor_roto')::uuid, true);

SELECT set_config('app.usuario_id', current_setting('test.rrhh'), true);
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);

-- 1. Tabla privada con RLS y revoke, FK de consumo con SET NULL,
--    indice empresa/estado/expira, funciones publicadas solo EXECUTE
--    para rrhh_app y helpers sin EXECUTE para ningun rol de la API.
SELECT ok(
  pg_catalog.to_regclass('private.conexion_mcp_confirmaciones') IS NOT NULL
  AND (SELECT relrowsecurity FROM pg_class
       WHERE oid = 'private.conexion_mcp_confirmaciones'::regclass)
  AND NOT has_table_privilege('rrhh_app', 'private.conexion_mcp_confirmaciones', 'SELECT')
  AND NOT has_table_privilege('rrhh_app', 'private.conexion_mcp_confirmaciones', 'INSERT')
  AND NOT has_table_privilege('rrhh_app', 'private.conexion_mcp_confirmaciones', 'UPDATE')
  AND NOT has_table_privilege('rrhh_app', 'private.conexion_mcp_confirmaciones', 'DELETE')
  AND NOT has_table_privilege('anon', 'private.conexion_mcp_confirmaciones', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'private.conexion_mcp_confirmaciones', 'SELECT')
  AND NOT has_table_privilege('service_role', 'private.conexion_mcp_confirmaciones', 'SELECT')
  AND EXISTS (SELECT 1 FROM pg_indexes WHERE schemaname = 'private'
              AND indexname = 'conexion_mcp_confirmaciones_empresa_estado_expira_idx')
  AND EXISTS (SELECT 1 FROM pg_constraint AS con
              WHERE con.conname = 'conexion_mcp_confirmaciones_operacion_fk'
                AND con.contype = 'f' AND con.confdeltype = 'n')
  AND has_function_privilege('rrhh_app', 'private.preparar_baja_mcp(bigint, text, text, uuid, bigint, date, text)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.preparar_registro_sancion_mcp(bigint, text, text, uuid, bigint, bigint, date, date, text, text)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.preparar_anulacion_sancion_mcp(bigint, text, text, uuid, bigint, text)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.listar_confirmaciones_mcp_pendientes()', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.confirmar_confirmacion_mcp(bigint)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.rechazar_confirmacion_mcp(bigint)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.registrar_baja_mcp(bigint, text, text, uuid, bigint, bigint, date, text)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.registrar_sancion_mcp(bigint, text, text, uuid, bigint, bigint, bigint, date, date, text, text)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.anular_sancion_mcp(bigint, text, text, uuid, bigint, bigint, text)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'private.preparar_baja_mcp(bigint, text, text, uuid, bigint, date, text)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'private.confirmar_confirmacion_mcp(bigint)', 'EXECUTE')
  AND NOT has_function_privilege('service_role', 'private.registrar_sancion_mcp(bigint, text, text, uuid, bigint, bigint, bigint, date, date, text, text)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'private.anular_sancion_mcp(bigint, text, text, uuid, bigint, bigint, text)', 'EXECUTE')
  AND NOT has_function_privilege('rrhh_app', 'private._huella_objetivo_baja_mcp(bigint, bigint)', 'EXECUTE')
  AND NOT has_function_privilege('rrhh_app', 'private._huella_objetivo_registro_sancion_mcp(bigint, bigint, bigint)', 'EXECUTE')
  AND NOT has_function_privilege('rrhh_app', 'private._huella_objetivo_anulacion_sancion_mcp(bigint, bigint)', 'EXECUTE')
  AND NOT has_function_privilege('rrhh_app', 'private._consumir_confirmacion_mcp(bigint, bigint, uuid, bigint, text, text, text, bigint)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'private._huella_objetivo_baja_mcp(bigint, bigint)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'private._consumir_confirmacion_mcp(bigint, bigint, uuid, bigint, text, text, text, bigint)', 'EXECUTE'),
  'TK-89: confirmaciones privadas RLS/revoke con indice y FK SET NULL; publicadas solo EXECUTE rrhh_app y helpers sin EXECUTE'
);

-- =====================================================================
-- Puerta de preparacion: sello, permiso, escritura, revocacion, 2FA,
-- usuario, empresa exacta y objetivo existente, antes de crear nada.
-- =====================================================================
-- 2. Sello invalido.
SELECT ok(EXISTS (
  SELECT 1 FROM private.preparar_baja_mcp(current_setting('test.c_ok')::bigint,
    'corta', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.emp_baja1')::bigint, '2025-06-30'::date, 'Renuncia TK89') AS r
  WHERE r.error = 'MCP-CLAVE-IDEMPOTENCIA-INVALIDA' AND r.confirmacion_id IS NULL
    AND NOT r.repetida AND r.expira_en IS NULL AND r.resumen IS NULL
), 'TK-89: preparar una baja con clave corta se rechaza por el sello');
-- 3. La conexion sin personal:escribir no prepara una baja.
SELECT ok(EXISTS (
  SELECT 1 FROM private.preparar_baja_mcp(current_setting('test.c_solo_sanc')::bigint,
    'preparar-baja-solo-san89', current_setting('test.huella1'),
    current_setting('test.corr_inv')::uuid,
    current_setting('test.emp_baja1')::bigint, '2025-06-30'::date, 'Renuncia TK89') AS r
  WHERE r.error = 'AUT-SIN-PERMISO' AND r.confirmacion_id IS NULL AND NOT r.repetida
), 'TK-89: preparar una baja sin personal:escribir en la conexion se rechaza');
-- 4. Sin escritura.
SELECT ok(EXISTS (
  SELECT 1 FROM private.preparar_baja_mcp(current_setting('test.c_sin_esc')::bigint,
    'preparar-baja-sin-esc89', current_setting('test.huella1'),
    current_setting('test.corr_inv')::uuid,
    current_setting('test.emp_baja1')::bigint, '2025-06-30'::date, 'Renuncia TK89') AS r
  WHERE r.error = 'MCP-ESCRITURA-NO-AUTORIZADA' AND r.confirmacion_id IS NULL
), 'TK-89: preparar una baja sin permite_escritura se rechaza en la puerta');
-- 5. Revocada.
SELECT ok(EXISTS (
  SELECT 1 FROM private.preparar_baja_mcp(current_setting('test.c_rev')::bigint,
    'preparar-baja-revocada89', current_setting('test.huella1'),
    current_setting('test.corr_inv')::uuid,
    current_setting('test.emp_baja1')::bigint, '2025-06-30'::date, 'Renuncia TK89') AS r
  WHERE r.error = 'MCP-CONEXION-NO-AUTORIZADA' AND r.confirmacion_id IS NULL
), 'TK-89: preparar una baja por una conexion revocada se rechaza');
-- 6. Evidencia 2FA rota.
SELECT ok(EXISTS (
  SELECT 1 FROM private.preparar_baja_mcp(current_setting('test.c_2farota')::bigint,
    'preparar-baja-2fa-rota89', current_setting('test.huella1'),
    current_setting('test.corr_inv')::uuid,
    current_setting('test.emp_baja1')::bigint, '2025-06-30'::date, 'Renuncia TK89') AS r
  WHERE r.error = 'MCP-CONEXION-NO-AUTORIZADA' AND r.confirmacion_id IS NULL
), 'TK-89: preparar una baja con la evidencia 2FA rota se rechaza');
-- 7. Usuario cruzado: la conexion es de RRHH y actua otro.
SELECT set_config('app.usuario_id', current_setting('test.empleado'), true);
SELECT ok(EXISTS (
  SELECT 1 FROM private.preparar_baja_mcp(current_setting('test.c_ok')::bigint,
    'preparar-baja-cruzada89', current_setting('test.huella1'),
    current_setting('test.corr_inv')::uuid,
    current_setting('test.emp_baja1')::bigint, '2025-06-30'::date, 'Renuncia TK89') AS r
  WHERE r.error = 'MCP-CONEXION-NO-AUTORIZADA' AND r.confirmacion_id IS NULL
), 'TK-89: preparar con la conexion de otro usuario se rechaza');
SELECT set_config('app.usuario_id', current_setting('test.rrhh'), true);
-- 8. Empresa del contexto distinta de la de la conexion.
SELECT set_config('app.empresa_id', current_setting('test.demo2'), true);
SELECT ok(EXISTS (
  SELECT 1 FROM private.preparar_baja_mcp(current_setting('test.c_ok')::bigint,
    'preparar-baja-empresa89', current_setting('test.huella1'),
    current_setting('test.corr_inv')::uuid,
    current_setting('test.emp_baja1')::bigint, '2025-06-30'::date, 'Renuncia TK89') AS r
  WHERE r.error = 'AUT-FUERA-DE-ALCANCE' AND r.confirmacion_id IS NULL
), 'TK-89: preparar con la empresa del contexto en otra empresa se rechaza');
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);
-- 9. Objetivo inexistente: sin filtracion, codigo generico de confirmacion.
-- La reclamacion del intento se revierte con SAVEPOINT, como hace el
-- llamador ante cualquier error.
SAVEPOINT sp_prep_inexistente;
SELECT ok(EXISTS (
  SELECT 1 FROM private.preparar_baja_mcp(current_setting('test.c_ok')::bigint,
    'preparar-baja-inexistente89', current_setting('test.huella1'),
    current_setting('test.corr_inv')::uuid,
    999999999::bigint, '2025-06-30'::date, 'Renuncia TK89') AS r
  WHERE r.error = 'MCP-CONFIRMACION-INVALIDA' AND r.confirmacion_id IS NULL
    AND NOT r.repetida AND r.resumen IS NULL
), 'TK-89: preparar una baja de un empleado inexistente da el error generico de confirmacion');
ROLLBACK TO SAVEPOINT sp_prep_inexistente;
-- 10. Ninguna puerta ni objetivo invalido creo confirmacion ni operacion.
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_confirmaciones)::text || '/' ||
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE operacion LIKE 'preparar_%')::text,
  '0/0', 'TK-89: sello, permiso, escritura, revocacion, 2FA, usuario, empresa y objetivo se exigen antes de crear la confirmacion'
);
-- 11. Registrar sancion por una conexion sin el permiso.
SELECT ok(EXISTS (
  SELECT 1 FROM private.preparar_registro_sancion_mcp(current_setting('test.c_solo_pers')::bigint,
    'preparar-san-solo-pers89', current_setting('test.huella1'),
    current_setting('test.corr_inv')::uuid,
    current_setting('test.emp_sanc1')::bigint, current_setting('test.nivel1')::bigint,
    '2024-01-10'::date, '2024-01-15'::date, 'Titulo TK89', 'Descripcion TK89') AS r
  WHERE r.error = 'AUT-SIN-PERMISO' AND r.confirmacion_id IS NULL AND NOT r.repetida
), 'TK-89: preparar un registro de sancion sin sanciones:registrar se rechaza');
-- 12. Anular exige perfil RRHH: el ADMIN con el permiso no prepara.
SELECT set_config('app.usuario_id', current_setting('test.admin'), true);
SELECT ok(EXISTS (
  SELECT 1 FROM private.preparar_anulacion_sancion_mcp(current_setting('test.c_admin')::bigint,
    'preparar-anul-admin89', current_setting('test.huella1'),
    current_setting('test.corr_inv')::uuid,
    current_setting('test.san1')::bigint, 'Error de carga TK89') AS r
  WHERE r.error = 'AUT-SIN-PERMISO' AND r.confirmacion_id IS NULL AND NOT r.repetida
), 'TK-89: preparar una anulacion con perfil ADMIN se rechaza aunque tenga el permiso');
SELECT set_config('app.usuario_id', current_setting('test.rrhh'), true);

-- =====================================================================
-- Baja: preparar, replay, sin confirmar no ejecuta, la web lista y
-- confirma, ejecutar consume y el replay no vuelve a ejecutar.
-- =====================================================================
SELECT set_config('test.prep_baja1',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.preparar_baja_mcp(
     current_setting('test.c_ok')::bigint, 'preparar-baja-tk89',
     current_setting('test.huella1'), current_setting('test.corr01')::uuid,
     current_setting('test.emp_baja1')::bigint, '2025-06-30'::date,
     'Renuncia TK89') AS r), true);
SELECT set_config('test.conf_baja1',
  (SELECT id::text FROM private.conexion_mcp_confirmaciones
   WHERE operacion = 'registrar_baja'
     AND (resumen->>'empleadoId')::bigint = current_setting('test.emp_baja1')::bigint), true);
-- 13. Preparar crea la PENDIENTE con resumen sin DNI y vencimiento fijo.
SELECT ok(
  (current_setting('test.prep_baja1')::jsonb ->> 'error') IS NULL
  AND (current_setting('test.prep_baja1')::jsonb ->> 'repetida') = 'false'
  AND (current_setting('test.prep_baja1')::jsonb ->> 'confirmacion_id')
        = current_setting('test.conf_baja1')
  AND EXISTS (
    SELECT 1 FROM private.conexion_mcp_confirmaciones AS c
    WHERE c.id = current_setting('test.conf_baja1')::bigint
      AND c.conexion_id = current_setting('test.c_ok')::bigint
      AND c.usuario_id = current_setting('test.rrhh')::uuid
      AND c.empresa_id = current_setting('test.demo1')::bigint
      AND c.operacion = 'registrar_baja'
      AND c.huella_payload = current_setting('test.huella1')
      AND c.huella_objetivo ~ '^[0-9a-f]{64}$'
      AND c.estado = 'PENDIENTE'
      AND c.operacion_id IS NULL
      AND c.expira_en - c.creada_en = interval '30 minutes'
      AND ((current_setting('test.prep_baja1')::jsonb ->> 'expira_en')::timestamptz = c.expira_en)
      AND (c.resumen->>'empleadoId')::bigint = current_setting('test.emp_baja1')::bigint
      AND (c.resumen->>'nombreCompleto') = 'Baja Uno TK89'
      AND (c.resumen->>'fechaEgreso') = '2025-06-30'
      AND (c.resumen->>'motivo') = 'Renuncia TK89'
      AND NOT (c.resumen ? 'dni')
  ),
  'TK-89: preparar una baja crea la confirmacion PENDIENTE con resumen sin DNI, huellas y vencimiento de 30 minutos'
);
SELECT set_config('test.prep_baja1_rep',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.preparar_baja_mcp(
     current_setting('test.c_ok')::bigint, 'preparar-baja-tk89',
     current_setting('test.huella1'), current_setting('test.corr02')::uuid,
     current_setting('test.emp_baja1')::bigint, '2025-06-30'::date,
     'Renuncia TK89') AS r), true);
-- 14. Replay de preparar: mismo id, resumen y vencimiento, sin otra fila.
SELECT ok(
  (current_setting('test.prep_baja1_rep')::jsonb ->> 'error') IS NULL
  AND (current_setting('test.prep_baja1_rep')::jsonb ->> 'repetida') = 'true'
  AND (current_setting('test.prep_baja1_rep')::jsonb ->> 'confirmacion_id')
        = current_setting('test.conf_baja1')
  AND (current_setting('test.prep_baja1_rep')::jsonb ->> 'expira_en')
        = (current_setting('test.prep_baja1')::jsonb ->> 'expira_en')
  AND ((current_setting('test.prep_baja1_rep')::jsonb -> 'resumen')
        = (current_setting('test.prep_baja1')::jsonb -> 'resumen'))
  AND (SELECT count(*) FROM private.conexion_mcp_confirmaciones
       WHERE operacion = 'registrar_baja'
         AND (resumen->>'empleadoId')::bigint
               = current_setting('test.emp_baja1')::bigint) = 1
  AND (SELECT count(*) FROM private.conexion_mcp_operaciones
       WHERE operacion = 'preparar_registrar_baja'
         AND clave_idempotencia = 'preparar-baja-tk89') = 1,
  'TK-89: repetir la preparacion de la baja devuelve la misma confirmacion sin crear otra'
);
-- 15-16. Sin confirmar, ejecutar no consume ni da de baja (con rollback
-- del intento, como hace el llamador ante cualquier error).
SAVEPOINT sp_baja_sin_confirmar;
SELECT ok(EXISTS (
  SELECT 1 FROM private.registrar_baja_mcp(current_setting('test.c_ok')::bigint,
    'ejecutar-baja-tk89', current_setting('test.huella1'),
    current_setting('test.corr03')::uuid, current_setting('test.conf_baja1')::bigint,
    current_setting('test.emp_baja1')::bigint, '2025-06-30'::date, 'Renuncia TK89') AS r
  WHERE r.error = 'MCP-CONFIRMACION-INVALIDA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: ejecutar una baja aun PENDIENTE se rechaza por la confirmacion');
ROLLBACK TO SAVEPOINT sp_baja_sin_confirmar;
SELECT is(
  (SELECT estado FROM private.conexion_mcp_confirmaciones
   WHERE id = current_setting('test.conf_baja1')::bigint)::text || '/' ||
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'ejecutar-baja-tk89')::text || '/' ||
  (SELECT (fecha_egreso IS NULL)::text FROM public.empleados
   WHERE id = current_setting('test.emp_baja1')::bigint),
  'PENDIENTE/0/true', 'TK-89: tras revertir el intento sin confirmar no hay consumo, operacion ni baja'
);
-- 17-19. La web lista solo para RRHH/ADMIN de la empresa exacta.
SELECT set_config('app.usuario_id', current_setting('test.empleado'), true);
SELECT is(
  (SELECT count(*) FROM private.listar_confirmaciones_mcp_pendientes())::text,
  '0', 'TK-89: un empleado no lista confirmaciones pendientes'
);
SELECT set_config('app.usuario_id', current_setting('test.admin2'), true);
SELECT set_config('app.empresa_id', current_setting('test.demo2'), true);
SELECT is(
  (SELECT count(*) FROM private.listar_confirmaciones_mcp_pendientes())::text,
  '0', 'TK-89: un ADMIN de otra empresa no lista las confirmaciones de demo1'
);
SELECT set_config('app.usuario_id', current_setting('test.admin'), true);
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);
SELECT ok(EXISTS (
  SELECT 1 FROM private.listar_confirmaciones_mcp_pendientes() AS l
  WHERE l.id = current_setting('test.conf_baja1')::bigint
    AND l.solicitante = 'Bruno Ríos'
    AND l.operacion = 'registrar_baja' AND l.estado = 'PENDIENTE'
    AND (l.resumen->>'motivo') = 'Renuncia TK89'
    AND l.creada_en IS NOT NULL AND l.expira_en > l.creada_en
), 'TK-89: el ADMIN de la empresa ve la baja pendiente con el solicitante por nombre y sin email');
-- 20-22. Aprobar exige RRHH/ADMIN de la misma empresa exacta.
SELECT set_config('app.usuario_id', current_setting('test.empleado'), true);
SELECT is(
  private.confirmar_confirmacion_mcp(current_setting('test.conf_baja1')::bigint),
  'AUT-SIN-PERMISO', 'TK-89: un empleado no puede confirmar una baja'
);
SELECT set_config('app.usuario_id', current_setting('test.admin2'), true);
SELECT set_config('app.empresa_id', current_setting('test.demo2'), true);
SELECT is(
  private.confirmar_confirmacion_mcp(current_setting('test.conf_baja1')::bigint),
  'AUT-FUERA-DE-ALCANCE', 'TK-89: un ADMIN de otra empresa no puede confirmar una baja de demo1'
);
SELECT set_config('app.usuario_id', current_setting('test.rrhh'), true);
SELECT is(
  private.confirmar_confirmacion_mcp(current_setting('test.conf_baja1')::bigint),
  'AUT-FUERA-DE-ALCANCE', 'TK-89: el mismo RRHH actuando en otra empresa no puede confirmar la baja'
);
SELECT set_config('app.usuario_id', current_setting('test.admin'), true);
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);
-- 23-25. El ADMIN confirma; la segunda vez ya no es PENDIENTE.
SELECT is(
  private.confirmar_confirmacion_mcp(current_setting('test.conf_baja1')::bigint),
  NULL, 'TK-89: el ADMIN de la empresa confirma la baja preparada'
);
SELECT is(
  (SELECT c.estado::text || '/' || c.confirmada_por::text || '/' ||
          (c.confirmada_en IS NOT NULL)::text
   FROM private.conexion_mcp_confirmaciones AS c
   WHERE c.id = current_setting('test.conf_baja1')::bigint),
  'CONFIRMADA/' || current_setting('test.admin') || '/true',
  'TK-89: la baja confirmada guarda quien y cuando aprobo'
);
SELECT is(
  private.confirmar_confirmacion_mcp(current_setting('test.conf_baja1')::bigint),
  'MCP-CONFIRMACION-INVALIDA', 'TK-89: confirmar dos veces una baja se rechaza'
);
SELECT set_config('app.usuario_id', current_setting('test.rrhh'), true);
-- 26-27. Payload cambiado al ejecutar: no consume (rollback del intento).
SAVEPOINT sp_baja_payload;
SELECT ok(EXISTS (
  SELECT 1 FROM private.registrar_baja_mcp(current_setting('test.c_ok')::bigint,
    'ejecutar-baja-tk89', current_setting('test.huella2'),
    current_setting('test.corr04')::uuid, current_setting('test.conf_baja1')::bigint,
    current_setting('test.emp_baja1')::bigint, '2025-06-30'::date, 'Renuncia TK89') AS r
  WHERE r.error = 'MCP-CONFIRMACION-INVALIDA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: ejecutar la baja con otra huella de payload que la preparada se rechaza');
ROLLBACK TO SAVEPOINT sp_baja_payload;
SELECT is(
  (SELECT estado FROM private.conexion_mcp_confirmaciones
   WHERE id = current_setting('test.conf_baja1')::bigint)::text || '/' ||
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'ejecutar-baja-tk89')::text,
  'CONFIRMADA/0', 'TK-89: tras revertir el payload cambiado la confirmacion sigue CONFIRMADA y sin operacion'
);
-- 28-29. Ejecutar consume, da la baja por el negocio y enlaza la operacion.
SELECT set_config('test.ej_baja1',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.registrar_baja_mcp(
     current_setting('test.c_ok')::bigint, 'ejecutar-baja-tk89',
     current_setting('test.huella1'), current_setting('test.corr05')::uuid,
     current_setting('test.conf_baja1')::bigint,
     current_setting('test.emp_baja1')::bigint, '2025-06-30'::date,
     'Renuncia TK89') AS r), true);
SELECT ok(
  (current_setting('test.ej_baja1')::jsonb ->> 'error') IS NULL
  AND (current_setting('test.ej_baja1')::jsonb ->> 'repetida') = 'false'
  AND (current_setting('test.ej_baja1')::jsonb ->> 'id') = current_setting('test.emp_baja1'),
  'TK-89: ejecutar la baja confirmada devuelve el empleado sin error y sin marcar repetida'
);
SELECT ok(
  EXISTS (
    SELECT 1 FROM public.empleados AS e
    WHERE e.id = current_setting('test.emp_baja1')::bigint
      AND e.fecha_egreso = '2025-06-30'::date AND e.motivo_egreso = 'Renuncia TK89'
  ) AND EXISTS (
    SELECT 1 FROM private.conexion_mcp_confirmaciones AS c
    JOIN private.conexion_mcp_operaciones AS o
      ON o.id = c.operacion_id AND o.operacion = 'ejecutar_registrar_baja'
     AND o.clave_idempotencia = 'ejecutar-baja-tk89'
     AND o.resultado_id = current_setting('test.emp_baja1')::bigint
    WHERE c.id = current_setting('test.conf_baja1')::bigint
      AND c.estado = 'CONSUMIDA' AND c.consumida_en IS NOT NULL
      AND c.confirmada_por = current_setting('test.admin')::uuid
  ),
  'TK-89: la baja ejecutada consume la confirmacion y enlaza la operacion ejecutar_registrar_baja'
);
-- 30-32. Replay de ejecucion y otra clave sobre la confirmacion consumida.
SELECT set_config('test.ej_baja1_rep',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.registrar_baja_mcp(
     current_setting('test.c_ok')::bigint, 'ejecutar-baja-tk89',
     current_setting('test.huella1'), current_setting('test.corr06')::uuid,
     current_setting('test.conf_baja1')::bigint,
     current_setting('test.emp_baja1')::bigint, '2025-06-30'::date,
     'Renuncia TK89') AS r), true);
SELECT ok(
  (current_setting('test.ej_baja1_rep')::jsonb ->> 'error') IS NULL
  AND (current_setting('test.ej_baja1_rep')::jsonb ->> 'repetida') = 'true'
  AND (current_setting('test.ej_baja1_rep')::jsonb ->> 'id') = current_setting('test.emp_baja1')
  AND (SELECT count(*) FROM private.conexion_mcp_operaciones
       WHERE clave_idempotencia = 'ejecutar-baja-tk89') = 1
  AND (SELECT count(*) FROM private.conexion_mcp_confirmaciones
       WHERE operacion = 'registrar_baja'
         AND (resumen->>'empleadoId')::bigint
               = current_setting('test.emp_baja1')::bigint) = 1,
  'TK-89: repetir clave y huella al ejecutar la baja devuelve el resultado sin consumir otra vez'
);
SAVEPOINT sp_baja_otra_clave;
SELECT ok(EXISTS (
  SELECT 1 FROM private.registrar_baja_mcp(current_setting('test.c_ok')::bigint,
    'ejecutar-baja-otra89', current_setting('test.huella1'),
    current_setting('test.corr07')::uuid, current_setting('test.conf_baja1')::bigint,
    current_setting('test.emp_baja1')::bigint, '2025-06-30'::date, 'Renuncia TK89') AS r
  WHERE r.error = 'MCP-CONFIRMACION-INVALIDA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: otra clave sobre la confirmacion ya consumida se rechaza por la confirmacion');
ROLLBACK TO SAVEPOINT sp_baja_otra_clave;
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'ejecutar-baja-otra89')::text || '/' ||
  (SELECT estado FROM private.conexion_mcp_confirmaciones
   WHERE id = current_setting('test.conf_baja1')::bigint),
  '0/CONSUMIDA', 'TK-89: tras revertir la otra clave no queda operacion y la baja sigue consumida'
);

-- =====================================================================
-- Baja: objetivo cambiado entre confirmar y ejecutar.
-- =====================================================================
SELECT set_config('test.prep_baja2',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.preparar_baja_mcp(
     current_setting('test.c_ok')::bigint, 'preparar-baja-objetivo89',
     current_setting('test.huella1'), current_setting('test.corr08')::uuid,
     current_setting('test.emp_baja2')::bigint, '2025-06-30'::date,
     'Renuncia TK89') AS r), true);
SELECT set_config('test.conf_baja2',
  (SELECT id::text FROM private.conexion_mcp_confirmaciones
   WHERE operacion = 'registrar_baja'
     AND (resumen->>'empleadoId')::bigint = current_setting('test.emp_baja2')::bigint
   ORDER BY id DESC LIMIT 1), true);
-- 33. Preparar la segunda baja.
SELECT ok(
  (current_setting('test.prep_baja2')::jsonb ->> 'error') IS NULL
  AND (current_setting('test.prep_baja2')::jsonb ->> 'repetida') = 'false'
  AND (current_setting('test.prep_baja2')::jsonb ->> 'confirmacion_id')
        = current_setting('test.conf_baja2'),
  'TK-89: preparar la segunda baja crea su confirmacion pendiente'
);
SELECT set_config('app.usuario_id', current_setting('test.admin'), true);
-- 34. Confirmarla y cambiar el objetivo (vigencia de unidad) despues.
SELECT is(
  private.confirmar_confirmacion_mcp(current_setting('test.conf_baja2')::bigint),
  NULL, 'TK-89: el ADMIN confirma la segunda baja'
);
SELECT set_config('app.usuario_id', current_setting('test.rrhh'), true);
UPDATE public.empleado_unidad_negocio
   SET vigente_desde = '2020-01-02'
 WHERE empleado_id = current_setting('test.emp_baja2')::bigint
   AND vigente_hasta IS NULL;
SAVEPOINT sp_baja_objetivo;
-- 35. Ejecutar con el objetivo cambiado no consume ni da de baja.
SELECT ok(EXISTS (
  SELECT 1 FROM private.registrar_baja_mcp(current_setting('test.c_ok')::bigint,
    'ejecutar-baja-objetivo89', current_setting('test.huella1'),
    current_setting('test.corr09')::uuid, current_setting('test.conf_baja2')::bigint,
    current_setting('test.emp_baja2')::bigint, '2025-06-30'::date, 'Renuncia TK89') AS r
  WHERE r.error = 'MCP-CONFIRMACION-INVALIDA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: ejecutar la segunda baja con el objetivo cambiado se rechaza');
ROLLBACK TO SAVEPOINT sp_baja_objetivo;
-- 36. Tras el rollback del intento, la confirmacion sigue confirmada.
SELECT is(
  (SELECT estado FROM private.conexion_mcp_confirmaciones
   WHERE id = current_setting('test.conf_baja2')::bigint)::text || '/' ||
  (SELECT (fecha_egreso IS NULL)::text FROM public.empleados
   WHERE id = current_setting('test.emp_baja2')::bigint),
  'CONFIRMADA/true', 'TK-89: con el objetivo cambiado no hubo consumo ni baja del segundo legajo'
);

-- =====================================================================
-- Baja: expiracion simulada y rechazo web, sobre el segundo legajo.
-- =====================================================================
SELECT set_config('test.prep_baja_exp',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.preparar_baja_mcp(
     current_setting('test.c_ok')::bigint, 'preparar-baja-expira89',
     current_setting('test.huella1'), current_setting('test.corr10')::uuid,
     current_setting('test.emp_baja2')::bigint, '2025-06-30'::date,
     'Renuncia TK89') AS r), true);
SELECT set_config('test.conf_baja_exp',
  (SELECT id::text FROM private.conexion_mcp_confirmaciones
   WHERE operacion = 'registrar_baja'
     AND (resumen->>'empleadoId')::bigint = current_setting('test.emp_baja2')::bigint
   ORDER BY id DESC LIMIT 1), true);
-- 37. Preparar la baja que va a vencer, ya con el objetivo vigente.
SELECT ok(
  (current_setting('test.prep_baja_exp')::jsonb ->> 'error') IS NULL
  AND (current_setting('test.prep_baja_exp')::jsonb ->> 'confirmacion_id')
        = current_setting('test.conf_baja_exp'),
  'TK-89: preparar una baja adicional del segundo legajo para vencerla'
);
SELECT set_config('app.usuario_id', current_setting('test.admin'), true);
-- 38-39. Confirmarla, vencerla por UPDATE y dejar de listarla.
SELECT is(
  private.confirmar_confirmacion_mcp(current_setting('test.conf_baja_exp')::bigint),
  NULL, 'TK-89: el ADMIN confirma la baja que despues vence'
);
UPDATE private.conexion_mcp_confirmaciones
   SET expira_en = statement_timestamp() - interval '1 minute'
 WHERE id = current_setting('test.conf_baja_exp')::bigint;
SELECT is(
  (SELECT count(*) FROM private.listar_confirmaciones_mcp_pendientes() AS l
   WHERE l.id = current_setting('test.conf_baja_exp')::bigint)::text,
  '0', 'TK-89: la confirmacion vencida ya no aparece en el listado web'
);
SELECT set_config('app.usuario_id', current_setting('test.rrhh'), true);
SAVEPOINT sp_baja_expirada;
-- 41. Ejecutar una confirmada vencida no consume ni da de baja.
SELECT ok(EXISTS (
  SELECT 1 FROM private.registrar_baja_mcp(current_setting('test.c_ok')::bigint,
    'ejecutar-baja-expira89', current_setting('test.huella1'),
    current_setting('test.corr11')::uuid, current_setting('test.conf_baja_exp')::bigint,
    current_setting('test.emp_baja2')::bigint, '2025-06-30'::date, 'Renuncia TK89') AS r
  WHERE r.error = 'MCP-CONFIRMACION-INVALIDA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: ejecutar una baja confirmada pero vencida se rechaza por la confirmacion');
ROLLBACK TO SAVEPOINT sp_baja_expirada;
-- 42. La vencida sigue como estaba tras revertir el intento.
SELECT is(
  (SELECT estado FROM private.conexion_mcp_confirmaciones
   WHERE id = current_setting('test.conf_baja_exp')::bigint)::text,
  'CONFIRMADA', 'TK-89: la confirmacion vencida no se consume al ejecutar vencida'
);
SELECT set_config('test.prep_baja_rech',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.preparar_baja_mcp(
     current_setting('test.c_ok')::bigint, 'preparar-baja-rechaza89',
     current_setting('test.huella1'), current_setting('test.corr12')::uuid,
     current_setting('test.emp_baja2')::bigint, '2025-06-30'::date,
     'Renuncia TK89') AS r), true);
SELECT set_config('test.conf_baja_rech',
  (SELECT id::text FROM private.conexion_mcp_confirmaciones
   WHERE operacion = 'registrar_baja'
     AND (resumen->>'empleadoId')::bigint = current_setting('test.emp_baja2')::bigint
   ORDER BY id DESC LIMIT 1), true);
-- 43. Preparar la baja que la web va a rechazar.
SELECT ok(
  (current_setting('test.prep_baja_rech')::jsonb ->> 'error') IS NULL
  AND (current_setting('test.prep_baja_rech')::jsonb ->> 'confirmacion_id')
        = current_setting('test.conf_baja_rech'),
  'TK-89: preparar una baja adicional del segundo legajo para rechazarla'
);
SELECT set_config('app.usuario_id', current_setting('test.empleado'), true);
-- 44. Un empleado no rechaza.
SELECT is(
  private.rechazar_confirmacion_mcp(current_setting('test.conf_baja_rech')::bigint),
  'AUT-SIN-PERMISO', 'TK-89: un empleado no puede rechazar una baja'
);
SELECT set_config('app.usuario_id', current_setting('test.admin2'), true);
SELECT set_config('app.empresa_id', current_setting('test.demo2'), true);
-- 45. Un ADMIN de otra empresa no rechaza.
SELECT is(
  private.rechazar_confirmacion_mcp(current_setting('test.conf_baja_rech')::bigint),
  'AUT-FUERA-DE-ALCANCE', 'TK-89: un ADMIN de otra empresa no puede rechazar una baja de demo1'
);
SELECT set_config('app.usuario_id', current_setting('test.rrhh'), true);
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);
-- 45-46. RRHH rechaza y queda registrado quien y cuando.
SELECT is(
  private.rechazar_confirmacion_mcp(current_setting('test.conf_baja_rech')::bigint),
  NULL, 'TK-89: RRHH de la empresa rechaza la baja preparada'
);
SELECT is(
  (SELECT c.estado::text || '/' || c.rechazada_por::text || '/' ||
          (c.rechazada_en IS NOT NULL)::text
   FROM private.conexion_mcp_confirmaciones AS c
   WHERE c.id = current_setting('test.conf_baja_rech')::bigint),
  'RECHAZADA/' || current_setting('test.rrhh') || '/true',
  'TK-89: la baja rechazada guarda quien y cuando rechazo'
);
SELECT set_config('app.usuario_id', current_setting('test.admin'), true);
-- 48. Una rechazada ya no se puede confirmar.
SELECT is(
  private.confirmar_confirmacion_mcp(current_setting('test.conf_baja_rech')::bigint),
  'MCP-CONFIRMACION-INVALIDA', 'TK-89: confirmar una baja rechazada se rechaza'
);
SELECT set_config('app.usuario_id', current_setting('test.rrhh'), true);

-- =====================================================================
-- Registro de sancion: preparar, confirmar por RRHH, ejecutar con la
-- seleccion exacta de la sancion creada y replay idempotente.
-- =====================================================================
SELECT set_config('test.prep_san1',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.preparar_registro_sancion_mcp(
     current_setting('test.c_ok')::bigint, 'preparar-san-tk89',
     current_setting('test.huella1'), current_setting('test.corr13')::uuid,
     current_setting('test.emp_sanc1')::bigint, current_setting('test.nivel1')::bigint,
     '2024-01-10'::date, '2024-01-15'::date, 'Titulo sancion TK89',
     'Descripcion sancion TK89') AS r), true);
SELECT set_config('test.conf_san1',
  (SELECT id::text FROM private.conexion_mcp_confirmaciones
   WHERE operacion = 'registrar_sancion'
     AND (resumen->>'empleadoId')::bigint = current_setting('test.emp_sanc1')::bigint
   ORDER BY id DESC LIMIT 1), true);
-- 48. Preparar el registro crea la PENDIENTE con empleado y nivel.
SELECT ok(
  (current_setting('test.prep_san1')::jsonb ->> 'error') IS NULL
  AND (current_setting('test.prep_san1')::jsonb ->> 'repetida') = 'false'
  AND (current_setting('test.prep_san1')::jsonb ->> 'confirmacion_id')
        = current_setting('test.conf_san1')
  AND EXISTS (
    SELECT 1 FROM private.conexion_mcp_confirmaciones AS c
    WHERE c.id = current_setting('test.conf_san1')::bigint
      AND c.operacion = 'registrar_sancion' AND c.estado = 'PENDIENTE'
      AND c.huella_objetivo ~ '^[0-9a-f]{64}$'
      AND (c.resumen->>'nombreCompleto') = 'Sancion Uno TK89'
      AND (c.resumen->>'nivelId')::bigint = current_setting('test.nivel1')::bigint
      AND (c.resumen->>'nivelCodigo') = 'TK89N1'
      AND (c.resumen->>'nivelNombre') = 'Nivel uno TK89'
      AND (c.resumen->>'fechaHecho') = '2024-01-10'
      AND (c.resumen->>'fechaAplicacion') = '2024-01-15'
      AND (c.resumen->>'titulo') = 'Titulo sancion TK89'
      AND (c.resumen->>'descripcion') = 'Descripcion sancion TK89'
  ),
  'TK-89: preparar un registro de sancion crea la pendiente con empleado, nivel, fechas, titulo y descripcion'
);
SELECT set_config('test.prep_san1_rep',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.preparar_registro_sancion_mcp(
     current_setting('test.c_ok')::bigint, 'preparar-san-tk89',
     current_setting('test.huella1'), current_setting('test.corr14')::uuid,
     current_setting('test.emp_sanc1')::bigint, current_setting('test.nivel1')::bigint,
     '2024-01-10'::date, '2024-01-15'::date, 'Titulo sancion TK89',
     'Descripcion sancion TK89') AS r), true);
-- 49. Replay de preparar el registro.
SELECT ok(
  (current_setting('test.prep_san1_rep')::jsonb ->> 'error') IS NULL
  AND (current_setting('test.prep_san1_rep')::jsonb ->> 'repetida') = 'true'
  AND (current_setting('test.prep_san1_rep')::jsonb ->> 'confirmacion_id')
        = current_setting('test.conf_san1')
  AND (SELECT count(*) FROM private.conexion_mcp_confirmaciones
       WHERE operacion = 'registrar_sancion'
         AND (resumen->>'titulo') = 'Titulo sancion TK89') = 1,
  'TK-89: repetir la preparacion del registro devuelve la misma confirmacion'
);
SELECT set_config('app.usuario_id', current_setting('test.admin'), true);
-- 50. La web ve el registro pendiente antes de confirmarlo.
SELECT ok(EXISTS (
  SELECT 1 FROM private.listar_confirmaciones_mcp_pendientes() AS l
  WHERE l.id = current_setting('test.conf_san1')::bigint
    AND l.estado = 'PENDIENTE' AND l.operacion = 'registrar_sancion'
    AND l.solicitante = 'Bruno Ríos'
), 'TK-89: la web lista el registro de sancion pendiente para aprobarlo');
SELECT set_config('app.usuario_id', current_setting('test.rrhh'), true);
-- 51. RRHH confirma su propio registro preparado (sin token: solo el id).
SELECT is(
  private.confirmar_confirmacion_mcp(current_setting('test.conf_san1')::bigint),
  NULL, 'TK-89: RRHH de la empresa confirma el registro de sancion'
);
SELECT set_config('test.ej_san1',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.registrar_sancion_mcp(
     current_setting('test.c_ok')::bigint, 'ejecutar-san-tk89',
     current_setting('test.huella1'), current_setting('test.corr15')::uuid,
     current_setting('test.conf_san1')::bigint,
     current_setting('test.emp_sanc1')::bigint, current_setting('test.nivel1')::bigint,
     '2024-01-10'::date, '2024-01-15'::date, 'Titulo sancion TK89',
     'Descripcion sancion TK89') AS r), true);
SELECT set_config('test.san_creada',
  (SELECT id::text FROM public.sanciones
   WHERE empleado_id = current_setting('test.emp_sanc1')::bigint
     AND titulo = 'Titulo sancion TK89' ORDER BY id DESC LIMIT 1), true);
-- 52. Ejecutar devuelve la sancion exacta recien creada.
SELECT ok(
  (current_setting('test.ej_san1')::jsonb ->> 'error') IS NULL
  AND (current_setting('test.ej_san1')::jsonb ->> 'repetida') = 'false'
  AND (current_setting('test.ej_san1')::jsonb ->> 'id') = current_setting('test.san_creada')
  AND current_setting('test.san_creada') IS NOT NULL,
  'TK-89: ejecutar el registro devuelve el id de la sancion exacta creada'
);
-- 53. Negocio y consumo quedan enlazados en la misma transaccion.
SELECT ok(
  EXISTS (
    SELECT 1 FROM public.sanciones AS s
    WHERE s.id = current_setting('test.san_creada')::bigint
      AND s.empleado_id = current_setting('test.emp_sanc1')::bigint
      AND s.nivel_sancion_id = current_setting('test.nivel1')::bigint
      AND s.fecha_hecho = '2024-01-10'::date
      AND s.fecha_aplicacion = '2024-01-15'::date
      AND s.titulo = 'Titulo sancion TK89'
      AND s.descripcion = 'Descripcion sancion TK89'
      AND s.estado = 'VIGENTE'
  ) AND EXISTS (
    SELECT 1 FROM private.conexion_mcp_confirmaciones AS c
    JOIN private.conexion_mcp_operaciones AS o
      ON o.id = c.operacion_id AND o.operacion = 'ejecutar_registrar_sancion'
     AND o.clave_idempotencia = 'ejecutar-san-tk89'
     AND o.resultado_id = current_setting('test.san_creada')::bigint
    WHERE c.id = current_setting('test.conf_san1')::bigint
      AND c.estado = 'CONSUMIDA' AND c.consumida_en IS NOT NULL
  ),
  'TK-89: el registro ejecutado crea la sancion vigente y consume la confirmacion'
);
SELECT set_config('test.ej_san1_rep',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.registrar_sancion_mcp(
     current_setting('test.c_ok')::bigint, 'ejecutar-san-tk89',
     current_setting('test.huella1'), current_setting('test.corr16')::uuid,
     current_setting('test.conf_san1')::bigint,
     current_setting('test.emp_sanc1')::bigint, current_setting('test.nivel1')::bigint,
     '2024-01-10'::date, '2024-01-15'::date, 'Titulo sancion TK89',
     'Descripcion sancion TK89') AS r), true);
-- 54. Replay de ejecucion del registro.
SELECT ok(
  (current_setting('test.ej_san1_rep')::jsonb ->> 'error') IS NULL
  AND (current_setting('test.ej_san1_rep')::jsonb ->> 'repetida') = 'true'
  AND (current_setting('test.ej_san1_rep')::jsonb ->> 'id') = current_setting('test.san_creada')
  AND (SELECT count(*) FROM public.sanciones WHERE titulo = 'Titulo sancion TK89') = 1,
  'TK-89: repetir clave y huella al ejecutar el registro devuelve la misma sancion sin duplicar'
);
SAVEPOINT sp_san_otra_clave;
-- 55. Otra clave sobre la confirmacion consumida no crea otra sancion.
SELECT ok(EXISTS (
  SELECT 1 FROM private.registrar_sancion_mcp(current_setting('test.c_ok')::bigint,
    'ejecutar-san-otra89', current_setting('test.huella1'),
    current_setting('test.corr17')::uuid, current_setting('test.conf_san1')::bigint,
    current_setting('test.emp_sanc1')::bigint, current_setting('test.nivel1')::bigint,
    '2024-01-10'::date, '2024-01-15'::date, 'Titulo sancion TK89',
    'Descripcion sancion TK89') AS r
  WHERE r.error = 'MCP-CONFIRMACION-INVALIDA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: otra clave sobre el registro consumido se rechaza por la confirmacion');
ROLLBACK TO SAVEPOINT sp_san_otra_clave;
-- 56. Tras revertir, sin operacion nueva ni segunda sancion.
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'ejecutar-san-otra89')::text || '/' ||
  (SELECT count(*) FROM public.sanciones WHERE titulo = 'Titulo sancion TK89')::text,
  '0/1', 'TK-89: la otra clave del registro consumido no dejo operacion ni sancion'
);

-- =====================================================================
-- Registro: un error del negocio revierte reclamo y consumo juntos.
-- =====================================================================
SELECT set_config('test.prep_san_neg',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.preparar_registro_sancion_mcp(
     current_setting('test.c_ok')::bigint, 'preparar-san-neg89',
     current_setting('test.huella1'), current_setting('test.corr18')::uuid,
     current_setting('test.emp_sanc1')::bigint, current_setting('test.nivel1')::bigint,
     '2019-12-31'::date, '2020-06-01'::date, 'Negocio invalido TK89',
     'Descripcion invalida TK89') AS r), true);
SELECT set_config('test.conf_san_neg',
  (SELECT id::text FROM private.conexion_mcp_confirmaciones
   WHERE operacion = 'registrar_sancion'
     AND (resumen->>'titulo') = 'Negocio invalido TK89'), true);
-- 57. Preparar un registro con hecho anterior al ingreso igual prepara.
SELECT ok(
  (current_setting('test.prep_san_neg')::jsonb ->> 'error') IS NULL
  AND (current_setting('test.prep_san_neg')::jsonb ->> 'confirmacion_id')
        = current_setting('test.conf_san_neg'),
  'TK-89: preparar el registro invalido de negocio crea su confirmacion'
);
SELECT set_config('app.usuario_id', current_setting('test.admin'), true);
-- 58. Confirmarlo para poder ejecutar el intento que va a fallar.
SELECT is(
  private.confirmar_confirmacion_mcp(current_setting('test.conf_san_neg')::bigint),
  NULL, 'TK-89: el ADMIN confirma el registro invalido de negocio'
);
SELECT set_config('app.usuario_id', current_setting('test.rrhh'), true);
SAVEPOINT sp_san_negocio;
-- 59. El negocio devuelve su codigo con la confirmacion ya consumida.
SELECT ok(EXISTS (
  SELECT 1 FROM private.registrar_sancion_mcp(current_setting('test.c_ok')::bigint,
    'ejecutar-san-neg89', current_setting('test.huella1'),
    current_setting('test.corr19')::uuid, current_setting('test.conf_san_neg')::bigint,
    current_setting('test.emp_sanc1')::bigint, current_setting('test.nivel1')::bigint,
    '2019-12-31'::date, '2020-06-01'::date, 'Negocio invalido TK89',
    'Descripcion invalida TK89') AS r
  WHERE r.error = 'SAN-EMPLEADO-INACTIVO' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: ejecutar el registro invalido devuelve SAN-EMPLEADO-INACTIVO del negocio');
-- 60. Adentro del intento: consumo y reclamo visibles en la transaccion.
SELECT is(
  (SELECT estado FROM private.conexion_mcp_confirmaciones
   WHERE id = current_setting('test.conf_san_neg')::bigint)::text || '/' ||
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'ejecutar-san-neg89')::text,
  'CONSUMIDA/1', 'TK-89: adentro del intento la confirmacion quedo consumida y la clave reclamada'
);
ROLLBACK TO SAVEPOINT sp_san_negocio;
-- 61. Al revertir, reclamo y consumo desaparecen juntos.
SELECT is(
  (SELECT estado FROM private.conexion_mcp_confirmaciones
   WHERE id = current_setting('test.conf_san_neg')::bigint)::text || '/' ||
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'ejecutar-san-neg89')::text || '/' ||
  (SELECT count(*) FROM public.sanciones WHERE titulo = 'Negocio invalido TK89')::text,
  'CONFIRMADA/0/0', 'TK-89: tras revertir el error de negocio no quedan consumo, operacion ni sancion'
);

-- =====================================================================
-- Registro: objetivo cambiado (vigencia del nivel) antes de ejecutar.
-- =====================================================================
SELECT set_config('test.prep_san_obj',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.preparar_registro_sancion_mcp(
     current_setting('test.c_ok')::bigint, 'preparar-san-obj89',
     current_setting('test.huella1'), current_setting('test.corr20')::uuid,
     current_setting('test.emp_sanc2')::bigint, current_setting('test.nivel2')::bigint,
     '2024-01-10'::date, '2024-01-15'::date, 'Objetivo sancion TK89',
     'Descripcion objetivo registro TK89') AS r), true);
SELECT set_config('test.conf_san_obj',
  (SELECT id::text FROM private.conexion_mcp_confirmaciones
   WHERE operacion = 'registrar_sancion'
     AND (resumen->>'titulo') = 'Objetivo sancion TK89'), true);
-- 62. Preparar el registro cuyo nivel va a cambiar.
SELECT ok(
  (current_setting('test.prep_san_obj')::jsonb ->> 'error') IS NULL
  AND (current_setting('test.prep_san_obj')::jsonb ->> 'confirmacion_id')
        = current_setting('test.conf_san_obj'),
  'TK-89: preparar el registro del segundo legajo con el segundo nivel'
);
SELECT set_config('app.usuario_id', current_setting('test.admin'), true);
-- 63. Confirmarlo y cambiar la vigencia del nivel despues.
SELECT is(
  private.confirmar_confirmacion_mcp(current_setting('test.conf_san_obj')::bigint),
  NULL, 'TK-89: el ADMIN confirma el registro del objetivo cambiado'
);
SELECT set_config('app.usuario_id', current_setting('test.rrhh'), true);
UPDATE public.niveles_sancion SET vigencia_meses = 12
 WHERE id = current_setting('test.nivel2')::bigint;
SAVEPOINT sp_san_objetivo;
-- 64. Ejecutar con la vigencia cambiada no crea la sancion.
SELECT ok(EXISTS (
  SELECT 1 FROM private.registrar_sancion_mcp(current_setting('test.c_ok')::bigint,
    'ejecutar-san-obj89', current_setting('test.huella1'),
    current_setting('test.corr21')::uuid, current_setting('test.conf_san_obj')::bigint,
    current_setting('test.emp_sanc2')::bigint, current_setting('test.nivel2')::bigint,
    '2024-01-10'::date, '2024-01-15'::date, 'Objetivo sancion TK89',
    'Descripcion objetivo registro TK89') AS r
  WHERE r.error = 'MCP-CONFIRMACION-INVALIDA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: ejecutar el registro con la vigencia del nivel cambiada se rechaza');
ROLLBACK TO SAVEPOINT sp_san_objetivo;
-- 65. La confirmacion sigue confirmada y no nacio la sancion.
SELECT is(
  (SELECT estado FROM private.conexion_mcp_confirmaciones
   WHERE id = current_setting('test.conf_san_obj')::bigint)::text || '/' ||
  (SELECT count(*) FROM public.sanciones WHERE titulo = 'Objetivo sancion TK89')::text,
  'CONFIRMADA/0', 'TK-89: con el objetivo cambiado no hubo consumo ni sancion del registro'
);

-- =====================================================================
-- Anulacion: preparar por RRHH, confirmar por ADMIN, ejecutar por
-- RRHH con el negocio de anulacion y replay idempotente.
-- =====================================================================
SELECT set_config('test.prep_anul1',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.preparar_anulacion_sancion_mcp(
     current_setting('test.c_ok')::bigint, 'preparar-anul-tk89',
     current_setting('test.huella1'), current_setting('test.corr22')::uuid,
     current_setting('test.san1')::bigint, 'Error de carga TK89') AS r), true);
SELECT set_config('test.conf_anul1',
  (SELECT id::text FROM private.conexion_mcp_confirmaciones
   WHERE operacion = 'anular_sancion'
     AND (resumen->>'sancionId')::bigint = current_setting('test.san1')::bigint
   ORDER BY id DESC LIMIT 1), true);
-- 66. Preparar la anulacion crea la PENDIENTE con sancion y motivo.
SELECT ok(
  (current_setting('test.prep_anul1')::jsonb ->> 'error') IS NULL
  AND (current_setting('test.prep_anul1')::jsonb ->> 'repetida') = 'false'
  AND (current_setting('test.prep_anul1')::jsonb ->> 'confirmacion_id')
        = current_setting('test.conf_anul1')
  AND EXISTS (
    SELECT 1 FROM private.conexion_mcp_confirmaciones AS c
    WHERE c.id = current_setting('test.conf_anul1')::bigint
      AND c.operacion = 'anular_sancion' AND c.estado = 'PENDIENTE'
      AND c.huella_objetivo ~ '^[0-9a-f]{64}$'
      AND (c.resumen->>'sancionId')::bigint = current_setting('test.san1')::bigint
      AND (c.resumen->>'empleadoId')::bigint = current_setting('test.emp_sanc1')::bigint
      AND (c.resumen->>'nombreCompleto') = 'Sancion Uno TK89'
      AND (c.resumen->>'nivelCodigo') = 'TK89N1'
      AND (c.resumen->>'titulo') = 'Anulable TK89'
      AND (c.resumen->>'fechaHecho') = '2024-01-10'
      AND (c.resumen->>'fechaAplicacion') = '2024-01-15'
      AND (c.resumen->>'motivo') = 'Error de carga TK89'
  ),
  'TK-89: preparar una anulacion crea la pendiente con sancion, empleado, nivel, titulo, fechas y motivo'
);
SELECT set_config('test.prep_anul1_rep',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.preparar_anulacion_sancion_mcp(
     current_setting('test.c_ok')::bigint, 'preparar-anul-tk89',
     current_setting('test.huella1'), current_setting('test.corr23')::uuid,
     current_setting('test.san1')::bigint, 'Error de carga TK89') AS r), true);
-- 67. Replay de preparar la anulacion.
SELECT ok(
  (current_setting('test.prep_anul1_rep')::jsonb ->> 'error') IS NULL
  AND (current_setting('test.prep_anul1_rep')::jsonb ->> 'repetida') = 'true'
  AND (current_setting('test.prep_anul1_rep')::jsonb ->> 'confirmacion_id')
        = current_setting('test.conf_anul1')
  AND (SELECT count(*) FROM private.conexion_mcp_confirmaciones
       WHERE operacion = 'anular_sancion'
         AND (resumen->>'sancionId')::bigint = current_setting('test.san1')::bigint) = 1,
  'TK-89: repetir la preparacion de la anulacion devuelve la misma confirmacion'
);
SELECT set_config('app.usuario_id', current_setting('test.admin'), true);
-- 68. El ADMIN confirma la web una anulacion que el no podria preparar.
SELECT is(
  private.confirmar_confirmacion_mcp(current_setting('test.conf_anul1')::bigint),
  NULL, 'TK-89: el ADMIN confirma la anulacion preparada por RRHH'
);
SELECT set_config('app.usuario_id', current_setting('test.rrhh'), true);
SELECT set_config('test.ej_anul1',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.anular_sancion_mcp(
     current_setting('test.c_ok')::bigint, 'ejecutar-anul-tk89',
     current_setting('test.huella1'), current_setting('test.corr24')::uuid,
     current_setting('test.conf_anul1')::bigint,
     current_setting('test.san1')::bigint, 'Error de carga TK89') AS r), true);
-- 69. Ejecutar la anulacion devuelve el id y el estado ANULADA.
SELECT ok(
  (current_setting('test.ej_anul1')::jsonb ->> 'error') IS NULL
  AND (current_setting('test.ej_anul1')::jsonb ->> 'repetida') = 'false'
  AND (current_setting('test.ej_anul1')::jsonb ->> 'id') = current_setting('test.san1')
  AND (current_setting('test.ej_anul1')::jsonb ->> 'estado') = 'ANULADA',
  'TK-89: ejecutar la anulacion confirmada devuelve la sancion anulada'
);
-- 70. El negocio anulo y la confirmacion quedo consumida y enlazada.
SELECT ok(
  EXISTS (
    SELECT 1 FROM public.sanciones AS s
    WHERE s.id = current_setting('test.san1')::bigint
      AND s.estado = 'ANULADA' AND s.motivo_anulacion = 'Error de carga TK89'
      AND s.anulada_por = current_setting('test.rrhh')::uuid
  ) AND EXISTS (
    SELECT 1 FROM private.conexion_mcp_confirmaciones AS c
    JOIN private.conexion_mcp_operaciones AS o
      ON o.id = c.operacion_id AND o.operacion = 'ejecutar_anular_sancion'
     AND o.clave_idempotencia = 'ejecutar-anul-tk89'
     AND o.resultado_id = current_setting('test.san1')::bigint
    WHERE c.id = current_setting('test.conf_anul1')::bigint
      AND c.estado = 'CONSUMIDA' AND c.consumida_en IS NOT NULL
  ),
  'TK-89: la anulacion ejecutada guarda motivo y responsable y consume la confirmacion'
);
SELECT set_config('test.ej_anul1_rep',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.anular_sancion_mcp(
     current_setting('test.c_ok')::bigint, 'ejecutar-anul-tk89',
     current_setting('test.huella1'), current_setting('test.corr25')::uuid,
     current_setting('test.conf_anul1')::bigint,
     current_setting('test.san1')::bigint, 'Error de carga TK89') AS r), true);
-- 71. Replay de ejecucion de la anulacion.
SELECT ok(
  (current_setting('test.ej_anul1_rep')::jsonb ->> 'error') IS NULL
  AND (current_setting('test.ej_anul1_rep')::jsonb ->> 'repetida') = 'true'
  AND (current_setting('test.ej_anul1_rep')::jsonb ->> 'id') = current_setting('test.san1')
  AND (current_setting('test.ej_anul1_rep')::jsonb ->> 'estado') = 'ANULADA'
  AND (SELECT count(*) FROM private.conexion_mcp_operaciones
       WHERE clave_idempotencia = 'ejecutar-anul-tk89') = 1,
  'TK-89: repetir clave y huella al ejecutar la anulacion devuelve el resultado sin consumir otra vez'
);
SAVEPOINT sp_anul_otra_clave;
-- 72. Otra clave sobre la anulacion consumida se rechaza.
SELECT ok(EXISTS (
  SELECT 1 FROM private.anular_sancion_mcp(current_setting('test.c_ok')::bigint,
    'ejecutar-anul-otra89', current_setting('test.huella1'),
    current_setting('test.corr26')::uuid, current_setting('test.conf_anul1')::bigint,
    current_setting('test.san1')::bigint, 'Error de carga TK89') AS r
  WHERE r.error = 'MCP-CONFIRMACION-INVALIDA' AND r.id IS NULL AND NOT r.repetida
    AND r.estado IS NULL
), 'TK-89: otra clave sobre la anulacion consumida se rechaza por la confirmacion');
ROLLBACK TO SAVEPOINT sp_anul_otra_clave;
-- 73. Tras revertir, sin operacion nueva y la sancion sigue anulada.
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'ejecutar-anul-otra89')::text || '/' ||
  (SELECT estado::text FROM public.sanciones
   WHERE id = current_setting('test.san1')::bigint),
  '0/ANULADA', 'TK-89: la otra clave de la anulacion no dejo operacion y la sancion sigue anulada'
);

-- =====================================================================
-- Anulacion: objetivo cambiado (titulo) entre confirmar y ejecutar.
-- =====================================================================
SELECT set_config('test.prep_anul2',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.preparar_anulacion_sancion_mcp(
     current_setting('test.c_ok')::bigint, 'preparar-anul-obj89',
     current_setting('test.huella1'), current_setting('test.corr27')::uuid,
     current_setting('test.san2')::bigint, 'Error de carga TK89') AS r), true);
SELECT set_config('test.conf_anul2',
  (SELECT id::text FROM private.conexion_mcp_confirmaciones
   WHERE operacion = 'anular_sancion'
     AND (resumen->>'sancionId')::bigint = current_setting('test.san2')::bigint
   ORDER BY id DESC LIMIT 1), true);
-- 74. Preparar la segunda anulacion.
SELECT ok(
  (current_setting('test.prep_anul2')::jsonb ->> 'error') IS NULL
  AND (current_setting('test.prep_anul2')::jsonb ->> 'confirmacion_id')
        = current_setting('test.conf_anul2'),
  'TK-89: preparar la segunda anulacion crea su confirmacion'
);
SELECT set_config('app.usuario_id', current_setting('test.admin'), true);
-- 75. Confirmarla y cambiar el titulo de la sancion despues.
SELECT is(
  private.confirmar_confirmacion_mcp(current_setting('test.conf_anul2')::bigint),
  NULL, 'TK-89: el ADMIN confirma la segunda anulacion'
);
SELECT set_config('app.usuario_id', current_setting('test.rrhh'), true);
UPDATE public.sanciones
   SET titulo = pg_catalog.btrim(titulo) || ' X'
 WHERE id = current_setting('test.san2')::bigint;
SAVEPOINT sp_anul_objetivo;
-- 76. Ejecutar con el titulo cambiado no anula ni consume.
SELECT ok(EXISTS (
  SELECT 1 FROM private.anular_sancion_mcp(current_setting('test.c_ok')::bigint,
    'ejecutar-anul-obj89', current_setting('test.huella1'),
    current_setting('test.corr28')::uuid, current_setting('test.conf_anul2')::bigint,
    current_setting('test.san2')::bigint, 'Error de carga TK89') AS r
  WHERE r.error = 'MCP-CONFIRMACION-INVALIDA' AND r.id IS NULL AND NOT r.repetida
    AND r.estado IS NULL
), 'TK-89: ejecutar la anulacion con el objetivo cambiado se rechaza');
ROLLBACK TO SAVEPOINT sp_anul_objetivo;
-- 77. La sancion sigue vigente y la confirmacion sigue confirmada.
SELECT is(
  (SELECT estado FROM private.conexion_mcp_confirmaciones
   WHERE id = current_setting('test.conf_anul2')::bigint)::text || '/' ||
  (SELECT estado::text FROM public.sanciones
   WHERE id = current_setting('test.san2')::bigint),
  'CONFIRMADA/VIGENTE', 'TK-89: con el objetivo cambiado la anulacion no consumo ni anulo'
);

-- 78. Auditoria OK y REPETIDA de las seis operaciones (preparar y
--     ejecutar de cada flujo) en la misma conexion.
SELECT ok(
  EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP'
            AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'preparar_registrar_baja'
            AND a.datos_nuevos->>'resultado' = 'OK'
            AND a.datos_nuevos->>'correlacion' = current_setting('test.corr01')
            AND a.datos_nuevos->>'registro' = 'personal')
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP'
            AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'preparar_registrar_baja'
            AND a.datos_nuevos->>'resultado' = 'REPETIDA'
            AND a.datos_nuevos->>'correlacion' = current_setting('test.corr02'))
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP'
            AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'ejecutar_registrar_baja'
            AND a.datos_nuevos->>'resultado' = 'OK'
            AND a.datos_nuevos->>'correlacion' = current_setting('test.corr05'))
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP'
            AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'ejecutar_registrar_baja'
            AND a.datos_nuevos->>'resultado' = 'REPETIDA'
            AND a.datos_nuevos->>'correlacion' = current_setting('test.corr06'))
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP'
            AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'preparar_registrar_sancion'
            AND a.datos_nuevos->>'resultado' = 'OK'
            AND a.datos_nuevos->>'correlacion' = current_setting('test.corr13')
            AND a.datos_nuevos->>'registro' = 'sanciones')
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP'
            AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'preparar_registrar_sancion'
            AND a.datos_nuevos->>'resultado' = 'REPETIDA'
            AND a.datos_nuevos->>'correlacion' = current_setting('test.corr14'))
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP'
            AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'ejecutar_registrar_sancion'
            AND a.datos_nuevos->>'resultado' = 'OK'
            AND a.datos_nuevos->>'correlacion' = current_setting('test.corr15'))
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP'
            AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'ejecutar_registrar_sancion'
            AND a.datos_nuevos->>'resultado' = 'REPETIDA'
            AND a.datos_nuevos->>'correlacion' = current_setting('test.corr16'))
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP'
            AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'preparar_anular_sancion'
            AND a.datos_nuevos->>'resultado' = 'OK'
            AND a.datos_nuevos->>'correlacion' = current_setting('test.corr22')
            AND a.datos_nuevos->>'registro' = 'sanciones')
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP'
            AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'preparar_anular_sancion'
            AND a.datos_nuevos->>'resultado' = 'REPETIDA'
            AND a.datos_nuevos->>'correlacion' = current_setting('test.corr23'))
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP'
            AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'ejecutar_anular_sancion'
            AND a.datos_nuevos->>'resultado' = 'OK'
            AND a.datos_nuevos->>'correlacion' = current_setting('test.corr24'))
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP'
            AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'ejecutar_anular_sancion'
            AND a.datos_nuevos->>'resultado' = 'REPETIDA'
            AND a.datos_nuevos->>'correlacion' = current_setting('test.corr25')),
  'TK-89: preparar y ejecutar de los tres flujos quedan auditados OK y REPETIDA en la misma transaccion'
);
-- 79. Ningun resumen lleva DNI ni el documento del legajo.
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_confirmaciones
   WHERE resumen ? 'dni' OR resumen::text LIKE '%99189201%'
      OR resumen::text LIKE '%99189202%' OR resumen::text LIKE '%99189203%'
      OR resumen::text LIKE '%99189204%')::text,
  '0', 'TK-89: ningun resumen de confirmacion contiene DNI ni el documento del legajo'
);
-- 80. El replay de preparar devuelve lo guardado aun con el legajo ya
-- dado de baja (no revalida el objetivo actual).
SELECT ok(EXISTS (
  SELECT 1 FROM private.preparar_baja_mcp(current_setting('test.c_ok')::bigint,
    'preparar-baja-tk89', current_setting('test.huella1'),
    current_setting('test.corr29')::uuid,
    current_setting('test.emp_baja1')::bigint, '2025-06-30'::date,
    'Renuncia TK89') AS r
  WHERE r.error IS NULL AND r.repetida
    AND r.confirmacion_id = current_setting('test.conf_baja1')::bigint
    AND (r.resumen->>'empleadoId')::bigint = current_setting('test.emp_baja1')::bigint
    AND r.expira_en IS NOT NULL
), 'TK-89: repetir la preparacion de la baja ya ejecutada devuelve la misma confirmacion guardada');

SELECT * FROM finish();
ROLLBACK;
