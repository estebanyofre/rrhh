BEGIN;
SELECT plan(38);

-- TK-85: resolución mínima de conexiones MCP por credencial exacta.
-- Las funciones privadas las ejecuta solo rrhh_app (EXECUTE), sin acceso
-- directo a ninguna tabla privada ni a auth.sessions. No mutan nada
-- (ultimo_uso_en queda para la auditoría por operación). La verificación
-- JOSE de firma/audiencia del token OAuth se hace antes de invocar la de
-- OAuth; esta SQL no valida el token, solo revalida en DB la conexión
-- exacta, la evidencia de sesión web vigente y, para OAuth, que la
-- sesión del token (distinta del origen web) sigue viva con ese usuario
-- y ese cliente OAuth exactos. El logout web no elimina esa sesión.

SELECT set_config('test.demo1',
  (SELECT id::text FROM public.empresas WHERE nombre = 'RRHH Demo S.A.'), true);
SELECT set_config('test.admin', '00000000-0000-4000-8000-000000000101', true);
SELECT set_config('test.empleado', '00000000-0000-4000-8000-000000000105', true);
SELECT set_config('test.huella_clave', repeat('a', 64), true);
SELECT set_config('test.huella_clave_sin_ev', repeat('b', 64), true);
SELECT set_config('test.huella_clave_rev', repeat('c', 64), true);
SELECT set_config('test.huella_clave_ven', repeat('d', 64), true);
SELECT set_config('test.huella_clave_sinpermiso', repeat('e', 64), true);
SELECT set_config('test.cliente_emp', 'e1111111-1111-4111-8111-111111111111', true);
SELECT set_config('test.cliente_admin', 'e2222222-2222-4222-8222-222222222222', true);
SELECT set_config('test.cliente_rev', 'e3333333-3333-4333-8333-333333333333', true);
SELECT set_config('test.cliente_sin_ev', 'e4444444-4444-4444-8444-444444444444', true);
SELECT set_config('test.s_web_emp', 'a1111111-1111-4111-8111-111111111111', true);
SELECT set_config('test.s_web_admin', 'a2222222-2222-4222-8222-222222222222', true);
SELECT set_config('test.s_oauth_emp', 'f1111111-1111-4111-8111-111111111111', true);
SELECT set_config('test.s_oauth_admin', 'f2222222-2222-4222-8222-222222222222', true);
SELECT set_config('test.s_oauth_rev', 'f3333333-3333-4333-8333-333333333333', true);
SELECT set_config('test.s_oauth_sin_ev', 'f4444444-4444-4444-8444-444444444444', true);
SELECT set_config('test.s_otra_persona', 'f5555555-5555-4555-8555-555555555555', true);
SELECT set_config('test.s_otro_cliente', 'f6666666-6666-4666-8666-666666666666', true);
SELECT set_config('test.s_oauth_vencida', 'f7777777-7777-4777-8777-777777777777', true);
SELECT set_config('test.factor_emp', 'c1111111-1111-4111-8111-111111111111', true);
SELECT set_config('test.ultimo_clave', '2026-01-02 03:04:05+00', true);
SELECT set_config('test.ultimo_oauth', '2026-02-03 04:05:06+00', true);

-- Factor verificado del empleado: su evidencia nace con doble factor.
INSERT INTO auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at, secret)
VALUES (current_setting('test.factor_emp')::uuid, current_setting('test.empleado')::uuid,
        'totp', 'verified', statement_timestamp(), statement_timestamp(), 'secreto');

-- Clientes OAuth de Supabase Auth para las sesiones del token OAuth.
INSERT INTO auth.oauth_clients (id, registration_type, redirect_uris, grant_types, token_endpoint_auth_method)
VALUES
  (current_setting('test.cliente_emp')::uuid, 'manual', 'http://127.0.0.1/callback', 'authorization_code', 'none'),
  (current_setting('test.cliente_admin')::uuid, 'manual', 'http://127.0.0.1/callback', 'authorization_code', 'none'),
  (current_setting('test.cliente_rev')::uuid, 'manual', 'http://127.0.0.1/callback', 'authorization_code', 'none'),
  (current_setting('test.cliente_sin_ev')::uuid, 'manual', 'http://127.0.0.1/callback', 'authorization_code', 'none');

-- Sesiones: las web de origen (oauth_client_id nulo) y las propias del
-- token OAuth (aal1, oauth_client_id exacto, distintas de las web).
INSERT INTO auth.sessions (id, user_id, aal, oauth_client_id)
VALUES
  (current_setting('test.s_web_emp')::uuid, current_setting('test.empleado')::uuid, 'aal2', NULL),
  (current_setting('test.s_web_admin')::uuid, current_setting('test.admin')::uuid, 'aal1', NULL),
  (current_setting('test.s_oauth_emp')::uuid, current_setting('test.empleado')::uuid, 'aal1',
   current_setting('test.cliente_emp')::uuid),
  (current_setting('test.s_oauth_admin')::uuid, current_setting('test.admin')::uuid, 'aal1',
   current_setting('test.cliente_admin')::uuid),
  (current_setting('test.s_oauth_rev')::uuid, current_setting('test.empleado')::uuid, 'aal1',
   current_setting('test.cliente_rev')::uuid),
  (current_setting('test.s_oauth_sin_ev')::uuid, current_setting('test.admin')::uuid, 'aal1',
   current_setting('test.cliente_sin_ev')::uuid),
  -- Misma sesión ajena en usuario: cliente del empleado, usuario ADMIN.
  (current_setting('test.s_otra_persona')::uuid, current_setting('test.admin')::uuid, 'aal1',
   current_setting('test.cliente_emp')::uuid),
  -- Mismo usuario, otro cliente OAuth en la sesión.
  (current_setting('test.s_otro_cliente')::uuid, current_setting('test.empleado')::uuid, 'aal1',
   current_setting('test.cliente_admin')::uuid),
  (current_setting('test.s_oauth_vencida')::uuid, current_setting('test.empleado')::uuid, 'aal1',
   current_setting('test.cliente_emp')::uuid);
UPDATE auth.sessions
   SET not_after = statement_timestamp() - interval '1 second'
 WHERE id = current_setting('test.s_oauth_vencida')::uuid;

INSERT INTO private.conexiones_mcp
  (empresa_id, usuario_id, integracion, nombre, tipo, puede_conectar, permite_escritura, huella_clave, expira_en, ultimo_uso_en)
VALUES
  (current_setting('test.demo1')::bigint, current_setting('test.admin')::uuid,
   'script', 'Clave ADMIN', 'CLAVE', true, true, current_setting('test.huella_clave'),
   statement_timestamp() + interval '90 days', current_setting('test.ultimo_clave')::timestamptz),
  (current_setting('test.demo1')::bigint, current_setting('test.empleado')::uuid,
   'script', 'Clave sin evidencia', 'CLAVE', true, false, current_setting('test.huella_clave_sin_ev'),
   NULL, NULL),
  (current_setting('test.demo1')::bigint, current_setting('test.admin')::uuid,
   'script', 'Clave sin permiso', 'CLAVE', false, false, current_setting('test.huella_clave_sinpermiso'),
   NULL, NULL),
  (current_setting('test.demo1')::bigint, current_setting('test.admin')::uuid,
   'script', 'Clave vencida', 'CLAVE', true, false, current_setting('test.huella_clave_ven'),
   statement_timestamp() - interval '1 day', NULL);
INSERT INTO private.conexiones_mcp
  (empresa_id, usuario_id, integracion, nombre, tipo, estado, puede_conectar, permite_escritura, huella_clave, revocado_en)
VALUES
  (current_setting('test.demo1')::bigint, current_setting('test.empleado')::uuid,
   'script', 'Clave revocada', 'CLAVE', 'REVOCADA', true, false, current_setting('test.huella_clave_rev'),
   statement_timestamp());
INSERT INTO private.conexiones_mcp
  (empresa_id, usuario_id, integracion, nombre, tipo, puede_conectar, permite_escritura, client_id, ultimo_uso_en)
VALUES
  (current_setting('test.demo1')::bigint, current_setting('test.empleado')::uuid,
   'opencode', 'OAuth del empleado', 'OAUTH', true, false, current_setting('test.cliente_emp'),
   current_setting('test.ultimo_oauth')::timestamptz),
  (current_setting('test.demo1')::bigint, current_setting('test.admin')::uuid,
   'opencode', 'OAuth del ADMIN', 'OAUTH', true, false, current_setting('test.cliente_admin'),
   NULL),
  (current_setting('test.demo1')::bigint, current_setting('test.admin')::uuid,
   'opencode', 'OAuth sin evidencia', 'OAUTH', true, false, current_setting('test.cliente_sin_ev'),
   NULL);
INSERT INTO private.conexiones_mcp
  (empresa_id, usuario_id, integracion, nombre, tipo, estado, puede_conectar, permite_escritura, client_id, revocado_en)
VALUES
  (current_setting('test.demo1')::bigint, current_setting('test.empleado')::uuid,
   'opencode', 'OAuth revocada', 'OAUTH', 'REVOCADA', true, false, current_setting('test.cliente_rev'),
   statement_timestamp());

SELECT set_config('test.c_clave',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = current_setting('test.huella_clave')), true);
SELECT set_config('test.c_clave_sin_ev',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = current_setting('test.huella_clave_sin_ev')), true);
SELECT set_config('test.c_clave_rev',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = current_setting('test.huella_clave_rev')), true);
SELECT set_config('test.c_oauth_emp',
  (SELECT id::text FROM private.conexiones_mcp WHERE client_id = current_setting('test.cliente_emp')), true);
SELECT set_config('test.c_oauth_admin',
  (SELECT id::text FROM private.conexiones_mcp WHERE client_id = current_setting('test.cliente_admin')), true);
SELECT set_config('test.c_oauth_rev',
  (SELECT id::text FROM private.conexiones_mcp WHERE client_id = current_setting('test.cliente_rev')), true);

INSERT INTO private.evidencia_sesion_web_mcp
  (conexion_id, empresa_id, usuario_id, sesion_origen_id, tenia_doble_factor, factor_id, sesion_origen_aal2)
VALUES
  (current_setting('test.c_clave')::bigint, current_setting('test.demo1')::bigint,
   current_setting('test.admin')::uuid, current_setting('test.s_web_admin')::uuid, false, NULL, false),
  ((SELECT id FROM private.conexiones_mcp WHERE huella_clave = current_setting('test.huella_clave_sinpermiso')),
   current_setting('test.demo1')::bigint, current_setting('test.admin')::uuid,
   current_setting('test.s_web_admin')::uuid, false, NULL, false),
  ((SELECT id FROM private.conexiones_mcp WHERE huella_clave = current_setting('test.huella_clave_ven')),
   current_setting('test.demo1')::bigint, current_setting('test.admin')::uuid,
   current_setting('test.s_web_admin')::uuid, false, NULL, false),
  (current_setting('test.c_clave_rev')::bigint, current_setting('test.demo1')::bigint,
   current_setting('test.empleado')::uuid, current_setting('test.s_web_emp')::uuid, true,
   current_setting('test.factor_emp')::uuid, true),
  (current_setting('test.c_oauth_emp')::bigint, current_setting('test.demo1')::bigint,
   current_setting('test.empleado')::uuid, current_setting('test.s_web_emp')::uuid, true,
   current_setting('test.factor_emp')::uuid, true),
  (current_setting('test.c_oauth_admin')::bigint, current_setting('test.demo1')::bigint,
   current_setting('test.admin')::uuid, current_setting('test.s_web_admin')::uuid, false, NULL, false),
  (current_setting('test.c_oauth_rev')::bigint, current_setting('test.demo1')::bigint,
   current_setting('test.empleado')::uuid, current_setting('test.s_web_emp')::uuid, true,
   current_setting('test.factor_emp')::uuid, true);

-- Alcance concedido a cada conexión (no el del perfil): la clave del
-- ADMIN en orden inverso al esperado para probar el orden del arreglo.
INSERT INTO private.conexion_mcp_permisos (conexion_id, permiso_id)
SELECT current_setting('test.c_clave')::bigint, id FROM public.permisos WHERE codigo = 'planilla:leer';
INSERT INTO private.conexion_mcp_permisos (conexion_id, permiso_id)
SELECT current_setting('test.c_clave')::bigint, id FROM public.permisos WHERE codigo = 'personal:leer';
INSERT INTO private.conexion_mcp_permisos (conexion_id, permiso_id)
SELECT current_setting('test.c_oauth_emp')::bigint, id FROM public.permisos WHERE codigo = 'vacaciones:leer';

-- 1. Mínima autoridad: solo EXECUTE para rrhh_app; ninguna tabla directa
--    (ni auth.sessions) para rrhh_app/anon/authenticated.
SELECT ok(
  NOT has_table_privilege('rrhh_app', 'private.conexiones_mcp', 'SELECT')
  AND NOT has_table_privilege('rrhh_app', 'private.conexiones_mcp', 'INSERT')
  AND NOT has_table_privilege('rrhh_app', 'private.conexiones_mcp', 'UPDATE')
  AND NOT has_table_privilege('rrhh_app', 'private.conexiones_mcp', 'DELETE')
  AND NOT has_table_privilege('rrhh_app', 'private.conexion_mcp_permisos', 'SELECT')
  AND NOT has_table_privilege('rrhh_app', 'private.evidencia_sesion_web_mcp', 'SELECT')
  AND NOT has_table_privilege('rrhh_app', 'private.configuracion_mcp', 'SELECT')
  AND NOT has_table_privilege('rrhh_app', 'auth.sessions', 'SELECT')
  AND NOT has_table_privilege('anon', 'private.conexiones_mcp', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'private.conexiones_mcp', 'SELECT')
  AND has_function_privilege('rrhh_app', 'private.resolver_conexion_mcp_clave(text)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.resolver_conexion_mcp_oauth(uuid, text, uuid)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'private.resolver_conexion_mcp_clave(text)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'private.resolver_conexion_mcp_clave(text)', 'EXECUTE')
  AND NOT has_function_privilege('service_role', 'private.resolver_conexion_mcp_clave(text)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'private.resolver_conexion_mcp_oauth(uuid, text, uuid)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'private.resolver_conexion_mcp_oauth(uuid, text, uuid)', 'EXECUTE')
  AND NOT has_function_privilege('service_role', 'private.resolver_conexion_mcp_oauth(uuid, text, uuid)', 'EXECUTE'),
  'TK-85: resolución solo por funciones privadas EXECUTE rrhh_app, sin acceso directo a tablas'
);

-- CLAVE verde: credencial exacta + evidencia vigente.
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_clave(current_setting('test.huella_clave'))),
  1::bigint, 'TK-85: la huella exacta de una conexión CLAVE vigente resuelve una fila'
);
SELECT ok(
  EXISTS (
    SELECT 1 FROM private.resolver_conexion_mcp_clave(current_setting('test.huella_clave')) AS r
    WHERE r.id = current_setting('test.c_clave')::bigint
      AND r.usuario_id = current_setting('test.admin')::uuid
      AND r.empresa_id = current_setting('test.demo1')::bigint
      AND r.tipo = 'CLAVE'
      AND r.permite_escritura
      AND r.expira_en IS NOT NULL
      AND r.expira_en > statement_timestamp()
      AND NOT r.evidencia_tenia_factor
  ),
  'TK-85: CLAVE devuelve titular, empresa exacta, tipo, escritura, vencimiento y evidencia_tenia_factor=false'
);
SELECT is(
  (SELECT permisos FROM private.resolver_conexion_mcp_clave(current_setting('test.huella_clave'))),
  ARRAY['personal:leer', 'planilla:leer']::text[],
  'TK-85: permisos son solo los concedidos a la conexión, en orden por código'
);
SELECT is(
  (SELECT ultimo_uso_en FROM private.conexiones_mcp WHERE id = current_setting('test.c_clave')::bigint),
  current_setting('test.ultimo_clave')::timestamptz,
  'TK-85: resolver una CLAVE no muta ultimo_uso_en (queda para la auditoría por operación)'
);

-- CLAVE: exactitud de la credencial.
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_clave(repeat('9', 64))),
  0::bigint, 'TK-85: una huella inexistente no resuelve ninguna conexión'
);
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_clave(NULL::text)),
  0::bigint, 'TK-85: una huella nula no resuelve ninguna conexión'
);
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_clave(upper(current_setting('test.huella_clave')))),
  0::bigint, 'TK-85: la huella se compara exacta (la mayúscula no coincide)'
);
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_clave(current_setting('test.cliente_emp'))),
  0::bigint, 'TK-85: un client_id OAuth no resuelve como huella de CLAVE'
);

-- CLAVE: sin evidencia, revocada, vencida, sin permiso, fuera de alcance.
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_clave(current_setting('test.huella_clave_sin_ev'))),
  0::bigint, 'TK-85: sin evidencia de sesión web vigente la CLAVE no se concede'
);
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_clave(current_setting('test.huella_clave_rev'))),
  0::bigint, 'TK-85: una CLAVE revocada no se concede'
);
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_clave(current_setting('test.huella_clave_ven'))),
  0::bigint, 'TK-85: una CLAVE vencida no se concede'
);
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_clave(current_setting('test.huella_clave_sinpermiso'))),
  0::bigint, 'TK-85: una CLAVE sin permiso de conexión no se concede'
);
UPDATE public.empresa_usuarios SET activo = false
 WHERE empresa_id = current_setting('test.demo1')::bigint
   AND usuario_id = current_setting('test.admin')::uuid;
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_clave(current_setting('test.huella_clave'))),
  0::bigint, 'TK-85: con la membresía inactiva la CLAVE no se concede'
);
UPDATE public.empresa_usuarios SET activo = true, estado = 'PENDIENTE'
 WHERE empresa_id = current_setting('test.demo1')::bigint
   AND usuario_id = current_setting('test.admin')::uuid;
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_clave(current_setting('test.huella_clave'))),
  0::bigint, 'TK-85: con la membresía pendiente la CLAVE no se concede'
);
UPDATE public.empresa_usuarios SET estado = 'ACTIVA'
 WHERE empresa_id = current_setting('test.demo1')::bigint
   AND usuario_id = current_setting('test.admin')::uuid;
UPDATE public.empresas SET activa = false WHERE id = current_setting('test.demo1')::bigint;
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_clave(current_setting('test.huella_clave'))),
  0::bigint, 'TK-85: con la empresa suspendida la CLAVE no se concede'
);
UPDATE public.empresas SET activa = true WHERE id = current_setting('test.demo1')::bigint;
UPDATE public.usuarios SET activo = false WHERE id = current_setting('test.admin')::uuid;
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_clave(current_setting('test.huella_clave'))),
  0::bigint, 'TK-85: con la cuenta inactiva la CLAVE no se concede'
);
UPDATE public.usuarios SET activo = true WHERE id = current_setting('test.admin')::uuid;

-- OAUTH verde: par exacto + sesión OAuth viva + evidencia vigente.
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_oauth(
     current_setting('test.empleado')::uuid, current_setting('test.cliente_emp'),
     current_setting('test.s_oauth_emp')::uuid)),
  1::bigint, 'TK-85: usuario+cliente+sesión OAuth exactos resuelven una fila'
);
SELECT ok(
  EXISTS (
    SELECT 1 FROM private.resolver_conexion_mcp_oauth(
      current_setting('test.empleado')::uuid, current_setting('test.cliente_emp'),
      current_setting('test.s_oauth_emp')::uuid) AS r
    WHERE r.id = current_setting('test.c_oauth_emp')::bigint
      AND r.usuario_id = current_setting('test.empleado')::uuid
      AND r.empresa_id = current_setting('test.demo1')::bigint
      AND r.tipo = 'OAUTH'
      AND NOT r.permite_escritura
      AND r.expira_en IS NULL
      AND r.evidencia_tenia_factor
  ),
  'TK-85: OAUTH devuelve titular, empresa exacta, tipo y evidencia_tenia_factor=true de la evidencia vigente'
);
SELECT is(
  (SELECT permisos FROM private.resolver_conexion_mcp_oauth(
     current_setting('test.empleado')::uuid, current_setting('test.cliente_emp'),
     current_setting('test.s_oauth_emp')::uuid)),
  ARRAY['vacaciones:leer']::text[],
  'TK-85: el alcance OAuth es solo el concedido a la conexión, no todo el del perfil'
);
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_oauth(
     current_setting('test.admin')::uuid, current_setting('test.cliente_admin'),
     current_setting('test.s_oauth_admin')::uuid)),
  1::bigint, 'TK-85: la conexión OAUTH del ADMIN también resuelve con su sesión propia'
);
SELECT is(
  (SELECT permisos FROM private.resolver_conexion_mcp_oauth(
     current_setting('test.admin')::uuid, current_setting('test.cliente_admin'),
     current_setting('test.s_oauth_admin')::uuid)),
  '{}'::text[],
  'TK-85: una conexión sin permisos concedidos devuelve arreglo vacío (no nulo)'
);
SELECT ok(
  EXISTS (
    SELECT 1 FROM private.resolver_conexion_mcp_oauth(
      current_setting('test.admin')::uuid, current_setting('test.cliente_admin'),
      current_setting('test.s_oauth_admin')::uuid) AS r
    WHERE NOT r.evidencia_tenia_factor AND NOT r.permite_escritura AND r.expira_en IS NULL
  ),
  'TK-85: OAUTH sin factor al emitir devuelve evidencia_tenia_factor=false'
);
-- Logout web: la sesión de origen web se elimina; la OAuth sigue viva.
DELETE FROM auth.sessions WHERE id = current_setting('test.s_web_emp')::uuid;
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_oauth(
     current_setting('test.empleado')::uuid, current_setting('test.cliente_emp'),
     current_setting('test.s_oauth_emp')::uuid)),
  1::bigint, 'TK-85: el logout web (origen) no revoca la resolución OAuth ni su sesión propia'
);
SELECT is(
  (SELECT ultimo_uso_en FROM private.conexiones_mcp WHERE id = current_setting('test.c_oauth_emp')::bigint),
  current_setting('test.ultimo_oauth')::timestamptz,
  'TK-85: resolver OAUTH no muta ultimo_uso_en'
);

-- OAUTH: exactitud de cliente, usuario y sesión (sin truncar el cliente).
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_oauth(
     current_setting('test.empleado')::uuid, current_setting('test.cliente_admin'),
     current_setting('test.s_oauth_emp')::uuid)),
  0::bigint, 'TK-85: el cliente de otra conexión no resuelve para este usuario'
);
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_oauth(
     current_setting('test.empleado')::uuid,
     left(current_setting('test.cliente_emp'), 20),
     current_setting('test.s_oauth_emp')::uuid)),
  0::bigint, 'TK-85: un prefijo truncado del cliente no resuelve (comparación exacta completa)'
);
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_oauth(
     current_setting('test.admin')::uuid, current_setting('test.cliente_emp'),
     current_setting('test.s_oauth_emp')::uuid)),
  0::bigint, 'TK-85: el par cliente de otro usuario no resuelve'
);
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_oauth(
     current_setting('test.empleado')::uuid, current_setting('test.cliente_emp'),
     current_setting('test.s_otra_persona')::uuid)),
  0::bigint, 'TK-85: la sesión OAuth de otra persona no resuelve aunque el cliente sea el exacto'
);
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_oauth(
     current_setting('test.empleado')::uuid, current_setting('test.cliente_emp'),
     current_setting('test.s_otro_cliente')::uuid)),
  0::bigint, 'TK-85: la sesión OAuth de otro cliente no resuelve aunque el usuario sea el exacto'
);
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_oauth(
     current_setting('test.empleado')::uuid, current_setting('test.cliente_emp'),
     current_setting('test.s_oauth_vencida')::uuid)),
  0::bigint, 'TK-85: una sesión OAuth vencida no resuelve'
);
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_oauth(
     current_setting('test.empleado')::uuid, current_setting('test.cliente_emp'),
     'f9999999-9999-4999-8999-999999999999'::uuid)),
  0::bigint, 'TK-85: una sesión OAuth inexistente no resuelve'
);
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_oauth(
     current_setting('test.admin')::uuid, current_setting('test.cliente_admin'),
     current_setting('test.s_web_admin')::uuid)),
  0::bigint, 'TK-85: la sesión web de origen no sirve como sesión del token OAuth'
);
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_oauth(
     current_setting('test.empleado')::uuid, current_setting('test.cliente_emp'), NULL::uuid)),
  0::bigint, 'TK-85: sin sesión OAuth no se concede'
);
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_oauth(
     NULL::uuid, current_setting('test.cliente_emp'), current_setting('test.s_oauth_emp')::uuid))
  + (SELECT count(*) FROM private.resolver_conexion_mcp_oauth(
     current_setting('test.empleado')::uuid, NULL::text, current_setting('test.s_oauth_emp')::uuid)),
  0::bigint, 'TK-85: usuario o cliente nulos no resuelven'
);

-- OAUTH: revocada, sin evidencia y fuera de alcance por membresía.
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_oauth(
     current_setting('test.empleado')::uuid, current_setting('test.cliente_rev'),
     current_setting('test.s_oauth_rev')::uuid)),
  0::bigint, 'TK-85: una conexión OAUTH revocada no se concede'
);
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_oauth(
     current_setting('test.admin')::uuid, current_setting('test.cliente_sin_ev'),
     current_setting('test.s_oauth_sin_ev')::uuid)),
  0::bigint, 'TK-85: una conexión OAUTH sin evidencia vigente no se concede'
);
UPDATE public.empresa_usuarios SET activo = false
 WHERE empresa_id = current_setting('test.demo1')::bigint
   AND usuario_id = current_setting('test.empleado')::uuid;
SELECT is(
  (SELECT count(*) FROM private.resolver_conexion_mcp_oauth(
     current_setting('test.empleado')::uuid, current_setting('test.cliente_emp'),
     current_setting('test.s_oauth_emp')::uuid)),
  0::bigint, 'TK-85: con la membresía inactiva la resolución OAUTH no se concede'
);
UPDATE public.empresa_usuarios SET activo = true
 WHERE empresa_id = current_setting('test.demo1')::bigint
   AND usuario_id = current_setting('test.empleado')::uuid;

-- El entorno pgTAP no puede SET ROLE (ver empresa_configuracion_test.sql):
-- la ejecución como rrhh_app queda probada por los privilegios del test 1
-- (EXECUTE sí, SELECT sobre tablas privadas y auth.sessions no).

SELECT * FROM finish();
ROLLBACK;
