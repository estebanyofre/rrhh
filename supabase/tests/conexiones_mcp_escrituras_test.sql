BEGIN;
SELECT plan(46);

-- TK-89: escrituras MCP con idempotencia. La reclamacion de la clave,
-- el negocio (private.guardar_calendario_empresa) y la auditoria de la
-- operacion quedan en la misma transaccion: si el negocio devuelve un
-- codigo (p. ej. FER-CALENDARIO-DUPLICADO por una clave distinta para
-- una fecha ya cargada) o la auditoria no se registra, la funcion
-- devuelve el codigo y el llamador hace rollback de todo (en TS lo
-- hace Drizzle al lanzar DomainError dentro de la transaccion). En
-- este pgTAP ese rollback se simula con SAVEPOINT/ROLLBACK TO
-- SAVEPOINT; el rollback real tras commit lo prueba la integracion.
-- Un replay con la misma clave y huella devuelve el resultado ya
-- guardado sin volver a ejecutar el negocio y audita REPETIDA; con
-- otra huella hay conflicto y tampoco se ejecuta el negocio.
-- private.exigir_escritura_conexion_mcp es la puerta comun: conexion
-- ACTIVA, no vencida, puede_conectar y permite_escritura, evidencia
-- de sesion web vigente (anclas de doble factor incluidas), tupla
-- actor/empresa exacta y el permiso pedido tanto en la conexion como
-- en el actor actual.

SELECT set_config('test.demo1',
  (SELECT id::text FROM public.empresas WHERE nombre = 'RRHH Demo S.A.'), true);
SELECT set_config('test.demo2',
  (SELECT id::text FROM public.empresas WHERE nombre = 'Segunda Demo S.A.'), true);
SELECT set_config('test.admin', '00000000-0000-4000-8000-000000000101', true);
SELECT set_config('test.rrhh', '00000000-0000-4000-8000-000000000102', true);
SELECT set_config('test.empleado', '00000000-0000-4000-8000-000000000105', true);
SELECT set_config('test.huella1', repeat('ab', 32), true);
SELECT set_config('test.huella2', repeat('cd', 32), true);
SELECT set_config('test.corr1', 'd1111111-1111-4111-8111-111111111111', true);
SELECT set_config('test.corr_rep', 'd2222222-2222-4222-8222-222222222222', true);
SELECT set_config('test.corr_conf', 'd3333333-3333-4333-8333-333333333333', true);
SELECT set_config('test.corr_dup', 'd4444444-4444-4444-8444-444444444444', true);
SELECT set_config('test.corr_atom', 'd5555555-5555-4555-8555-555555555555', true);
SELECT set_config('test.corr_inv', 'd6666666-6666-4666-8666-666666666666', true);
SELECT set_config('test.corr_nombre', 'd7777777-7777-4777-8777-777777777777', true);
SELECT set_config('test.factor_admin', 'c1111111-1111-4111-8111-111111111111', true);
SELECT set_config('test.s_web_rrhh', 'a2222222-2222-4222-8222-222222222222', true);
SELECT set_config('test.s_web_admin', 'a1111111-1111-4111-8111-111111111111', true);
SELECT set_config('test.s_web_emp', 'a3333333-3333-4333-8333-433333333333', true);

-- La conexion de la otra empresa es del mismo titular (RRHH), para
-- aislar el rechazo por empresa exacta del de usuario cruzado.
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT current_setting('test.demo2')::bigint, current_setting('test.rrhh')::uuid,
       p.id, true, 'ACTIVA'
FROM public.perfiles AS p
WHERE p.codigo = 'RRHH'
ON CONFLICT (empresa_id, usuario_id) DO UPDATE
  SET perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'ACTIVA';

INSERT INTO auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at, secret)
VALUES (current_setting('test.factor_admin')::uuid, current_setting('test.admin')::uuid,
        'totp', 'verified', statement_timestamp(), statement_timestamp(), 'secreto');

INSERT INTO private.conexiones_mcp
  (empresa_id, usuario_id, integracion, nombre, tipo, estado, puede_conectar,
   permite_escritura, huella_clave, expira_en, revocado_en)
VALUES
  (current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
   'script', 'Escritura RRHH demo1', 'CLAVE', 'ACTIVA', true, true,
   repeat('a', 64), statement_timestamp() + interval '1 day', NULL),
  (current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
   'script', 'Sin escritura', 'CLAVE', 'ACTIVA', true, false,
   repeat('b', 64), statement_timestamp() + interval '1 day', NULL),
  (current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
   'script', 'Sin feriados en conexion', 'CLAVE', 'ACTIVA', true, true,
   repeat('c', 64), statement_timestamp() + interval '1 day', NULL),
  (current_setting('test.demo1')::bigint, current_setting('test.empleado')::uuid,
   'script', 'Escritura empleado', 'CLAVE', 'ACTIVA', true, true,
   repeat('d', 64), statement_timestamp() + interval '1 day', NULL),
  (current_setting('test.demo2')::bigint, current_setting('test.rrhh')::uuid,
   'script', 'Escritura RRHH demo2', 'CLAVE', 'ACTIVA', true, true,
   repeat('e', 64), statement_timestamp() + interval '1 day', NULL),
  (current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
   'script', 'Revocada', 'CLAVE', 'REVOCADA', true, true,
   repeat('f', 64), statement_timestamp() + interval '1 day', statement_timestamp()),
  (current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
   'script', 'Vencida', 'CLAVE', 'ACTIVA', true, true,
   repeat('1', 64), statement_timestamp() - interval '1 day', NULL),
  (current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
   'script', 'Sin evidencia', 'CLAVE', 'ACTIVA', true, true,
   repeat('2', 64), statement_timestamp() + interval '1 day', NULL),
  (current_setting('test.demo1')::bigint, current_setting('test.admin')::uuid,
   'script', 'Con doble factor', 'CLAVE', 'ACTIVA', true, true,
   repeat('3', 64), statement_timestamp() + interval '1 day', NULL),
  (current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
   'script', 'No puede conectar', 'CLAVE', 'ACTIVA', false, false,
   repeat('4', 64), statement_timestamp() + interval '1 day', NULL);
SELECT set_config('test.c_ok',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('a', 64)), true);
SELECT set_config('test.c_sin_esc',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('b', 64)), true);
SELECT set_config('test.c_sin_perm',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('c', 64)), true);
SELECT set_config('test.c_emp',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('d', 64)), true);
SELECT set_config('test.c_demo2',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('e', 64)), true);
SELECT set_config('test.c_rev',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('f', 64)), true);
SELECT set_config('test.c_exp',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('1', 64)), true);
SELECT set_config('test.c_sin_ev',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('2', 64)), true);
SELECT set_config('test.c_factor',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('3', 64)), true);
SELECT set_config('test.c_no_conn',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('4', 64)), true);

-- Permiso feriados:administrar en todas menos en la que debe carecer
-- de el en la conexion (esa tiene personal:leer).
INSERT INTO private.conexion_mcp_permisos (conexion_id, permiso_id)
SELECT v.conexion_id, p.id
FROM (VALUES
  (current_setting('test.c_ok')::bigint),
  (current_setting('test.c_sin_esc')::bigint),
  (current_setting('test.c_emp')::bigint),
  (current_setting('test.c_demo2')::bigint),
  (current_setting('test.c_rev')::bigint),
  (current_setting('test.c_exp')::bigint),
  (current_setting('test.c_sin_ev')::bigint),
  (current_setting('test.c_factor')::bigint),
  (current_setting('test.c_no_conn')::bigint)
) AS v(conexion_id)
JOIN public.permisos AS p ON p.codigo = 'feriados:administrar';
INSERT INTO private.conexion_mcp_permisos (conexion_id, permiso_id)
SELECT current_setting('test.c_sin_perm')::bigint, p.id
FROM public.permisos AS p
WHERE p.codigo = 'personal:leer';

-- Evidencia vigente para todas menos la de sin evidencia. La del
-- ADMIN fotografia su doble factor; el resto, la ausencia de factor.
INSERT INTO private.evidencia_sesion_web_mcp
  (conexion_id, empresa_id, usuario_id, sesion_origen_id, tenia_doble_factor,
   factor_id, sesion_origen_aal2)
VALUES
  (current_setting('test.c_ok')::bigint, current_setting('test.demo1')::bigint,
   current_setting('test.rrhh')::uuid, current_setting('test.s_web_rrhh')::uuid, false, NULL, false),
  (current_setting('test.c_sin_esc')::bigint, current_setting('test.demo1')::bigint,
   current_setting('test.rrhh')::uuid, current_setting('test.s_web_rrhh')::uuid, false, NULL, false),
  (current_setting('test.c_sin_perm')::bigint, current_setting('test.demo1')::bigint,
   current_setting('test.rrhh')::uuid, current_setting('test.s_web_rrhh')::uuid, false, NULL, false),
  (current_setting('test.c_emp')::bigint, current_setting('test.demo1')::bigint,
   current_setting('test.empleado')::uuid, current_setting('test.s_web_emp')::uuid, false, NULL, false),
  (current_setting('test.c_demo2')::bigint, current_setting('test.demo2')::bigint,
   current_setting('test.rrhh')::uuid, current_setting('test.s_web_rrhh')::uuid, false, NULL, false),
  (current_setting('test.c_rev')::bigint, current_setting('test.demo1')::bigint,
   current_setting('test.rrhh')::uuid, current_setting('test.s_web_rrhh')::uuid, false, NULL, false),
  (current_setting('test.c_exp')::bigint, current_setting('test.demo1')::bigint,
   current_setting('test.rrhh')::uuid, current_setting('test.s_web_rrhh')::uuid, false, NULL, false),
  (current_setting('test.c_no_conn')::bigint, current_setting('test.demo1')::bigint,
   current_setting('test.rrhh')::uuid, current_setting('test.s_web_rrhh')::uuid, false, NULL, false),
  (current_setting('test.c_factor')::bigint, current_setting('test.demo1')::bigint,
   current_setting('test.admin')::uuid, current_setting('test.s_web_admin')::uuid, true,
   current_setting('test.factor_admin')::uuid, true);

-- 1. Minima autoridad: solo EXECUTE para rrhh_app en ambas funciones;
--    la tabla de operaciones y la auditoria sin acceso directo, y la
--    unicidad (conexion, operacion, clave) declarada.
SELECT ok(
  pg_catalog.to_regclass('private.conexion_mcp_operaciones') IS NOT NULL
  AND (SELECT relrowsecurity FROM pg_class WHERE oid = 'private.conexion_mcp_operaciones'::regclass)
  AND NOT has_table_privilege('rrhh_app', 'private.conexion_mcp_operaciones', 'SELECT')
  AND NOT has_table_privilege('rrhh_app', 'private.conexion_mcp_operaciones', 'INSERT')
  AND NOT has_table_privilege('rrhh_app', 'private.conexion_mcp_operaciones', 'UPDATE')
  AND NOT has_table_privilege('rrhh_app', 'private.conexion_mcp_operaciones', 'DELETE')
  AND NOT has_table_privilege('anon', 'private.conexion_mcp_operaciones', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'private.conexion_mcp_operaciones', 'SELECT')
  AND NOT has_table_privilege('service_role', 'private.conexion_mcp_operaciones', 'SELECT')
  AND has_function_privilege('rrhh_app', 'private.exigir_escritura_conexion_mcp(bigint, text)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.guardar_dia_calendario_mcp(bigint, text, text, uuid, date, text, public.calendario_tipo, boolean)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'private.exigir_escritura_conexion_mcp(bigint, text)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'private.exigir_escritura_conexion_mcp(bigint, text)', 'EXECUTE')
  AND NOT has_function_privilege('service_role', 'private.exigir_escritura_conexion_mcp(bigint, text)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'private.guardar_dia_calendario_mcp(bigint, text, text, uuid, date, text, public.calendario_tipo, boolean)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'private.guardar_dia_calendario_mcp(bigint, text, text, uuid, date, text, public.calendario_tipo, boolean)', 'EXECUTE')
  AND NOT has_function_privilege('service_role', 'private.guardar_dia_calendario_mcp(bigint, text, text, uuid, date, text, public.calendario_tipo, boolean)', 'EXECUTE')
  AND EXISTS (
    SELECT 1 FROM pg_constraint AS con
    WHERE con.conrelid = 'private.conexion_mcp_operaciones'::regclass
      AND con.contype = 'u'
      AND con.conname = 'conexion_mcp_operaciones_clave_unica'
  ),
  'TK-89: operaciones solo EXECUTE rrhh_app, sin CRUD directo y con unique (conexion, operacion, clave)'
);

-- Puerta de escritura (actor RRHH en su empresa exacta): pasa solo
-- con conexion activa, escritura, evidencia y permiso en ambos lados.
SELECT set_config('app.usuario_id', current_setting('test.rrhh'), true);
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);
SELECT is(
  private.exigir_escritura_conexion_mcp(current_setting('test.c_ok')::bigint, 'feriados:administrar'),
  NULL, 'TK-89: la conexion de escritura con permiso en conexion y actor pasa la puerta'
);
SELECT is(
  private.exigir_escritura_conexion_mcp(current_setting('test.c_sin_esc')::bigint, 'feriados:administrar'),
  'MCP-ESCRITURA-NO-AUTORIZADA', 'TK-89: sin permite_escritura no pasa la puerta de escritura'
);
SELECT is(
  private.exigir_escritura_conexion_mcp(current_setting('test.c_sin_perm')::bigint, 'feriados:administrar'),
  'AUT-SIN-PERMISO', 'TK-89: el permiso ausente en la conexion no pasa aunque el actor lo tenga'
);
SELECT is(
  private.exigir_escritura_conexion_mcp(current_setting('test.c_ok')::bigint, 'permiso:inexistente'),
  'AUT-SIN-PERMISO', 'TK-89: un permiso invalido o inexistente no pasa la puerta'
);
SELECT is(
  private.exigir_escritura_conexion_mcp(current_setting('test.c_ok')::bigint, NULL),
  'AUT-SIN-PERMISO', 'TK-89: sin permiso pedido no pasa la puerta'
);
SELECT is(
  private.exigir_escritura_conexion_mcp(current_setting('test.c_demo2')::bigint, 'feriados:administrar'),
  'AUT-FUERA-DE-ALCANCE', 'TK-89: la conexion de otra empresa exacta del mismo titular no pasa'
);
SELECT is(
  private.exigir_escritura_conexion_mcp(current_setting('test.c_rev')::bigint, 'feriados:administrar'),
  'MCP-CONEXION-NO-AUTORIZADA', 'TK-89: una conexion revocada no pasa la puerta'
);
SELECT is(
  private.exigir_escritura_conexion_mcp(current_setting('test.c_exp')::bigint, 'feriados:administrar'),
  'MCP-CONEXION-NO-AUTORIZADA', 'TK-89: una conexion vencida no pasa la puerta'
);
SELECT is(
  private.exigir_escritura_conexion_mcp(current_setting('test.c_sin_ev')::bigint, 'feriados:administrar'),
  'MCP-CONEXION-NO-AUTORIZADA', 'TK-89: sin evidencia de sesion web vigente no pasa la puerta'
);
SELECT is(
  private.exigir_escritura_conexion_mcp(current_setting('test.c_no_conn')::bigint, 'feriados:administrar'),
  'MCP-CONEXION-NO-AUTORIZADA', 'TK-89: sin puede_conectar no pasa la puerta'
);
SELECT is(
  private.exigir_escritura_conexion_mcp(NULL::bigint, 'feriados:administrar'),
  'MCP-CONEXION-NO-AUTORIZADA', 'TK-89: sin conexion no pasa la puerta'
);
SELECT is(
  private.exigir_escritura_conexion_mcp(999999999::bigint, 'feriados:administrar'),
  'MCP-CONEXION-NO-AUTORIZADA', 'TK-89: una conexion inexistente no pasa la puerta'
);

-- El permiso debe estar tambien en el actor actual.
SELECT set_config('app.usuario_id', current_setting('test.empleado'), true);
SELECT is(
  private.exigir_escritura_conexion_mcp(current_setting('test.c_emp')::bigint, 'feriados:administrar'),
  'AUT-SIN-PERMISO', 'TK-89: el permiso en la conexion no alcanza si el actor titular no lo tiene hoy'
);

-- Usuario cruzado y ancla de doble factor (ADMIN con factor).
SELECT set_config('app.usuario_id', current_setting('test.admin'), true);
SELECT is(
  private.exigir_escritura_conexion_mcp(current_setting('test.c_ok')::bigint, 'feriados:administrar'),
  'MCP-CONEXION-NO-AUTORIZADA', 'TK-89: la conexion de otro usuario no pasa con el actor cruzado'
);
SELECT is(
  private.exigir_escritura_conexion_mcp(current_setting('test.c_factor')::bigint, 'feriados:administrar'),
  NULL, 'TK-89: con el factor fotografiado vigente la puerta pasa'
);
DELETE FROM auth.mfa_factors WHERE id = current_setting('test.factor_admin')::uuid;
SELECT is(
  private.exigir_escritura_conexion_mcp(current_setting('test.c_factor')::bigint, 'feriados:administrar'),
  'MCP-CONEXION-NO-AUTORIZADA', 'TK-89: al perder el factor fotografiado la evidencia deja de ser vigente'
);

-- Sellos invalidos: clave de 8 a 128 con forma simple, huella hex64
-- en minusculas y correlacion uuid no nula ni ceros. Nada de esto
-- reclama la clave ni crea el dia.
SELECT set_config('app.usuario_id', current_setting('test.rrhh'), true);
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_dia_calendario_mcp(current_setting('test.c_ok')::bigint,
    'corta', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    '2026-12-25'::date, 'Navidad', 'FERIADO_NACIONAL'::public.calendario_tipo, false) AS r
  WHERE r.error = 'MCP-CLAVE-IDEMPOTENCIA-INVALIDA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: una clave de menos de 8 caracteres se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_dia_calendario_mcp(current_setting('test.c_ok')::bigint,
    'clave mala!', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    '2026-12-25'::date, 'Navidad', 'FERIADO_NACIONAL'::public.calendario_tipo, false) AS r
  WHERE r.error = 'MCP-CLAVE-IDEMPOTENCIA-INVALIDA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: una clave con espacios o signos se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_dia_calendario_mcp(current_setting('test.c_ok')::bigint,
    repeat('a', 129), current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    '2026-12-25'::date, 'Navidad', 'FERIADO_NACIONAL'::public.calendario_tipo, false) AS r
  WHERE r.error = 'MCP-CLAVE-IDEMPOTENCIA-INVALIDA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: una clave de mas de 128 caracteres se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_dia_calendario_mcp(current_setting('test.c_ok')::bigint,
    'navidad-2026-clave', repeat('g', 64), current_setting('test.corr_inv')::uuid,
    '2026-12-25'::date, 'Navidad', 'FERIADO_NACIONAL'::public.calendario_tipo, false) AS r
  WHERE r.error = 'MCP-HUELLA-INVALIDA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: una huella que no es hex64 se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_dia_calendario_mcp(current_setting('test.c_ok')::bigint,
    'navidad-2026-clave', repeat('AB', 32), current_setting('test.corr_inv')::uuid,
    '2026-12-25'::date, 'Navidad', 'FERIADO_NACIONAL'::public.calendario_tipo, false) AS r
  WHERE r.error = 'MCP-HUELLA-INVALIDA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: una huella hex64 en mayusculas se rechaza (formato canonico en minusculas)');
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_dia_calendario_mcp(current_setting('test.c_ok')::bigint,
    'navidad-2026-clave', current_setting('test.huella1'),
    '00000000-0000-0000-0000-000000000000'::uuid,
    '2026-12-25'::date, 'Navidad', 'FERIADO_NACIONAL'::public.calendario_tipo, false) AS r
  WHERE r.error = 'MCP-CORRELACION-INVALIDA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: una correlacion uuid de ceros se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_dia_calendario_mcp(current_setting('test.c_ok')::bigint,
    'navidad-2026-clave', current_setting('test.huella1'), NULL::uuid,
    '2026-12-25'::date, 'Navidad', 'FERIADO_NACIONAL'::public.calendario_tipo, false) AS r
  WHERE r.error = 'MCP-CORRELACION-INVALIDA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: sin correlacion se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_dia_calendario_mcp(current_setting('test.c_sin_esc')::bigint,
    'navidad-2026-clave', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    '2026-12-25'::date, 'Navidad', 'FERIADO_NACIONAL'::public.calendario_tipo, false) AS r
  WHERE r.error = 'MCP-ESCRITURA-NO-AUTORIZADA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: guardar por una conexion sin escritura se rechaza en la puerta, sin reclamar la clave');
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones)::text || '/' ||
  (SELECT count(*) FROM public.calendario_empresa
   WHERE empresa_id = current_setting('test.demo1')::bigint AND fecha = '2026-12-25'::date)::text,
  '0/0', 'TK-89: ningun sello invalido dejo operacion reclamada ni dia cargado'
);

-- Escritura valida: reclama la clave, carga el dia por el negocio y
-- audita OK, todo en la misma transaccion.
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_dia_calendario_mcp(current_setting('test.c_ok')::bigint,
    'navidad-2026-clave', current_setting('test.huella1'), current_setting('test.corr1')::uuid,
    '2026-12-25'::date, 'Navidad', 'FERIADO_NACIONAL'::public.calendario_tipo, false) AS r
  WHERE r.error IS NULL AND NOT r.repetida AND r.id IS NOT NULL
    AND r.fecha = '2026-12-25'::date AND r.nombre = 'Navidad' AND r.tipo = 'FERIADO_NACIONAL'
), 'TK-89: guardar un dia por MCP devuelve el dia nuevo sin error y sin marcar repetida');
SELECT set_config('test.cal1',
  (SELECT id::text FROM public.calendario_empresa
   WHERE empresa_id = current_setting('test.demo1')::bigint AND fecha = '2026-12-25'::date), true);
SELECT ok(EXISTS (
  SELECT 1 FROM private.conexion_mcp_operaciones AS o
  WHERE o.conexion_id = current_setting('test.c_ok')::bigint
    AND o.operacion = 'guardar_dia_calendario'
    AND o.clave_idempotencia = 'navidad-2026-clave'
    AND o.usuario_id = current_setting('test.rrhh')::uuid
    AND o.empresa_id = current_setting('test.demo1')::bigint
    AND o.huella_payload = current_setting('test.huella1')
    AND o.correlacion_id = current_setting('test.corr1')::uuid
    AND o.resultado_id = current_setting('test.cal1')::bigint
    AND (o.resultado->>'id')::bigint = current_setting('test.cal1')::bigint
    AND o.resultado->>'fecha' = '2026-12-25'
    AND o.resultado->>'nombre' = 'Navidad'
    AND o.resultado->>'tipo' = 'FERIADO_NACIONAL'
), 'TK-89: la operacion guarda conexion, usuario, empresa, huella, correlacion y resultado minimal');
SELECT ok(EXISTS (
  SELECT 1 FROM public.auditoria_eventos AS a
  WHERE a.usuario_id = current_setting('test.rrhh')::uuid
    AND a.accion = 'OPERACION_MCP'
    AND a.entidad = 'conexiones_mcp'
    AND a.entidad_id = current_setting('test.c_ok')::bigint
    AND a.datos_nuevos->>'empresa_id' = current_setting('test.demo1')
    AND a.datos_nuevos->>'operacion' = 'guardar_dia_calendario'
    AND a.datos_nuevos->>'resultado' = 'OK'
    AND a.datos_nuevos->>'correlacion' = current_setting('test.corr1')
    AND a.datos_nuevos->>'registro' = 'calendario'
), 'TK-89: la escritura valida queda auditada OK dentro de la misma transaccion');
SELECT is(
  (SELECT count(*) FROM public.calendario_empresa
   WHERE empresa_id = current_setting('test.demo1')::bigint AND fecha = '2026-12-25'::date)::text,
  '1', 'TK-89: el dia quedo cargado una sola vez por el negocio'
);

-- Replay: misma clave y huella, otra correlacion. Devuelve el mismo
-- resultado sin ejecutar el negocio y audita REPETIDA.
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_dia_calendario_mcp(current_setting('test.c_ok')::bigint,
    'navidad-2026-clave', current_setting('test.huella1'), current_setting('test.corr_rep')::uuid,
    '2026-12-25'::date, 'Navidad', 'FERIADO_NACIONAL'::public.calendario_tipo, false) AS r
  WHERE r.error IS NULL AND r.repetida AND r.id = current_setting('test.cal1')::bigint
    AND r.fecha = '2026-12-25'::date AND r.nombre = 'Navidad' AND r.tipo = 'FERIADO_NACIONAL'
), 'TK-89: repetir clave y huella devuelve el mismo dia marcado repetida');
SELECT is(
  (SELECT count(*) FROM public.calendario_empresa
   WHERE empresa_id = current_setting('test.demo1')::bigint AND fecha = '2026-12-25'::date)::text || '/' ||
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'navidad-2026-clave')::text,
  '1/1', 'TK-89: el replay no vuelve a cargar el dia ni duplica la operacion'
);
SELECT ok(EXISTS (
  SELECT 1 FROM public.auditoria_eventos AS a
  WHERE a.accion = 'OPERACION_MCP'
    AND a.entidad_id = current_setting('test.c_ok')::bigint
    AND a.datos_nuevos->>'operacion' = 'guardar_dia_calendario'
    AND a.datos_nuevos->>'resultado' = 'REPETIDA'
    AND a.datos_nuevos->>'correlacion' = current_setting('test.corr_rep')
), 'TK-89: el replay queda auditado REPETIDA con su propia correlacion');
SELECT ok(EXISTS (
  SELECT 1 FROM private.conexion_mcp_operaciones AS o
  WHERE o.clave_idempotencia = 'navidad-2026-clave'
    AND o.correlacion_id = current_setting('test.corr1')::uuid
), 'TK-89: el replay no sobrescribe la correlacion de la operacion original');

-- Conflicto: misma clave con otra huella. No se ejecuta el negocio;
-- en produccion el llamador ademas hace rollback ante el error.
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_dia_calendario_mcp(current_setting('test.c_ok')::bigint,
    'navidad-2026-clave', current_setting('test.huella2'), current_setting('test.corr_conf')::uuid,
    '2026-12-25'::date, 'Navidad', 'FERIADO_NACIONAL'::public.calendario_tipo, false) AS r
  WHERE r.error = 'MCP-IDEMPOTENCIA-CONFLICTO' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: la misma clave con otra huella es conflicto de idempotencia');
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'navidad-2026-clave')::text || '/' ||
  (SELECT count(*) FROM public.auditoria_eventos AS a
   WHERE a.datos_nuevos->>'correlacion' = current_setting('test.corr_conf'))::text,
  '1/0', 'TK-89: el conflicto no crea operacion nueva ni auditoria'
);

-- Fecha ya cargada con otra clave: el negocio devuelve el duplicado.
-- La reclamacion quedo hecha dentro de la transaccion (se ve antes
-- del rollback) y desaparece al revertir, como debe pasar con el
-- rollback que hace el llamador ante el codigo devuelto.
SAVEPOINT sp_dup;
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_dia_calendario_mcp(current_setting('test.c_ok')::bigint,
    'navidad-2026-otra-clave', current_setting('test.huella1'), current_setting('test.corr_dup')::uuid,
    '2026-12-25'::date, 'Otra Navidad', 'DIA_NO_LABORABLE'::public.calendario_tipo, false) AS r
  WHERE r.error = 'FER-CALENDARIO-DUPLICADO' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: una fecha ya cargada con otra clave devuelve FER-CALENDARIO-DUPLICADO');
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'navidad-2026-otra-clave')::text,
  '1', 'TK-89: antes del rollback la clave del duplicado quedo reclamada en la transaccion'
);
ROLLBACK TO SAVEPOINT sp_dup;
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'navidad-2026-otra-clave')::text || '/' ||
  (SELECT count(*) FROM public.auditoria_eventos AS a
   WHERE a.datos_nuevos->>'correlacion' = current_setting('test.corr_dup'))::text || '/' ||
  (SELECT count(*) FROM public.calendario_empresa
   WHERE empresa_id = current_setting('test.demo1')::bigint AND fecha = '2026-12-25'::date)::text,
  '0/0/1', 'TK-89: tras el rollback no queda operacion ni auditoria del duplicado y el dia original sigue'
);

-- Error de negocio por nombre vacio: pasa tal cual y, tras revertir
-- la transaccion del intento, tampoco queda la reclamacion.
SAVEPOINT sp_nombre;
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_dia_calendario_mcp(current_setting('test.c_ok')::bigint,
    'nombre-vacio-clave', current_setting('test.huella1'), current_setting('test.corr_nombre')::uuid,
    '2026-12-27'::date, '   ', 'FERIADO_NACIONAL'::public.calendario_tipo, false) AS r
  WHERE r.error = 'FER-CALENDARIO-NOMBRE-REQUERIDO' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: el nombre vacio devuelve el codigo del negocio sin guardar');
ROLLBACK TO SAVEPOINT sp_nombre;
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'nombre-vacio-clave')::text,
  '0', 'TK-89: tras revertir el intento con nombre vacio no queda la reclamacion'
);

-- Atomicidad: adentro de la transaccion estan reclamacion, dia y
-- auditoria; al revertir no queda ninguno (la auditoria y la
-- operacion solo existen si la transaccion confirma).
SAVEPOINT sp_atom;
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_dia_calendario_mcp(current_setting('test.c_ok')::bigint,
    'atomica-clave-2026', current_setting('test.huella2'), current_setting('test.corr_atom')::uuid,
    '2026-12-26'::date, 'Dia atomico', 'DIA_NO_LABORABLE'::public.calendario_tipo, false) AS r
  WHERE r.error IS NULL AND NOT r.repetida AND r.id IS NOT NULL
    AND r.fecha = '2026-12-26'::date AND r.nombre = 'Dia atomico' AND r.tipo = 'DIA_NO_LABORABLE'
), 'TK-89: la escritura atomica devuelve el dia dentro de su transaccion');
SELECT ok(
  EXISTS (
    SELECT 1 FROM private.conexion_mcp_operaciones AS o
    WHERE o.clave_idempotencia = 'atomica-clave-2026' AND o.resultado_id IS NOT NULL
  ) AND EXISTS (
    SELECT 1 FROM public.calendario_empresa
    WHERE empresa_id = current_setting('test.demo1')::bigint AND fecha = '2026-12-26'::date
  ) AND EXISTS (
    SELECT 1 FROM public.auditoria_eventos AS a
    WHERE a.datos_nuevos->>'correlacion' = current_setting('test.corr_atom')
      AND a.datos_nuevos->>'resultado' = 'OK'
  ),
  'TK-89: adentro de la transaccion coexisten reclamacion, dia y auditoria OK'
);
ROLLBACK TO SAVEPOINT sp_atom;
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'atomica-clave-2026')::text || '/' ||
  (SELECT count(*) FROM public.calendario_empresa
   WHERE empresa_id = current_setting('test.demo1')::bigint AND fecha = '2026-12-26'::date)::text || '/' ||
  (SELECT count(*) FROM public.auditoria_eventos AS a
   WHERE a.datos_nuevos->>'correlacion' = current_setting('test.corr_atom'))::text,
  '0/0/0', 'TK-89: al revertir desaparecen reclamacion, dia y auditoria (solo existen al confirmar)'
);

-- Estado final dentro de esta transaccion de prueba: solo la primera
-- escritura y sus dos auditorias (OK y REPETIDA).
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones)::text,
  '1', 'TK-89: solo quedo reclamada la operacion de la escritura valida'
);
SELECT is(
  (SELECT count(*) FROM public.auditoria_eventos AS a
   WHERE a.accion = 'OPERACION_MCP' AND a.entidad = 'conexiones_mcp'
     AND a.entidad_id = current_setting('test.c_ok')::bigint
     AND a.datos_nuevos->>'operacion' = 'guardar_dia_calendario')::text,
  '2', 'TK-89: solo quedaron las auditorias OK y REPETIDA de la escritura valida'
);

SELECT * FROM finish();
ROLLBACK;
