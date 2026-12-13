BEGIN;
SELECT plan(64);

-- TK-85: operaciones privadas de conexiones MCP (listar/crear/rotar/
-- revocar) sobre la fundación, la evidencia y el resolver. El actor y
-- la empresa exacta salen de app.usuario_id/app.empresa_id; crear y
-- rotar exigen la sesión web verificada del actor y registran la
-- evidencia en la misma transacción. SQL nunca recibe el secreto: solo
-- la huella SHA-256, y el listado no la devuelve.

SELECT set_config('test.demo1',
  (SELECT id::text FROM public.empresas WHERE nombre = 'RRHH Demo S.A.'), true);
SELECT set_config('test.demo2',
  (SELECT id::text FROM public.empresas WHERE nombre = 'Segunda Demo S.A.'), true);
SELECT set_config('test.admin', '00000000-0000-4000-8000-000000000101', true);
SELECT set_config('test.empleado', '00000000-0000-4000-8000-000000000105', true);
SELECT set_config('test.rrhh', '00000000-0000-4000-8000-000000000102', true);
SELECT set_config('test.jefe', '00000000-0000-4000-8000-000000000104', true);
SELECT set_config('test.admin2', '00000000-0000-4000-8000-000000000106', true);
SELECT set_config('test.super', '00000000-0000-4000-8000-000000000100', true);
SELECT set_config('test.h_admin', repeat('a', 64), true);
SELECT set_config('test.h_admin_nueva', repeat('f', 64), true);
SELECT set_config('test.h_emp', repeat('b', 64), true);
SELECT set_config('test.h_jefe', repeat('c', 64), true);
SELECT set_config('test.h_libre', repeat('d', 64), true);
SELECT set_config('test.h_g', repeat('9', 64), true);
SELECT set_config('test.s_admin', 'a1111111-1111-4111-8111-111111111111', true);
SELECT set_config('test.s_emp', 'a2222222-2222-4222-8222-222222222222', true);
SELECT set_config('test.s_rrhh', 'a3333333-3333-4333-8333-333333333333', true);
SELECT set_config('test.s_jefe', 'a4444444-4444-4444-8444-444444444444', true);
SELECT set_config('test.s_admin2', 'a5555555-5555-4555-8555-555555555555', true);
SELECT set_config('test.s_super', 'a6666666-6666-4666-8666-666666666666', true);
SELECT set_config('test.s_admin_oauth', 'a7777777-7777-4777-8777-777777777777', true);
SELECT set_config('test.cliente_oauth_uuid', 'e1111111-1111-4111-8111-111111111111', true);
SELECT set_config('test.factor_jefe', 'c1111111-1111-4111-8111-111111111111', true);

INSERT INTO auth.oauth_clients (id, registration_type, redirect_uris, grant_types, token_endpoint_auth_method)
VALUES (current_setting('test.cliente_oauth_uuid')::uuid, 'manual', 'http://127.0.0.1/callback', 'authorization_code', 'none');
INSERT INTO auth.sessions (id, user_id, aal)
VALUES
  (current_setting('test.s_admin')::uuid, current_setting('test.admin')::uuid, 'aal1'),
  (current_setting('test.s_emp')::uuid, current_setting('test.empleado')::uuid, 'aal1'),
  (current_setting('test.s_rrhh')::uuid, current_setting('test.rrhh')::uuid, 'aal1'),
  (current_setting('test.s_jefe')::uuid, current_setting('test.jefe')::uuid, 'aal1'),
  (current_setting('test.s_admin2')::uuid, current_setting('test.admin2')::uuid, 'aal1'),
  (current_setting('test.s_super')::uuid, current_setting('test.super')::uuid, 'aal1');
INSERT INTO auth.sessions (id, user_id, aal, oauth_client_id)
VALUES (current_setting('test.s_admin_oauth')::uuid, current_setting('test.admin')::uuid, 'aal1',
        current_setting('test.cliente_oauth_uuid')::uuid);
-- El jefe tiene factor: su sesión aal1 sin registrar no está verificada.
INSERT INTO auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at, secret)
VALUES (current_setting('test.factor_jefe')::uuid, current_setting('test.jefe')::uuid,
        'totp', 'verified', statement_timestamp(), statement_timestamp(), 'secreto');

-- 1. Mínima autoridad: EXECUTE solo para rrhh_app en las operativas,
--    ningún CRUD sobre tablas privadas, helpers sin EXECUTE de la app
--    y el listado sin huella ni client_id en su salida.
SELECT ok(
  has_function_privilege('rrhh_app', 'private.listar_conexiones_mcp_propias()', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.crear_conexion_mcp_clave_propia(text, text, text, text[], boolean, timestamptz, uuid)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.crear_o_reautorizar_conexion_mcp_oauth_propia(text, text, text, text[], boolean, timestamptz, uuid)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.rotar_clave_conexion_mcp_propia(bigint, text, uuid)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.revocar_conexion_mcp(bigint)', 'EXECUTE')
  AND NOT has_function_privilege('rrhh_app', 'private._empresa_mcp_exacta()', 'EXECUTE')
  AND NOT has_function_privilege('rrhh_app', 'private._permisos_mcp_validos(text[])', 'EXECUTE')
  AND NOT has_function_privilege('rrhh_app', 'private._sesion_web_mcp_verificada(uuid, uuid)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'private.crear_conexion_mcp_clave_propia(text, text, text, text[], boolean, timestamptz, uuid)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'private.revocar_conexion_mcp(bigint)', 'EXECUTE')
  AND NOT has_function_privilege('service_role', 'private.rotar_clave_conexion_mcp_propia(bigint, text, uuid)', 'EXECUTE')
  AND NOT has_table_privilege('rrhh_app', 'private.conexiones_mcp', 'SELECT')
  AND NOT has_table_privilege('rrhh_app', 'private.conexiones_mcp', 'INSERT')
  AND NOT has_table_privilege('rrhh_app', 'private.conexiones_mcp', 'UPDATE')
  AND NOT has_table_privilege('rrhh_app', 'private.conexiones_mcp', 'DELETE')
  AND NOT has_table_privilege('rrhh_app', 'private.conexion_mcp_permisos', 'SELECT')
  AND NOT has_table_privilege('rrhh_app', 'private.evidencia_sesion_web_mcp', 'SELECT')
  AND NOT EXISTS (
    SELECT 1
    FROM pg_attribute AS a
    JOIN pg_proc AS p ON p.prorettype = a.attrelid
    WHERE p.pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'private')
      AND p.proname = 'listar_conexiones_mcp_propias'
      AND a.attname IN ('huella_clave', 'client_id')
  ),
  'TK-85: operaciones solo EXECUTE rrhh_app, sin CRUD privado y listado sin huella ni client_id'
);

-- 2. Crear CLAVE propia de lectura: nace activa, solo guarda la huella,
--    concede el subconjunto pedido y deja evidencia vigente.
SELECT set_config('app.usuario_id', current_setting('test.admin'), true);
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);
SELECT is(
  (SELECT error FROM private.crear_conexion_mcp_clave_propia(
    'Clave del ADMIN', 'script', current_setting('test.h_admin'),
    ARRAY['personal:leer', 'planilla:leer'], false, NULL,
    current_setting('test.s_admin')::uuid)),
  NULL, 'TK-85: crear una CLAVE propia de lectura no devuelve error'
);
SELECT set_config('test.c_admin',
  (SELECT id::text FROM private.conexiones_mcp
   WHERE huella_clave = current_setting('test.h_admin')), true);
SELECT is(
  (SELECT tipo::text || '/' || estado::text || '/' || puede_conectar::text || '/' ||
          permite_escritura::text || '/' || (huella_clave = current_setting('test.h_admin'))::text || '/' ||
          (client_id IS NULL)::text
   FROM private.conexiones_mcp WHERE id = current_setting('test.c_admin')::bigint),
  'CLAVE/ACTIVA/true/false/true/true',
  'TK-85: la CLAVE nace ACTIVA con permiso de conexión, sin escritura y solo con la huella'
);
SELECT is(
  (SELECT pg_catalog.array_agg(p.codigo ORDER BY p.codigo)
   FROM private.conexion_mcp_permisos AS cmp
   JOIN public.permisos AS p ON p.id = cmp.permiso_id
   WHERE cmp.conexion_id = current_setting('test.c_admin')::bigint),
  ARRAY['personal:leer', 'planilla:leer']::text[],
  'TK-85: los permisos concedidos son exactamente los pedidos (subconjunto del actor)'
);
SELECT ok(
  private.evidencia_sesion_web_mcp_vigente(current_setting('test.c_admin')::bigint),
  'TK-85: al crear quedó registrada la evidencia de sesión web vigente'
);
SELECT ok(
  EXISTS (
    SELECT 1 FROM private.listar_conexiones_mcp_propias() AS l
    WHERE l.id = current_setting('test.c_admin')::bigint
      AND l.tipo = 'CLAVE' AND l.estado = 'ACTIVA'
      AND 'personal:leer' = ANY(l.permisos)
  ),
  'TK-85: el listado propio incluye la conexión recién creada'
);

-- 3. Rechazos al crear CLAVE, sin crear nada.
SELECT is(
  (SELECT error FROM private.crear_conexion_mcp_clave_propia(
    'En claro', 'script', 'secreto-en-claro',
    ARRAY['personal:leer'], false, NULL,
    current_setting('test.s_admin')::uuid)),
  'MCP-CLAVE-INVALIDA', 'TK-85: una huella que no es SHA-256 hex no se registra'
);
SELECT is(
  (SELECT error FROM private.crear_conexion_mcp_clave_propia(
    'Escritura eterna', 'script', current_setting('test.h_libre'),
    ARRAY['personal:leer'], true, NULL,
    current_setting('test.s_admin')::uuid)),
  'MCP-EXPIRACION-INVALIDA', 'TK-85: CLAVE con escritura sin vencimiento no se crea'
);
SELECT is(
  (SELECT error FROM private.crear_conexion_mcp_clave_propia(
    'Escritura vencida', 'script', current_setting('test.h_libre'),
    ARRAY['personal:leer'], true, statement_timestamp() - interval '1 day',
    current_setting('test.s_admin')::uuid)),
  'MCP-EXPIRACION-INVALIDA', 'TK-85: un vencimiento pasado no se registra'
);
SELECT is(
  (SELECT error FROM private.crear_conexion_mcp_clave_propia(
    'Permiso inexistente', 'script', current_setting('test.h_libre'),
    ARRAY['no:existe'], false, NULL,
    current_setting('test.s_admin')::uuid)),
  'MCP-PERMISOS-INVALIDOS', 'TK-85: un permiso fuera del subconjunto actual no se concede'
);
SELECT is(
  (SELECT error FROM private.crear_conexion_mcp_clave_propia(
    '   ', 'script', current_setting('test.h_libre'),
    ARRAY['personal:leer'], false, NULL,
    current_setting('test.s_admin')::uuid)),
  'MCP-CONEXION-INVALIDA', 'TK-85: un nombre vacío no se registra'
);
SELECT is(
  (SELECT error FROM private.crear_conexion_mcp_clave_propia(
    'Sesión ajena', 'script', current_setting('test.h_libre'),
    ARRAY['personal:leer'], false, NULL,
    current_setting('test.s_emp')::uuid)),
  'MCP-SESION-NO-VERIFICADA', 'TK-85: la sesión web de otra persona no crea la conexión'
);
SELECT is(
  (SELECT count(*) FROM private.conexiones_mcp
   WHERE huella_clave = current_setting('test.h_libre')),
  0::bigint, 'TK-85: ningún rechazo creó una conexión (atomicidad crear+evidencia)'
);
SELECT is(
  (SELECT error FROM private.crear_conexion_mcp_clave_propia(
    'Sesión OAuth', 'script', repeat('e', 64),
    ARRAY['personal:leer'], false, NULL,
    current_setting('test.s_admin_oauth')::uuid)),
  'MCP-SESION-NO-VERIFICADA', 'TK-85: una sesión OAuth no es la sesión web de origen'
);
SELECT is(
  (SELECT error FROM private.crear_conexion_mcp_clave_propia(
    'Duplicada', 'script', current_setting('test.h_admin'),
    ARRAY['personal:leer'], false, NULL,
    current_setting('test.s_admin')::uuid)),
  'MCP-CLAVE-DUPLICADA', 'TK-85: una huella activa repetida no se crea dos veces'
);
SELECT set_config('app.empresa_id', '', true);
SELECT is(
  (SELECT error FROM private.crear_conexion_mcp_clave_propia(
    'Sin empresa', 'script', current_setting('test.h_libre'),
    ARRAY['personal:leer'], false, NULL,
    current_setting('test.s_admin')::uuid)),
  'AUT-FUERA-DE-ALCANCE', 'TK-85: sin empresa exacta en contexto no se crea'
);
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);
SELECT set_config('app.usuario_id', '', true);
SELECT is(
  (SELECT error FROM private.crear_conexion_mcp_clave_propia(
    'Sin usuario', 'script', current_setting('test.h_libre'),
    ARRAY['personal:leer'], false, NULL,
    current_setting('test.s_admin')::uuid)),
  'AUT-SIN-PERMISO', 'TK-85: sin actor en contexto no se crea'
);
SELECT set_config('app.usuario_id', current_setting('test.admin'), true);

-- 4. El empleado crea lo suyo dentro de su subconjunto y el listado es
--    propio: no ve la del ADMIN ni concede lo que su perfil no tiene.
SELECT set_config('app.usuario_id', current_setting('test.empleado'), true);
SELECT is(
  (SELECT error FROM private.crear_conexion_mcp_clave_propia(
    'Clave del empleado', 'script', current_setting('test.h_emp'),
    ARRAY['personal:leer', 'planilla:leer', 'vacaciones:leer'], false, NULL,
    current_setting('test.s_emp')::uuid)),
  NULL, 'TK-85: el empleado crea su CLAVE con permisos de su perfil actual'
);
SELECT set_config('test.c_emp',
  (SELECT id::text FROM private.conexiones_mcp
   WHERE huella_clave = current_setting('test.h_emp')), true);
SELECT is(
  (SELECT error FROM private.crear_conexion_mcp_clave_propia(
    'Extra', 'script', current_setting('test.h_libre'),
    ARRAY['planilla:generar'], false, NULL,
    current_setting('test.s_emp')::uuid)),
  'MCP-PERMISOS-INVALIDOS', 'TK-85: el empleado no concede un permiso que su perfil no tiene'
);
SELECT is(
  (SELECT count(*) FROM private.listar_conexiones_mcp_propias()),
  1::bigint, 'TK-85: el listado del empleado contiene solo su conexión'
);
SELECT set_config('app.usuario_id', current_setting('test.admin'), true);
SELECT is(
  (SELECT count(*) FROM private.listar_conexiones_mcp_propias() AS l
   WHERE l.id = current_setting('test.c_emp')::bigint),
  0::bigint, 'TK-85: el listado propio no muestra conexiones ajenas'
);

-- 5. Con factor activo, la sesión aal1 sin registrar no verifica; al
--    registrarla (RN-AUT-22) la misma sesión sí emite.
SELECT set_config('app.usuario_id', current_setting('test.jefe'), true);
SELECT is(
  (SELECT error FROM private.crear_conexion_mcp_clave_propia(
    'Clave del jefe', 'script', current_setting('test.h_jefe'),
    ARRAY['personal:leer'], false, NULL,
    current_setting('test.s_jefe')::uuid)),
  'MCP-SESION-NO-VERIFICADA', 'TK-85: con factor, la sesión pendiente no crea la conexión'
);
SELECT is(
  (SELECT count(*) FROM private.conexiones_mcp
   WHERE huella_clave = current_setting('test.h_jefe')),
  0::bigint, 'TK-85: el intento con sesión pendiente no dejó fila'
);
INSERT INTO private.sesiones_2fa (session_id, usuario_id, motivo)
VALUES (current_setting('test.s_jefe')::uuid, current_setting('test.jefe')::uuid, 'dispositivo');
SELECT is(
  (SELECT error FROM private.crear_conexion_mcp_clave_propia(
    'Clave del jefe', 'script', current_setting('test.h_jefe'),
    ARRAY['personal:leer'], false, NULL,
    current_setting('test.s_jefe')::uuid)),
  NULL, 'TK-85: con la sesión registrada por dispositivo sí se crea'
);
SELECT set_config('test.c_jefe',
  (SELECT id::text FROM private.conexiones_mcp
   WHERE huella_clave = current_setting('test.h_jefe')), true);
SELECT ok(
  private.evidencia_sesion_web_mcp_vigente(current_setting('test.c_jefe')::bigint),
  'TK-85: la evidencia por dispositivo del jefe quedó vigente'
);

-- 6. OAuth propio para consentimiento: crea antes del approve y al
--    re-autorizar nunca amplía permisos ni escritura por mutación.
SELECT set_config('app.usuario_id', current_setting('test.admin'), true);
SELECT is(
  (SELECT error FROM private.crear_o_reautorizar_conexion_mcp_oauth_propia(
    'OAuth del ADMIN', 'opencode', 'cliente-oauth-uno',
    ARRAY['personal:leer', 'planilla:leer'], false, NULL,
    current_setting('test.s_admin')::uuid)),
  NULL, 'TK-85: el consentimiento crea la conexión OAuth propia'
);
SELECT set_config('test.c_oauth',
  (SELECT id::text FROM private.conexiones_mcp
   WHERE client_id = 'cliente-oauth-uno'
     AND usuario_id = current_setting('test.admin')::uuid), true);
SELECT is(
  (SELECT tipo::text || '/' || estado::text || '/' || puede_conectar::text || '/' ||
          permite_escritura::text || '/' || (huella_clave IS NULL)::text
   FROM private.conexiones_mcp WHERE id = current_setting('test.c_oauth')::bigint),
  'OAUTH/ACTIVA/true/false/true',
  'TK-85: la OAuth nace ACTIVA, conectable, sin escritura y sin huella'
);
SELECT is(
  (SELECT pg_catalog.array_agg(p.codigo ORDER BY p.codigo)
   FROM private.conexion_mcp_permisos AS cmp
   JOIN public.permisos AS p ON p.id = cmp.permiso_id
   WHERE cmp.conexion_id = current_setting('test.c_oauth')::bigint),
  ARRAY['personal:leer', 'planilla:leer']::text[],
  'TK-85: la OAuth concede exactamente el subconjunto pedido al crear'
);
SELECT ok(
  private.evidencia_sesion_web_mcp_vigente(current_setting('test.c_oauth')::bigint),
  'TK-85: la creación OAuth registró la evidencia en la misma transacción'
);
SELECT is(
  (SELECT error FROM private.crear_o_reautorizar_conexion_mcp_oauth_propia(
    'OAuth del ADMIN', 'opencode', 'cliente-oauth-uno',
    ARRAY['personal:leer'], false, NULL,
    current_setting('test.s_admin')::uuid)),
  NULL, 'TK-85: re-autorizar con menos permisos no devuelve error'
);
SELECT is(
  (SELECT pg_catalog.array_agg(p.codigo ORDER BY p.codigo)
   FROM private.conexion_mcp_permisos AS cmp
   JOIN public.permisos AS p ON p.id = cmp.permiso_id
   WHERE cmp.conexion_id = current_setting('test.c_oauth')::bigint),
  ARRAY['personal:leer']::text[],
  'TK-85: re-autorizar reduce los permisos concedidos a la intersección pedida'
);
SELECT is(
  (SELECT error FROM private.crear_o_reautorizar_conexion_mcp_oauth_propia(
    'OAuth del ADMIN', 'opencode', 'cliente-oauth-uno',
    ARRAY['personal:leer', 'planilla:leer'], false, NULL,
    current_setting('test.s_admin')::uuid)),
  NULL, 'TK-85: un segundo consentimiento no devuelve error'
);
SELECT is(
  (SELECT pg_catalog.array_agg(p.codigo ORDER BY p.codigo)
   FROM private.conexion_mcp_permisos AS cmp
   JOIN public.permisos AS p ON p.id = cmp.permiso_id
   WHERE cmp.conexion_id = current_setting('test.c_oauth')::bigint),
  ARRAY['personal:leer']::text[],
  'TK-85: re-autorizar no amplía permisos por mutación implícita'
);
SELECT is(
  (SELECT error FROM private.crear_o_reautorizar_conexion_mcp_oauth_propia(
    'OAuth del ADMIN', 'opencode', 'cliente-oauth-uno',
    ARRAY['personal:leer'], true, statement_timestamp() + interval '90 days',
    current_setting('test.s_admin')::uuid)),
  NULL, 'TK-85: re-autorizar pidiendo escritura no devuelve error'
);
SELECT is(
  (SELECT permite_escritura::text FROM private.conexiones_mcp
   WHERE id = current_setting('test.c_oauth')::bigint),
  'false', 'TK-85: re-autorizar nunca pasa a escritura sin revocación y recreación'
);
SELECT is(
  (SELECT error FROM private.crear_o_reautorizar_conexion_mcp_oauth_propia(
    'OAuth del ADMIN', 'opencode', 'cliente-oauth-uno',
    ARRAY['no:existe'], false, NULL,
    current_setting('test.s_admin')::uuid)),
  'MCP-PERMISOS-INVALIDOS', 'TK-85: re-autorizar fuera del subconjunto actual se rechaza'
);
SELECT is(
  (SELECT error FROM private.crear_o_reautorizar_conexion_mcp_oauth_propia(
    'OAuth del ADMIN', 'opencode', '   ',
    ARRAY['personal:leer'], false, NULL,
    current_setting('test.s_admin')::uuid)),
  'MCP-CONEXION-INVALIDA', 'TK-85: un cliente vacío no se registra'
);
SELECT is(
  (SELECT error FROM private.crear_o_reautorizar_conexion_mcp_oauth_propia(
    'OAuth sin sesión', 'opencode', 'cliente-oauth-sesion',
    ARRAY['personal:leer'], false, NULL,
    current_setting('test.s_emp')::uuid)),
  'MCP-SESION-NO-VERIFICADA', 'TK-85: sin sesión web verificada del titular no se crea la OAuth'
);
SELECT is(
  (SELECT count(*) FROM private.conexiones_mcp
   WHERE client_id = 'cliente-oauth-sesion'),
  0::bigint, 'TK-85: el intento OAuth sin sesión verificada no dejó fila'
);

-- 7. Rotar la CLAVE propia: cambia solo la huella, re-registra la
--    evidencia y deja de resolver la huella anterior.
SELECT is(
  (SELECT error FROM private.rotar_clave_conexion_mcp_propia(
    current_setting('test.c_admin')::bigint, current_setting('test.h_admin_nueva'),
    current_setting('test.s_admin')::uuid)),
  NULL, 'TK-85: rotar la CLAVE propia no devuelve error'
);
SELECT is(
  (SELECT (huella_clave = current_setting('test.h_admin_nueva'))::text
   FROM private.conexiones_mcp WHERE id = current_setting('test.c_admin')::bigint),
  'true', 'TK-85: tras rotar se guarda la huella nueva, nunca el secreto'
);
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_clave(current_setting('test.h_admin'))),
  0::bigint, 'TK-85: la huella anterior ya no resuelve'
);
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_clave(current_setting('test.h_admin_nueva'))),
  1::bigint, 'TK-85: la huella rotada resuelve con la evidencia re-registrada'
);
SELECT set_config('app.usuario_id', current_setting('test.empleado'), true);
SELECT is(
  (SELECT error FROM private.rotar_clave_conexion_mcp_propia(
    current_setting('test.c_admin')::bigint, current_setting('test.h_g'),
    current_setting('test.s_emp')::uuid)),
  'MCP-CONEXION-NO-AUTORIZADA', 'TK-85: nadie rota la CLAVE ajena'
);
SELECT set_config('app.usuario_id', current_setting('test.admin'), true);
SELECT is(
  (SELECT error FROM private.rotar_clave_conexion_mcp_propia(
    current_setting('test.c_oauth')::bigint, current_setting('test.h_g'),
    current_setting('test.s_admin')::uuid)),
  'MCP-CONEXION-NO-AUTORIZADA', 'TK-85: una conexión OAUTH no se rota como CLAVE'
);
SELECT is(
  (SELECT error FROM private.rotar_clave_conexion_mcp_propia(
    current_setting('test.c_admin')::bigint, current_setting('test.h_admin_nueva'),
    current_setting('test.s_admin')::uuid)),
  'MCP-CLAVE-INVALIDA', 'TK-85: rotar a la misma huella no es una rotación'
);
SELECT is(
  (SELECT error FROM private.rotar_clave_conexion_mcp_propia(
    current_setting('test.c_admin')::bigint, current_setting('test.h_emp'),
    current_setting('test.s_admin')::uuid)),
  'MCP-CLAVE-DUPLICADA', 'TK-85: rotar a una huella activa ajena se rechaza'
);
SELECT is(
  (SELECT error FROM private.rotar_clave_conexion_mcp_propia(
    current_setting('test.c_admin')::bigint, current_setting('test.h_g'),
    current_setting('test.s_emp')::uuid)),
  'MCP-SESION-NO-VERIFICADA', 'TK-85: rotar con sesión ajena se rechaza'
);
SELECT is(
  (SELECT (huella_clave = current_setting('test.h_admin_nueva'))::text
   FROM private.conexiones_mcp WHERE id = current_setting('test.c_admin')::bigint),
  'true', 'TK-85: los intentos rechazados no tocaron la huella vigente'
);

-- 8. Revocar la propia: queda revocada, el resolver la deja de
--    conceder, el listado la excluye y un segundo intento lo dice.
SELECT set_config('app.usuario_id', current_setting('test.empleado'), true);
SELECT is(
  private.revocar_conexion_mcp(current_setting('test.c_emp')::bigint),
  NULL, 'TK-85: revocar la conexión propia no devuelve error'
);
SELECT is(
  (SELECT estado::text || '/' || (revocado_en IS NOT NULL)::text
   FROM private.conexiones_mcp WHERE id = current_setting('test.c_emp')::bigint),
  'REVOCADA/true', 'TK-85: la conexión propia quedó REVOCADA con su marca'
);
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_clave(current_setting('test.h_emp'))),
  0::bigint, 'TK-85: la CLAVE revocada ya no resuelve'
);
SELECT is(
  private.revocar_conexion_mcp(current_setting('test.c_emp')::bigint),
  'MCP-CONEXION-YA-REVOCADA', 'TK-85: revocar dos veces lo informa'
);
SELECT is(
  (SELECT count(*) FROM private.listar_conexiones_mcp_propias()),
  0::bigint, 'TK-85: la revocada desaparece del listado propio'
);

-- 9. Revocar ajenas: solo ADMIN de la empresa exacta de la conexión.
SELECT set_config('app.usuario_id', current_setting('test.rrhh'), true);
SELECT is(
  private.revocar_conexion_mcp(current_setting('test.c_admin')::bigint),
  'MCP-CONEXION-NO-AUTORIZADA', 'TK-85: RRHH con usuarios:administrar no revoca conexiones ajenas'
);
SELECT is(
  (SELECT estado::text FROM private.conexiones_mcp
   WHERE id = current_setting('test.c_admin')::bigint),
  'ACTIVA', 'TK-85: el intento de RRHH no tocó la conexión del ADMIN'
);
SELECT set_config('app.usuario_id', current_setting('test.empleado'), true);
SELECT is(
  private.revocar_conexion_mcp(current_setting('test.c_admin')::bigint),
  'MCP-CONEXION-NO-AUTORIZADA', 'TK-85: un empleado no revoca la conexión de otro'
);
SELECT set_config('app.usuario_id', current_setting('test.admin'), true);
SELECT is(
  private.revocar_conexion_mcp(current_setting('test.c_jefe')::bigint),
  NULL, 'TK-85: el ADMIN de la empresa exacta sí revoca la ajena de su empresa'
);
SELECT is(
  (SELECT estado::text FROM private.conexiones_mcp
   WHERE id = current_setting('test.c_jefe')::bigint),
  'REVOCADA', 'TK-85: la conexión ajena quedó revocada por el ADMIN'
);
SELECT set_config('app.usuario_id', current_setting('test.admin2'), true);
SELECT set_config('app.empresa_id', current_setting('test.demo2'), true);
SELECT is(
  private.revocar_conexion_mcp(current_setting('test.c_admin')::bigint),
  'AUT-FUERA-DE-ALCANCE', 'TK-85: un ADMIN de otra empresa no revoca en esta empresa'
);
SELECT set_config('app.usuario_id', current_setting('test.super'), true);
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);
SELECT is(
  private.revocar_conexion_mcp(current_setting('test.c_admin')::bigint),
  'AUT-FUERA-DE-ALCANCE', 'TK-85: el super admin sin membresía ADMIN no revoca ajenas'
);
SELECT set_config('app.usuario_id', current_setting('test.admin'), true);
SELECT is(
  private.revocar_conexion_mcp(999999999::bigint),
  'MCP-CONEXION-NO-AUTORIZADA', 'TK-85: revocar una conexión inexistente no concede nada'
);
SELECT is(
  private.revocar_conexion_mcp(current_setting('test.c_admin')::bigint),
  NULL, 'TK-85: el titular revoca su propia conexión al cierre'
);
SELECT is(
  (SELECT estado::text FROM private.conexiones_mcp
   WHERE id = current_setting('test.c_admin')::bigint),
  'REVOCADA', 'TK-85: la conexión del ADMIN quedó revocada'
);

SELECT * FROM finish();
ROLLBACK;
