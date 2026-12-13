BEGIN;
SELECT plan(44);
SELECT has_table('private', 'conexion_mcp_permisos', 'RN-MCP-02: permisos concedidos por conexión');
SELECT ok(NOT has_table_privilege('rrhh_app', 'private.conexion_mcp_permisos', 'SELECT'),
  'RN-MCP-02: el rol de aplicación no lee las concesiones directamente');

-- TK-85: fundacion privada de conexiones MCP (solo SQL, sin CRUD publicado
-- ni hook autoactivado). La configuracion parte VACIA: sin fila explicita
-- el hook falla cerrado para MCP y no toca los tokens web.

SELECT set_config('test.demo1',
  (SELECT id::text FROM public.empresas WHERE nombre = 'RRHH Demo S.A.'), true);
SELECT set_config('test.demo2',
  (SELECT id::text FROM public.empresas WHERE nombre = 'Segunda Demo S.A.'), true);
SELECT set_config('test.admin', '00000000-0000-4000-8000-000000000101', true);
SELECT set_config('test.empleado', '00000000-0000-4000-8000-000000000105', true);
SELECT set_config('test.admin2', '00000000-0000-4000-8000-000000000106', true);
SELECT set_config('test.aud', 'https://mcp.rrhh.local/mcp', true);
-- Huella de prueba: SHA-256 hexadecimal (64 caracteres), nunca el secreto.
SELECT set_config('test.huella1',
  'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', true);
SELECT set_config('test.huella2',
  'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb', true);

-- 1. Minima autoridad: RLS activo, sin CRUD para rrhh_app/anon/authenticated;
--    el hook solo lo ejecuta supabase_auth_admin.
SELECT ok(
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'private.conexiones_mcp'::regclass)
  AND (SELECT relrowsecurity FROM pg_class WHERE oid = 'private.configuracion_mcp'::regclass)
  AND NOT has_table_privilege('rrhh_app', 'private.conexiones_mcp', 'SELECT')
  AND NOT has_table_privilege('rrhh_app', 'private.conexiones_mcp', 'INSERT')
  AND NOT has_table_privilege('rrhh_app', 'private.conexiones_mcp', 'UPDATE')
  AND NOT has_table_privilege('rrhh_app', 'private.conexiones_mcp', 'DELETE')
  AND NOT has_table_privilege('rrhh_app', 'private.configuracion_mcp', 'SELECT')
  AND NOT has_table_privilege('anon', 'private.conexiones_mcp', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'private.conexiones_mcp', 'SELECT')
  AND NOT has_table_privilege('rrhh_app', 'private.evidencia_sesion_web_mcp', 'SELECT')
  AND has_function_privilege('rrhh_app', 'private.registrar_evidencia_sesion_web_mcp(bigint, uuid)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.evidencia_sesion_web_mcp_vigente(bigint)', 'EXECUTE')
  AND has_function_privilege('supabase_auth_admin', 'private.evidencia_sesion_web_mcp_vigente(bigint)', 'EXECUTE')
  AND has_function_privilege('supabase_auth_admin', 'private.custom_access_token_hook(jsonb)', 'EXECUTE')
  AND NOT has_function_privilege('rrhh_app', 'private.custom_access_token_hook(jsonb)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'private.custom_access_token_hook(jsonb)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'private.custom_access_token_hook(jsonb)', 'EXECUTE')
  AND NOT has_function_privilege('service_role', 'private.custom_access_token_hook(jsonb)', 'EXECUTE'),
  'TK-85: RLS activo y sin CRUD publicado; hook solo para supabase_auth_admin'
);

-- 2. Configuracion: una sola fila explicita posible; parte vacia.
SELECT is((SELECT count(*) FROM private.configuracion_mcp), 0::bigint,
  'TK-85: sin valor explicito en DB la configuracion esta vacia (fail closed)');
SELECT throws_ok(
  $$ INSERT INTO private.configuracion_mcp (id, audiencia_mcp) VALUES (1, '   ') $$,
  '23514', NULL,
  'TK-85: la audiencia configurada no puede estar vacia'
);
INSERT INTO private.configuracion_mcp (id, audiencia_mcp)
VALUES (1, current_setting('test.aud'));
SELECT throws_ok(
  $$ INSERT INTO private.configuracion_mcp (id, audiencia_mcp)
     VALUES (2, 'https://otra.rrhh.local/mcp') $$,
  '23514', NULL,
  'TK-85: un solo valor de configuracion (una sola fila)'
);

-- 3. Membresia compuesta: empresa_id+usuario_id deben ser una membresia real.
SELECT throws_ok(
  $$ INSERT INTO private.conexiones_mcp
       (empresa_id, usuario_id, integracion, nombre, tipo, puede_conectar, client_id)
     SELECT current_setting('test.demo1')::bigint, current_setting('test.admin2')::uuid,
            'opencode', 'Ajena', 'OAUTH', true, 'cliente-ajeno' $$,
  '23503', NULL,
  'TK-85: sin membresia en esa empresa la conexion no se crea (FK compuesta)'
);
SELECT throws_ok(
  $$ INSERT INTO private.conexiones_mcp
       (empresa_id, usuario_id, integracion, nombre, tipo, puede_conectar, client_id)
     VALUES (999999999, current_setting('test.admin')::uuid,
             'opencode', 'Inexistente', 'OAUTH', true, 'cliente-x') $$,
  '23503', NULL,
  'TK-85: una empresa inexistente tampoco admite conexion'
);

-- 4. OAUTH valido: por client_id, sin huella de clave.
INSERT INTO private.conexiones_mcp
  (empresa_id, usuario_id, integracion, nombre, tipo, puede_conectar, permite_escritura, client_id)
VALUES
  (current_setting('test.demo1')::bigint, current_setting('test.admin')::uuid,
   'opencode', 'OpenCode del ADMIN', 'OAUTH', true, false, 'cliente-mcp-uno');
SELECT set_config('test.conexion1',
  (SELECT id::text FROM private.conexiones_mcp
   WHERE usuario_id = current_setting('test.admin')::uuid
     AND client_id = 'cliente-mcp-uno'), true);
SELECT is(
  (SELECT tipo::text || '/' || estado::text || '/' || client_id || '/' ||
          (huella_clave IS NULL)::text || '/' || puede_conectar::text || '/' ||
          permite_escritura::text
   FROM private.conexiones_mcp WHERE id = current_setting('test.conexion1')::bigint),
  'OAUTH/ACTIVA/cliente-mcp-uno/true/true/false',
  'TK-85: OAUTH nace ACTIVA, con permiso de conexion y sin escritura por defecto'
);

-- Un solo par activo (usuario, client_id), incluso entre empresas.
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id)
SELECT current_setting('test.demo2')::bigint, current_setting('test.admin')::uuid, id
FROM public.perfiles WHERE codigo = 'ADMIN';
SELECT throws_ok(
  $$ INSERT INTO private.conexiones_mcp
       (empresa_id, usuario_id, integracion, nombre, tipo, puede_conectar, client_id)
     SELECT current_setting('test.demo2')::bigint, current_setting('test.admin')::uuid,
            'claude-code', 'Segunda empresa', 'OAUTH', true, 'cliente-mcp-uno' $$,
  '23505', NULL,
  'TK-85: un solo par activo (usuario, client_id) resuelve la empresa sin ambiguedad'
);
DELETE FROM public.empresa_usuarios
 WHERE empresa_id = current_setting('test.demo2')::bigint
   AND usuario_id = current_setting('test.admin')::uuid;

-- El mismo client_id si puede usarlo otro usuario (la clave es el par).
INSERT INTO private.conexiones_mcp
  (empresa_id, usuario_id, integracion, nombre, tipo, puede_conectar, client_id)
VALUES
  (current_setting('test.demo1')::bigint, current_setting('test.empleado')::uuid,
   'opencode', 'OpenCode del empleado', 'OAUTH', true, 'cliente-mcp-uno');
SELECT is(
  (private.custom_access_token_hook(jsonb_build_object(
    'user_id', current_setting('test.empleado'),
    'authentication_method', 'oauth',
    'claims', jsonb_build_object(
      'aud', 'authenticated', 'sub', current_setting('test.empleado'),
      'role', 'authenticated', 'client_id', 'cliente-mcp-uno')))->'claims'->>'aud'),
  'authenticated',
  'TK-85: sin evidencia de sesion web el par activo todavia no recibe audiencia MCP'
);
INSERT INTO private.evidencia_sesion_web_mcp
  (conexion_id, empresa_id, usuario_id, sesion_origen_id, tenia_doble_factor)
SELECT id, empresa_id, usuario_id,
       'd1111111-1111-4111-8111-111111111111'::uuid, false
FROM private.conexiones_mcp
WHERE usuario_id = current_setting('test.empleado')::uuid
  AND client_id = 'cliente-mcp-uno';
SELECT is(
  private.custom_access_token_hook(jsonb_build_object(
    'user_id', current_setting('test.empleado'),
    'authentication_method', 'oauth',
    'claims', jsonb_build_object(
      'aud', 'authenticated', 'sub', current_setting('test.empleado'),
      'role', 'authenticated', 'client_id', 'cliente-mcp-uno')))->'claims'->>'aud',
  current_setting('test.aud'),
  'TK-85: el par (usuario, client_id) de otro usuario resuelve su propia conexion'
);

-- 5. Identificador segun tipo: OAUTH lleva client_id sin huella; CLAVE, huella sin client_id.
SELECT throws_ok(
  $$ INSERT INTO private.conexiones_mcp
       (empresa_id, usuario_id, integracion, nombre, tipo, puede_conectar)
     SELECT current_setting('test.demo1')::bigint, current_setting('test.admin')::uuid,
            'opencode', 'Sin cliente', 'OAUTH', true $$,
  '23514', NULL,
  'TK-85: OAUTH exige client_id'
);
SELECT throws_ok(
  $$ INSERT INTO private.conexiones_mcp
       (empresa_id, usuario_id, integracion, nombre, tipo, puede_conectar, client_id, huella_clave)
     SELECT current_setting('test.demo1')::bigint, current_setting('test.admin')::uuid,
            'opencode', 'Mezclada', 'OAUTH', true, 'cliente-soolo', current_setting('test.huella1') $$,
  '23514', NULL,
  'TK-85: OAUTH no lleva huella de clave'
);
SELECT throws_ok(
  $$ INSERT INTO private.conexiones_mcp
       (empresa_id, usuario_id, integracion, nombre, tipo, puede_conectar, huella_clave)
     SELECT current_setting('test.demo1')::bigint, current_setting('test.admin')::uuid,
            'opencode', 'En claro', 'CLAVE', true, 'secreto-en-claro' $$,
  '23514', NULL,
  'TK-85: CLAVE guarda solo huella SHA-256 hexadecimal, nunca el secreto en claro'
);
SELECT throws_ok(
  $$ INSERT INTO private.conexiones_mcp
       (empresa_id, usuario_id, integracion, nombre, tipo, puede_conectar, client_id, huella_clave)
     SELECT current_setting('test.demo1')::bigint, current_setting('test.admin')::uuid,
            'opencode', 'Mezclada', 'CLAVE', true, 'cliente-x', current_setting('test.huella1') $$,
  '23514', NULL,
  'TK-85: CLAVE no lleva client_id de OAuth'
);

-- 6. CLAVE: lectura sin vencimiento si; escritura solo con vencimiento.
INSERT INTO private.conexiones_mcp
  (empresa_id, usuario_id, integracion, nombre, tipo, puede_conectar, permite_escritura, huella_clave)
VALUES
  (current_setting('test.demo1')::bigint, current_setting('test.admin')::uuid,
   'script', 'Clave de lectura', 'CLAVE', true, false, current_setting('test.huella1'));
SELECT is(
  (SELECT count(*) FROM private.conexiones_mcp
   WHERE tipo = 'CLAVE' AND huella_clave = current_setting('test.huella1')),
  1::bigint, 'TK-85: CLAVE de lectura puede no tener vencimiento'
);
SELECT throws_ok(
  $$ INSERT INTO private.conexiones_mcp
       (empresa_id, usuario_id, integracion, nombre, tipo, puede_conectar, permite_escritura, huella_clave)
     SELECT current_setting('test.demo1')::bigint, current_setting('test.admin')::uuid,
            'script', 'Clave de escritura eterna', 'CLAVE', true, true, current_setting('test.huella2') $$,
  '23514', NULL,
  'TK-85: CLAVE con escritura exige vencimiento'
);
INSERT INTO private.conexiones_mcp
  (empresa_id, usuario_id, integracion, nombre, tipo, puede_conectar, permite_escritura, huella_clave, expira_en)
VALUES
  (current_setting('test.demo1')::bigint, current_setting('test.admin')::uuid,
   'script', 'Clave de escritura', 'CLAVE', true, true, current_setting('test.huella2'),
   statement_timestamp() + interval '90 days');
SELECT is(
  (SELECT count(*) FROM private.conexiones_mcp
   WHERE tipo = 'CLAVE' AND permite_escritura AND expira_en IS NOT NULL),
  1::bigint, 'TK-85: CLAVE con escritura y vencimiento se registra'
);
SELECT throws_ok(
  $$ INSERT INTO private.conexiones_mcp
       (empresa_id, usuario_id, integracion, nombre, tipo, puede_conectar, permite_escritura, huella_clave)
     SELECT current_setting('test.demo1')::bigint, current_setting('test.empleado')::uuid,
            'script', 'Duplicada', 'CLAVE', true, false, current_setting('test.huella2') $$,
  '23505', NULL,
  'TK-85: una huella activa identifica una sola conexion CLAVE'
);
SELECT throws_ok(
  $$ INSERT INTO private.conexiones_mcp
       (empresa_id, usuario_id, integracion, nombre, tipo, puede_conectar, permite_escritura, huella_clave, expira_en)
     SELECT current_setting('test.demo1')::bigint, current_setting('test.admin')::uuid,
            'script', 'Escritura sin conexion', 'CLAVE', false, true, repeat('c', 64),
            statement_timestamp() + interval '90 days' $$,
  '23514', NULL,
  'TK-85: escritura explicita exige permiso de conexion'
);

-- 7. Estado revocable coherente con su marca.
SELECT throws_ok(
  $$ INSERT INTO private.conexiones_mcp
       (empresa_id, usuario_id, integracion, nombre, tipo, estado, puede_conectar, client_id)
     SELECT current_setting('test.demo1')::bigint, current_setting('test.admin')::uuid,
            'opencode', 'Revocada sin marca', 'OAUTH', 'REVOCADA', true, 'cliente-rev-x' $$,
  '23514', NULL,
  'TK-85: REVOCADA exige revocado_en'
);

-- 8. Hook, token web / sin conexion: el evento vuelve intacto.
SELECT set_config('test.web', jsonb_build_object(
  'user_id', current_setting('test.admin'),
  'authentication_method', 'password',
  'claims', jsonb_build_object(
    'aud', 'authenticated', 'sub', current_setting('test.admin'),
    'role', 'authenticated', 'session_id', '4b938a09-5372-4177-a314-cfa292099ea2',
    'app_metadata', jsonb_build_object('proveedor', 'email'),
    'amr', jsonb_build_array(jsonb_build_object('method', 'password', 'timestamp', 1))
  )
)::text, true);
SELECT is(
  private.custom_access_token_hook(current_setting('test.web')::jsonb),
  current_setting('test.web')::jsonb,
  'TK-85: sin client_id (web) el hook no cambia nada del JWT'
);
SELECT is(
  private.custom_access_token_hook(jsonb_build_object(
    'user_id', current_setting('test.admin'), 'authentication_method', 'password',
    'claims', jsonb_build_object('aud', 'authenticated', 'sub', current_setting('test.admin'),
                                 'client_id', NULL))),
  jsonb_build_object(
    'user_id', current_setting('test.admin'), 'authentication_method', 'password',
    'claims', jsonb_build_object('aud', 'authenticated', 'sub', current_setting('test.admin'),
                                 'client_id', NULL)),
  'TK-85: client_id nulo sigue siendo web, sin cambios'
);

-- 9. Hook OAuth valido: con evidencia de sesion web vigente cambia SOLO aud
--    por el valor de DB; refresh tambien. Sin evidencia, no hay audiencia.
SELECT set_config('test.mcp', jsonb_build_object(
  'user_id', current_setting('test.admin'),
  'authentication_method', 'oauth',
  'claims', jsonb_build_object(
    'aud', 'authenticated', 'sub', current_setting('test.admin'),
    'role', 'authenticated', 'client_id', 'cliente-mcp-uno',
    'session_id', '4b938a09-5372-4177-a314-cfa292099ea2',
    'app_metadata', jsonb_build_object('proveedor', 'email'),
    'dato', 'no-tocar'
  )
)::text, true);
SELECT is(
  (private.custom_access_token_hook(current_setting('test.mcp')::jsonb)->'claims'->>'aud'),
  'authenticated',
  'TK-85: sin evidencia de sesion web vigente, el par del ADMIN tampoco recibe audiencia'
);
INSERT INTO private.evidencia_sesion_web_mcp
  (conexion_id, empresa_id, usuario_id, sesion_origen_id, tenia_doble_factor)
SELECT id, empresa_id, usuario_id,
       'd2222222-2222-4222-8222-222222222222'::uuid, false
FROM private.conexiones_mcp
WHERE id = current_setting('test.conexion1')::bigint;
SELECT is(
  private.custom_access_token_hook(current_setting('test.mcp')::jsonb),
  jsonb_set(current_setting('test.mcp')::jsonb, '{claims,aud}',
            pg_catalog.to_jsonb(current_setting('test.aud'))),
  'TK-85: par activo recibe la aud canonica de DB y ningun otro claim cambia'
);
SELECT is(
  (private.custom_access_token_hook(jsonb_build_object(
    'user_id', current_setting('test.admin'), 'authentication_method', 'token_refresh',
    'claims', jsonb_build_object('aud', 'authenticated', 'sub', current_setting('test.admin'),
                                 'client_id', 'cliente-mcp-uno')))->'claims'->>'aud'),
  current_setting('test.aud'),
  'TK-85: el refresh del par activo conserva la aud de MCP'
);

-- 10. Concesiones ajenas quedan intactas; eventos mal formados se rechazan.
SELECT is(
  (private.custom_access_token_hook(jsonb_build_object(
    'user_id', current_setting('test.admin'), 'authentication_method', 'oauth',
    'claims', jsonb_build_object('aud', 'authenticated', 'sub', current_setting('test.admin'),
                                 'client_id', 'cliente-desconocido')))->'claims'->>'aud'),
  'authenticated', 'TK-85: otro cliente OAuth conserva su audiencia'
);
SELECT is(
  (private.custom_access_token_hook(jsonb_build_object(
    'user_id', current_setting('test.admin2'), 'authentication_method', 'oauth',
    'claims', jsonb_build_object('aud', 'authenticated', 'sub', current_setting('test.admin2'),
                                 'client_id', 'cliente-mcp-uno')))->'claims'->>'aud'),
  'authenticated', 'TK-85: el client_id de otro usuario no recibe audiencia MCP'
);
SELECT is(
  (private.custom_access_token_hook(jsonb_build_object(
    'user_id', current_setting('test.admin'), 'authentication_method', 'oauth',
    'claims', jsonb_build_object('aud', 'authenticated', 'sub', current_setting('test.empleado'),
                                 'client_id', 'cliente-mcp-uno')))->'error'->>'http_code'),
  '403', 'TK-85: sub distinto del user_id falla cerrado'
);
SELECT is(
  (private.custom_access_token_hook('{}'::jsonb)->'error'->>'http_code'),
  '403', 'TK-85: evento sin claims falla cerrado'
);
SELECT is(
  (private.custom_access_token_hook(NULL)->'error'->>'http_code'),
  '403', 'TK-85: evento nulo falla cerrado'
);
SELECT is(
  (private.custom_access_token_hook(jsonb_build_object(
    'user_id', current_setting('test.admin'), 'authentication_method', 'oauth',
    'claims', jsonb_build_object('aud', 'authenticated', 'sub', current_setting('test.admin'),
                                 'client_id', 123)))->'error'->>'http_code'),
  '403', 'TK-85: client_id no textual falla cerrado'
);
SELECT is(
  (private.custom_access_token_hook(jsonb_build_object(
    'user_id', current_setting('test.admin'), 'authentication_method', 'oauth',
    'claims', jsonb_build_object('aud', 'authenticated', 'sub', current_setting('test.admin'),
                                 'client_id', '  ')))->'error'->>'http_code'),
  '403', 'TK-85: client_id vacio presentado como MCP falla cerrado'
);

-- 11. Sin permiso de conexion explicito no hay aud de MCP: falla cerrado.
INSERT INTO private.conexiones_mcp
  (empresa_id, usuario_id, integracion, nombre, tipo, puede_conectar, client_id)
VALUES
  (current_setting('test.demo1')::bigint, current_setting('test.admin')::uuid,
   'opencode', 'Sin permiso', 'OAUTH', false, 'cliente-sin-permiso');
SELECT is(
  (private.custom_access_token_hook(jsonb_build_object(
    'user_id', current_setting('test.admin'), 'authentication_method', 'oauth',
    'claims', jsonb_build_object('aud', 'authenticated', 'sub', current_setting('test.admin'),
                                 'client_id', 'cliente-sin-permiso')))->'claims'->>'aud'),
  'authenticated', 'TK-85: conexion sin permiso no recibe audiencia MCP'
);

-- 12. Vencida, revocada, empresa suspendida, membresia y usuario inactivos.
UPDATE private.conexiones_mcp
   SET expira_en = statement_timestamp() - interval '1 day'
 WHERE id = current_setting('test.conexion1')::bigint;
SELECT is(
  (private.custom_access_token_hook(current_setting('test.mcp')::jsonb)->'claims'->>'aud'),
  'authenticated', 'TK-85: conexion vencida no recibe aud MCP'
);
UPDATE private.conexiones_mcp SET expira_en = NULL
 WHERE id = current_setting('test.conexion1')::bigint;

UPDATE private.conexiones_mcp
   SET estado = 'REVOCADA', revocado_en = statement_timestamp()
 WHERE id = current_setting('test.conexion1')::bigint;
SELECT is(
  (private.custom_access_token_hook(current_setting('test.mcp')::jsonb)->'claims'->>'aud'),
  'authenticated', 'TK-85: conexion revocada no recibe aud MCP'
);
UPDATE private.conexiones_mcp SET estado = 'ACTIVA', revocado_en = NULL
 WHERE id = current_setting('test.conexion1')::bigint;

UPDATE public.empresas SET activa = false
 WHERE id = current_setting('test.demo1')::bigint;
SELECT is(
  (private.custom_access_token_hook(current_setting('test.mcp')::jsonb)->'claims'->>'aud'),
  'authenticated', 'TK-85: empresa suspendida no recibe aud MCP'
);
UPDATE public.empresas SET activa = true
 WHERE id = current_setting('test.demo1')::bigint;

UPDATE public.empresa_usuarios SET activo = false
 WHERE empresa_id = current_setting('test.demo1')::bigint
   AND usuario_id = current_setting('test.admin')::uuid;
SELECT is(
  (private.custom_access_token_hook(current_setting('test.mcp')::jsonb)->'claims'->>'aud'),
  'authenticated', 'TK-85: membresia inactiva no recibe aud MCP'
);
UPDATE public.empresa_usuarios SET activo = true, estado = 'PENDIENTE'
 WHERE empresa_id = current_setting('test.demo1')::bigint
   AND usuario_id = current_setting('test.admin')::uuid;
SELECT is(
  (private.custom_access_token_hook(current_setting('test.mcp')::jsonb)->'claims'->>'aud'),
  'authenticated', 'TK-85: membresia pendiente no recibe aud MCP'
);
UPDATE public.empresa_usuarios SET estado = 'ACTIVA'
 WHERE empresa_id = current_setting('test.demo1')::bigint
   AND usuario_id = current_setting('test.admin')::uuid;

UPDATE public.usuarios SET activo = false
 WHERE id = current_setting('test.admin')::uuid;
SELECT is(
  (private.custom_access_token_hook(current_setting('test.mcp')::jsonb)->'claims'->>'aud'),
  'authenticated', 'TK-85: usuario inactivo no recibe aud MCP'
);
UPDATE public.usuarios SET activo = true
 WHERE id = current_setting('test.admin')::uuid;

-- 13. La aud sale de DB (un solo valor explicito), no esta fija en el codigo.
UPDATE private.configuracion_mcp
   SET audiencia_mcp = 'https://mcp.rrhh.local/mcp-v2';
SELECT is(
  (private.custom_access_token_hook(current_setting('test.mcp')::jsonb)->'claims'->>'aud'),
  'https://mcp.rrhh.local/mcp-v2',
  'TK-85: la aud canonica es el unico valor configurado en DB'
);
DELETE FROM private.configuracion_mcp;
SELECT is(
  (private.custom_access_token_hook(current_setting('test.mcp')::jsonb)->'claims'->>'aud'),
  'authenticated', 'TK-85: sin configuracion en DB, no hay audiencia MCP'
);
SELECT is(
  private.custom_access_token_hook(current_setting('test.web')::jsonb),
  current_setting('test.web')::jsonb,
  'TK-85: aun sin configuracion, el token web no cambia'
);

SELECT * FROM finish();
ROLLBACK;
