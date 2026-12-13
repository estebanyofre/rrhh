BEGIN;
SELECT plan(47);

-- TK-85: evidencia de origen en sesion web por conexion MCP.
-- El token OAuth propio (AAL1, sesion distinta) nunca prueba RN-AUT-22:
-- la prueba es la evidencia emitida desde la sesion web verificada del
-- titular. Cerrar la sesion web (logout) NO revoca la conexion: la
-- resolucion no depende de que auth.sessions siga existiendo ni de su
-- refresh. Si RN-AUT-22 deja de ser valida (nueva activacion del factor,
-- reset/inhabilitacion que limpia private.sesiones_2fa y el factor,
-- cuenta/perfil/membresia inactivos), la evidencia deja de estar vigente
-- y hay que autorizar de nuevo.

SELECT set_config('test.demo1',
  (SELECT id::text FROM public.empresas WHERE nombre = 'RRHH Demo S.A.'), true);
SELECT set_config('test.demo2',
  (SELECT id::text FROM public.empresas WHERE nombre = 'Segunda Demo S.A.'), true);
SELECT set_config('test.admin', '00000000-0000-4000-8000-000000000101', true);
SELECT set_config('test.empleado', '00000000-0000-4000-8000-000000000105', true);
SELECT set_config('test.aud', 'https://mcp.rrhh.local/mcp', true);
SELECT set_config('test.s_sin', 'a1111111-1111-4111-8111-111111111111', true);
SELECT set_config('test.s_pend', 'a2222222-2222-4222-8222-222222222222', true);
SELECT set_config('test.s_oauth', 'a3333333-3333-4333-8333-333333333333', true);
SELECT set_config('test.s_nueva', 'a4444444-4444-4444-8444-444444444444', true);
SELECT set_config('test.s_emp', 'b1111111-1111-4111-8111-111111111111', true);
SELECT set_config('test.s_emp2', 'b2222222-2222-4222-8222-222222222222', true);
SELECT set_config('test.f_admin1', 'c1111111-1111-4111-8111-111111111111', true);
SELECT set_config('test.f_admin2', 'c2222222-2222-4222-8222-222222222222', true);
SELECT set_config('test.f_emp1', 'c3333333-3333-4333-8333-333333333333', true);
SELECT set_config('test.f_emp2', 'c4444444-4444-4444-8444-444444444444', true);

INSERT INTO private.configuracion_mcp (id, audiencia_mcp)
VALUES (1, current_setting('test.aud'));

INSERT INTO private.conexiones_mcp
  (empresa_id, usuario_id, integracion, nombre, tipo, puede_conectar, client_id)
VALUES
  (current_setting('test.demo1')::bigint, current_setting('test.admin')::uuid,
   'opencode', 'Evidencia del ADMIN', 'OAUTH', true, 'cliente-evidencia-uno'),
  (current_setting('test.demo1')::bigint, current_setting('test.empleado')::uuid,
   'opencode', 'Evidencia del empleado', 'OAUTH', true, 'cliente-evidencia-empleado'),
  (current_setting('test.demo1')::bigint, current_setting('test.admin')::uuid,
   'opencode', 'Sin permiso de conexion', 'OAUTH', false, 'cliente-evidencia-sinpermiso');
INSERT INTO private.conexiones_mcp
  (empresa_id, usuario_id, integracion, nombre, tipo, estado, puede_conectar, client_id, revocado_en)
VALUES
  (current_setting('test.demo1')::bigint, current_setting('test.admin')::uuid,
   'opencode', 'Revocada', 'OAUTH', 'REVOCADA', true, 'cliente-evidencia-revocada',
   statement_timestamp());
SELECT set_config('test.c1',
  (SELECT id::text FROM private.conexiones_mcp WHERE client_id = 'cliente-evidencia-uno'), true);
SELECT set_config('test.c2',
  (SELECT id::text FROM private.conexiones_mcp WHERE client_id = 'cliente-evidencia-empleado'), true);
SELECT set_config('test.c3',
  (SELECT id::text FROM private.conexiones_mcp WHERE client_id = 'cliente-evidencia-sinpermiso'), true);
SELECT set_config('test.c4',
  (SELECT id::text FROM private.conexiones_mcp WHERE client_id = 'cliente-evidencia-revocada'), true);

-- 1. Minima autoridad: la evidencia es privada; rrhh_app no lee las tablas
--    ni auth.sessions, solo ejecuta emision y verificacion; el hook sigue
--    siendo exclusivo de supabase_auth_admin.
SELECT ok(
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'private.evidencia_sesion_web_mcp'::regclass)
  AND NOT has_table_privilege('rrhh_app', 'private.evidencia_sesion_web_mcp', 'SELECT')
  AND NOT has_table_privilege('rrhh_app', 'private.evidencia_sesion_web_mcp', 'INSERT')
  AND NOT has_table_privilege('rrhh_app', 'private.evidencia_sesion_web_mcp', 'UPDATE')
  AND NOT has_table_privilege('rrhh_app', 'private.evidencia_sesion_web_mcp', 'DELETE')
  AND NOT has_table_privilege('anon', 'private.evidencia_sesion_web_mcp', 'SELECT')
  AND NOT has_table_privilege('authenticated', 'private.evidencia_sesion_web_mcp', 'SELECT')
  AND NOT has_table_privilege('rrhh_app', 'auth.sessions', 'SELECT')
  AND has_function_privilege('rrhh_app', 'private.registrar_evidencia_sesion_web_mcp(bigint, uuid)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'private.registrar_evidencia_sesion_web_mcp(bigint, uuid)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'private.registrar_evidencia_sesion_web_mcp(bigint, uuid)', 'EXECUTE')
  AND NOT has_function_privilege('service_role', 'private.registrar_evidencia_sesion_web_mcp(bigint, uuid)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.evidencia_sesion_web_mcp_vigente(bigint)', 'EXECUTE')
  AND has_function_privilege('supabase_auth_admin', 'private.evidencia_sesion_web_mcp_vigente(bigint)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'private.evidencia_sesion_web_mcp_vigente(bigint)', 'EXECUTE')
  AND NOT has_function_privilege('rrhh_app', 'private.custom_access_token_hook(jsonb)', 'EXECUTE'),
  'TK-85: evidencia privada sin CRUD para la app ni acceso a auth.sessions; emision/verificacion acotadas'
);

-- 2-4. La foto al emitir es coherente: sin factor no hay ancla; con factor
--      hay factor identificado y alguna via verificada (aal2 o registro).
SELECT throws_ok(
  $$ INSERT INTO private.evidencia_sesion_web_mcp
       (conexion_id, empresa_id, usuario_id, sesion_origen_id, tenia_doble_factor, factor_id)
     SELECT current_setting('test.c1')::bigint, current_setting('test.demo1')::bigint,
            current_setting('test.admin')::uuid, current_setting('test.s_sin')::uuid,
            false, current_setting('test.f_admin1')::uuid $$,
  '23514', NULL,
  'TK-85: sin doble factor al emitir no queda factor fotografiado'
);
SELECT throws_ok(
  $$ INSERT INTO private.evidencia_sesion_web_mcp
       (conexion_id, empresa_id, usuario_id, sesion_origen_id, tenia_doble_factor, factor_id, sesion_origen_aal2)
     SELECT current_setting('test.c1')::bigint, current_setting('test.demo1')::bigint,
            current_setting('test.admin')::uuid, current_setting('test.s_sin')::uuid,
            true, NULL, true $$,
  '23514', NULL,
  'TK-85: con doble factor al emitir el factor fotografiado es obligatorio'
);
SELECT throws_ok(
  $$ INSERT INTO private.evidencia_sesion_web_mcp
       (conexion_id, empresa_id, usuario_id, sesion_origen_id, tenia_doble_factor, factor_id)
     SELECT current_setting('test.c1')::bigint, current_setting('test.demo1')::bigint,
            current_setting('test.admin')::uuid, current_setting('test.s_sin')::uuid,
            true, current_setting('test.f_admin1')::uuid $$,
  '23514', NULL,
  'TK-85: con doble factor se exige via verificada al emitir (aal2 o sesion registrada)'
);

-- 5-15. Sin factor al emitir: la sesion web viva del titular emite; el
--       logout no revoca; enrolar despues invalida incluso si esa misma
--       sesion luego se verifica; re-autorizar con la sesion ya en aal2
--       (o registrada) emite una evidencia nueva y vigente tras el logout.
INSERT INTO auth.sessions (id, user_id, aal)
VALUES (current_setting('test.s_sin')::uuid, current_setting('test.admin')::uuid, 'aal1');
SELECT set_config('test.token_admin', jsonb_build_object(
  'user_id', current_setting('test.admin'),
  'authentication_method', 'oauth',
  'claims', jsonb_build_object(
    'aud', 'authenticated', 'sub', current_setting('test.admin'),
    'role', 'authenticated', 'client_id', 'cliente-evidencia-uno'))::text, true);
SELECT set_config('app.usuario_id', current_setting('test.admin'), true);
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);
INSERT INTO auth.oauth_clients (id, registration_type, redirect_uris, grant_types, token_endpoint_auth_method)
VALUES ('a4444444-4444-4444-8444-444444444444', 'manual', 'http://127.0.0.1/callback', 'authorization_code', 'none');
UPDATE auth.sessions SET oauth_client_id = 'a4444444-4444-4444-8444-444444444444'
WHERE id = current_setting('test.s_sin')::uuid;
SELECT is(
  private.registrar_evidencia_sesion_web_mcp(current_setting('test.c1')::bigint, current_setting('test.s_sin')::uuid),
  'MCP-SESION-NO-VERIFICADA', 'RN-MCP-01: una sesion OAuth no es origen web aun sin factor'
);
UPDATE auth.sessions SET oauth_client_id = NULL, not_after = statement_timestamp() - interval '1 second'
WHERE id = current_setting('test.s_sin')::uuid;
SELECT is(
  private.registrar_evidencia_sesion_web_mcp(current_setting('test.c1')::bigint, current_setting('test.s_sin')::uuid),
  'MCP-SESION-NO-VERIFICADA', 'RN-MCP-01: una sesion web vencida no emite evidencia'
);
UPDATE auth.sessions SET not_after = NULL WHERE id = current_setting('test.s_sin')::uuid;
SELECT is(
  private.registrar_evidencia_sesion_web_mcp(
    current_setting('test.c1')::bigint, current_setting('test.s_sin')::uuid),
  NULL, 'TK-85: sin factor, la sesion web viva y verificada del titular emite la evidencia'
);
SELECT is(
  (SELECT tenia_doble_factor::text || '/' || sesion_origen_aal2::text || '/' ||
          sesion_origen_registrada::text || '/' ||
          (sesion_origen_id = current_setting('test.s_sin')::uuid)::text || '/' ||
          coalesce((factor_id = current_setting('test.f_admin1')::uuid)::text,
                   (factor_id IS NULL)::text)
   FROM private.evidencia_sesion_web_mcp
   WHERE conexion_id = current_setting('test.c1')::bigint),
  'false/false/false/true/true',
  'TK-85: la evidencia sin factor fotografia sesion de origen y ninguna ancla de factor'
);
SELECT ok(
  private.evidencia_sesion_web_mcp_vigente(current_setting('test.c1')::bigint),
  'TK-85: la evidencia recien emitida esta vigente'
);
SELECT is(
  (private.custom_access_token_hook(current_setting('test.token_admin')::jsonb)->'claims'->>'aud'),
  current_setting('test.aud'),
  'TK-85: con prueba vigente el hook da la audiencia canonica'
);
DELETE FROM auth.sessions WHERE id = current_setting('test.s_sin')::uuid;
SELECT is(
  (private.custom_access_token_hook(jsonb_build_object(
    'user_id', current_setting('test.admin'), 'authentication_method', 'token_refresh',
    'claims', jsonb_build_object('aud', 'authenticated', 'sub', current_setting('test.admin'),
                                 'client_id', 'cliente-evidencia-uno')))->'claims'->>'aud'),
  current_setting('test.aud'),
  'TK-85: el logout web no revoca MCP ni el refresh depende de auth.sessions'
);
INSERT INTO auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at, secret)
VALUES (current_setting('test.f_admin1')::uuid, current_setting('test.admin')::uuid,
        'totp', 'verified', statement_timestamp(), statement_timestamp(), 'secreto');
INSERT INTO private.sesiones_2fa (session_id, usuario_id, motivo)
VALUES (current_setting('test.s_sin')::uuid, current_setting('test.admin')::uuid, 'respaldo');
SELECT ok(
  NOT private.evidencia_sesion_web_mcp_vigente(current_setting('test.c1')::bigint),
  'TK-85: enrolar el factor despues de emitir invalida la evidencia aunque la misma sesion se verifique'
);
SELECT is(
  (private.custom_access_token_hook(current_setting('test.token_admin')::jsonb)->'claims'->>'aud'),
  'authenticated', 'TK-85: sin prueba vigente el hook ya no da audiencia MCP'
);
INSERT INTO auth.sessions (id, user_id, aal)
VALUES (current_setting('test.s_sin')::uuid, current_setting('test.admin')::uuid, 'aal2');
SELECT is(
  private.registrar_evidencia_sesion_web_mcp(
    current_setting('test.c1')::bigint, current_setting('test.s_sin')::uuid),
  NULL, 'TK-85: re-autorizar con la sesion ya verificada emite evidencia nueva'
);
SELECT is(
  (SELECT tenia_doble_factor::text || '/' || sesion_origen_aal2::text || '/' ||
          sesion_origen_registrada::text || '/' ||
          (sesion_origen_id = current_setting('test.s_sin')::uuid)::text || '/' ||
          coalesce((factor_id = current_setting('test.f_admin1')::uuid)::text,
                   (factor_id IS NULL)::text)
   FROM private.evidencia_sesion_web_mcp
   WHERE conexion_id = current_setting('test.c1')::bigint),
  'true/true/true/true/true',
  'TK-85: la evidencia reemitida fotografia factor, sesion aal2 y sesion registrada'
);
DELETE FROM auth.sessions WHERE id = current_setting('test.s_sin')::uuid;
SELECT ok(
  private.evidencia_sesion_web_mcp_vigente(current_setting('test.c1')::bigint),
  'TK-85: la evidencia aal2 sigue vigente tras el logout (sin auth.sessions)'
);

-- 16-22. Con factor, la via registrada en private.sesiones_2fa (que
--        sobrevive al logout) sostiene la prueba; el reset que la limpia
--        la invalida.
INSERT INTO auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at, secret)
VALUES (current_setting('test.f_emp1')::uuid, current_setting('test.empleado')::uuid,
        'totp', 'verified', statement_timestamp(), statement_timestamp(), 'secreto');
INSERT INTO auth.sessions (id, user_id, aal)
VALUES (current_setting('test.s_emp')::uuid, current_setting('test.empleado')::uuid, 'aal1');
INSERT INTO private.sesiones_2fa (session_id, usuario_id, motivo)
VALUES (current_setting('test.s_emp')::uuid, current_setting('test.empleado')::uuid, 'dispositivo');
SELECT set_config('app.usuario_id', current_setting('test.empleado'), true);
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);
SELECT is(
  private.registrar_evidencia_sesion_web_mcp(
    current_setting('test.c2')::bigint, current_setting('test.s_emp')::uuid),
  NULL, 'TK-85: con factor, la sesion registrada por dispositivo emite la evidencia'
);
SELECT is(
  (SELECT tenia_doble_factor::text || '/' || sesion_origen_aal2::text || '/' ||
          sesion_origen_registrada::text || '/' ||
          (sesion_origen_id = current_setting('test.s_emp')::uuid)::text || '/' ||
          coalesce((factor_id = current_setting('test.f_emp1')::uuid)::text,
                   (factor_id IS NULL)::text)
   FROM private.evidencia_sesion_web_mcp
   WHERE conexion_id = current_setting('test.c2')::bigint),
  'true/false/true/true/true',
  'TK-85: la evidencia por dispositivo fotografia factor y sesion registrada, sin aal2'
);
SELECT set_config('test.token_emp', jsonb_build_object(
  'user_id', current_setting('test.empleado'),
  'authentication_method', 'oauth',
  'claims', jsonb_build_object(
    'aud', 'authenticated', 'sub', current_setting('test.empleado'),
    'role', 'authenticated', 'client_id', 'cliente-evidencia-empleado'))::text, true);
SELECT ok(
  private.evidencia_sesion_web_mcp_vigente(current_setting('test.c2')::bigint),
  'TK-85: la evidencia por dispositivo esta vigente'
);
SELECT is(
  (private.custom_access_token_hook(current_setting('test.token_emp')::jsonb)->'claims'->>'aud'),
  current_setting('test.aud'),
  'TK-85: el hook da la audiencia canonica con la prueba por dispositivo'
);
DELETE FROM auth.sessions WHERE id = current_setting('test.s_emp')::uuid;
SELECT ok(
  private.evidencia_sesion_web_mcp_vigente(current_setting('test.c2')::bigint),
  'TK-85: la prueba por dispositivo sobrevive al logout (sesiones_2fa permanece)'
);
SELECT private.revocar_mis_datos_doble_factor();
SELECT ok(
  NOT private.evidencia_sesion_web_mcp_vigente(current_setting('test.c2')::bigint),
  'TK-85: el reset que limpia sesiones_2fa invalida la evidencia'
);
SELECT is(
  (private.custom_access_token_hook(current_setting('test.token_emp')::jsonb)->'claims'->>'aud'),
  'authenticated', 'TK-85: tras el reset el hook ya no da audiencia MCP'
);

-- 23-25. Sin bypass: una sesion pendiente del titular y la sesion propia
--        del token OAuth (aal1, distinta) no emiten evidencia nueva, y un
--        intento fallido no pisa la evidencia vigente.
SELECT set_config('app.usuario_id', current_setting('test.admin'), true);
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);
INSERT INTO auth.sessions (id, user_id, aal)
VALUES (current_setting('test.s_pend')::uuid, current_setting('test.admin')::uuid, 'aal1');
SELECT is(
  private.registrar_evidencia_sesion_web_mcp(
    current_setting('test.c1')::bigint, current_setting('test.s_pend')::uuid),
  'MCP-SESION-NO-VERIFICADA',
  'TK-85: con factor, la sesion pendiente no emite evidencia'
);
SELECT is(
  (SELECT sesion_origen_id::text FROM private.evidencia_sesion_web_mcp
   WHERE conexion_id = current_setting('test.c1')::bigint),
  current_setting('test.s_sin'),
  'TK-85: la emision rechazada no reemplaza la evidencia vigente'
);
INSERT INTO auth.sessions (id, user_id, aal)
VALUES (current_setting('test.s_oauth')::uuid, current_setting('test.admin')::uuid, 'aal1');
SELECT is(
  private.registrar_evidencia_sesion_web_mcp(
    current_setting('test.c1')::bigint, current_setting('test.s_oauth')::uuid),
  'MCP-SESION-NO-VERIFICADA',
  'TK-85: la sesion propia del token OAuth (aal1) no verifica RN-AUT-22 ni emite'
);

-- 26-31. Emision estricta: sesion viva, del titular y de la empresa exacta.
INSERT INTO auth.sessions (id, user_id, aal)
VALUES (current_setting('test.s_emp2')::uuid, current_setting('test.empleado')::uuid, 'aal2');
SELECT is(
  private.registrar_evidencia_sesion_web_mcp(
    current_setting('test.c1')::bigint, current_setting('test.s_emp2')::uuid),
  'MCP-SESION-NO-VERIFICADA',
  'TK-85: la sesion viva de otra persona no emite para esta conexion'
);
SELECT is(
  private.registrar_evidencia_sesion_web_mcp(
    current_setting('test.c1')::bigint, 'a9999999-9999-4999-8999-999999999999'::uuid),
  'MCP-SESION-NO-VERIFICADA',
  'TK-85: una sesion web inexistente no emite evidencia'
);
SELECT set_config('app.empresa_id', current_setting('test.demo2'), true);
SELECT is(
  private.registrar_evidencia_sesion_web_mcp(
    current_setting('test.c1')::bigint, current_setting('test.s_pend')::uuid),
  'AUT-FUERA-DE-ALCANCE',
  'TK-85: la empresa pedida no es la empresa exacta de la conexion'
);
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);
SELECT set_config('app.usuario_id', current_setting('test.empleado'), true);
SELECT is(
  private.registrar_evidencia_sesion_web_mcp(
    current_setting('test.c1')::bigint, current_setting('test.s_emp2')::uuid),
  'MCP-CONEXION-NO-AUTORIZADA',
  'TK-85: solo la sesion web del titular emite la evidencia de su conexion'
);
SELECT set_config('app.usuario_id', current_setting('test.admin'), true);
SELECT is(
  private.registrar_evidencia_sesion_web_mcp(
    current_setting('test.c3')::bigint, current_setting('test.s_pend')::uuid),
  'MCP-CONEXION-NO-AUTORIZADA',
  'TK-85: una conexion sin permiso no recibe evidencia'
);
INSERT INTO auth.sessions (id, user_id, aal)
VALUES (current_setting('test.s_nueva')::uuid, current_setting('test.admin')::uuid, 'aal2');
SELECT is(
  private.registrar_evidencia_sesion_web_mcp(
    current_setting('test.c4')::bigint, current_setting('test.s_nueva')::uuid),
  'MCP-CONEXION-NO-AUTORIZADA',
  'TK-85: una conexion revocada no recibe evidencia'
);

-- 32-34. Reset del factor (factor nuevo): la foto del factor anterior ya
--        no prueba nada; re-autorizar con el factor nuevo vuelve a emitir.
DELETE FROM auth.mfa_factors WHERE id = current_setting('test.f_admin1')::uuid;
INSERT INTO auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at, secret)
VALUES (current_setting('test.f_admin2')::uuid, current_setting('test.admin')::uuid,
        'totp', 'verified', statement_timestamp(), statement_timestamp(), 'secreto');
SELECT ok(
  NOT private.evidencia_sesion_web_mcp_vigente(current_setting('test.c1')::bigint),
  'TK-85: resetear el factor invalida la evidencia fotografiada con el factor anterior'
);
SELECT is(
  (private.custom_access_token_hook(current_setting('test.token_admin')::jsonb)->'claims'->>'aud'),
  'authenticated', 'TK-85: tras el reset del factor el hook no da audiencia MCP'
);
SELECT is(
  private.registrar_evidencia_sesion_web_mcp(
    current_setting('test.c1')::bigint, current_setting('test.s_nueva')::uuid),
  NULL, 'TK-85: con el factor nuevo y una sesion aal2 viva se re-autoriza'
);
SELECT ok(
  private.evidencia_sesion_web_mcp_vigente(current_setting('test.c1')::bigint),
  'TK-85: la evidencia reemitida con el factor nuevo esta vigente'
);

-- 35-40. Cuenta, membresia y perfil: si dejan de estar vigentes, la
--        evidencia deja de probar (y no se puede emitir estando inactivos).
UPDATE public.usuarios SET activo = false WHERE id = current_setting('test.admin')::uuid;
SELECT ok(
  NOT private.evidencia_sesion_web_mcp_vigente(current_setting('test.c1')::bigint),
  'TK-85: con la cuenta inactiva la evidencia no esta vigente'
);
SELECT is(
  (private.custom_access_token_hook(current_setting('test.token_admin')::jsonb)->'claims'->>'aud'),
  'authenticated', 'TK-85: con la cuenta inactiva el hook no da audiencia MCP'
);
UPDATE public.usuarios SET activo = true WHERE id = current_setting('test.admin')::uuid;
UPDATE public.empresa_usuarios SET activo = false
 WHERE empresa_id = current_setting('test.demo1')::bigint
   AND usuario_id = current_setting('test.admin')::uuid;
SELECT ok(
  NOT private.evidencia_sesion_web_mcp_vigente(current_setting('test.c1')::bigint),
  'TK-85: con la membresia inactiva la evidencia no esta vigente'
);
SELECT is(
  private.registrar_evidencia_sesion_web_mcp(
    current_setting('test.c1')::bigint, current_setting('test.s_nueva')::uuid),
  'AUT-FUERA-DE-ALCANCE',
  'TK-85: con la membresia inactiva tampoco se emite evidencia nueva'
);
UPDATE public.empresa_usuarios SET activo = true
 WHERE empresa_id = current_setting('test.demo1')::bigint
   AND usuario_id = current_setting('test.admin')::uuid;
UPDATE public.perfiles SET activo = false WHERE codigo = 'ADMIN';
SELECT ok(
  NOT private.evidencia_sesion_web_mcp_vigente(current_setting('test.c1')::bigint),
  'TK-85: con el perfil inactivo la evidencia no esta vigente'
);
UPDATE public.perfiles SET activo = true WHERE codigo = 'ADMIN';
SELECT ok(
  private.evidencia_sesion_web_mcp_vigente(current_setting('test.c1')::bigint),
  'TK-85: restaurados cuenta, membresia y perfil, la evidencia vuelve a estar vigente'
);

-- 41-42. Los tokens que no son MCP quedan intactos.
SELECT is(
  private.custom_access_token_hook(jsonb_build_object(
    'user_id', current_setting('test.admin'), 'authentication_method', 'password',
    'claims', jsonb_build_object('aud', 'authenticated', 'sub', current_setting('test.admin'),
                                 'role', 'authenticated'))),
  jsonb_build_object(
    'user_id', current_setting('test.admin'), 'authentication_method', 'password',
    'claims', jsonb_build_object('aud', 'authenticated', 'sub', current_setting('test.admin'),
                                 'role', 'authenticated')),
  'TK-85: el token web sigue intacto con evidencias MCP presentes'
);
SELECT is(
  (private.custom_access_token_hook(jsonb_build_object(
    'user_id', current_setting('test.admin'), 'authentication_method', 'oauth',
    'claims', jsonb_build_object('aud', 'authenticated', 'sub', current_setting('test.admin'),
                                 'client_id', 'cliente-desconocido')))->'claims'->>'aud'),
  'authenticated', 'TK-85: otro cliente OAuth conserva su audiencia'
);

-- 43-45. Re-autorizacion del empleado tras su reset: factor nuevo y sesion
--        registrada nueva reemplazan la evidencia y el hook vuelve a dar
--        la audiencia canonica.
DELETE FROM auth.mfa_factors WHERE id = current_setting('test.f_emp1')::uuid;
INSERT INTO auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at, secret)
VALUES (current_setting('test.f_emp2')::uuid, current_setting('test.empleado')::uuid,
        'totp', 'verified', statement_timestamp(), statement_timestamp(), 'secreto');
INSERT INTO private.sesiones_2fa (session_id, usuario_id, motivo)
VALUES (current_setting('test.s_emp2')::uuid, current_setting('test.empleado')::uuid, 'respaldo');
SELECT set_config('app.usuario_id', current_setting('test.empleado'), true);
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);
SELECT is(
  private.registrar_evidencia_sesion_web_mcp(
    current_setting('test.c2')::bigint, current_setting('test.s_emp2')::uuid),
  NULL, 'TK-85: tras el reset, el empleado re-autoriza con factor y sesion nuevos'
);
SELECT is(
  (SELECT tenia_doble_factor::text || '/' || sesion_origen_aal2::text || '/' ||
          sesion_origen_registrada::text || '/' ||
          (sesion_origen_id = current_setting('test.s_emp2')::uuid)::text || '/' ||
          coalesce((factor_id = current_setting('test.f_emp2')::uuid)::text,
                   (factor_id IS NULL)::text)
   FROM private.evidencia_sesion_web_mcp
   WHERE conexion_id = current_setting('test.c2')::bigint),
  'true/true/true/true/true',
  'TK-85: la evidencia reemitida fotografia el factor y la sesion nuevos'
);
SELECT is(
  (private.custom_access_token_hook(current_setting('test.token_emp')::jsonb)->'claims'->>'aud'),
  current_setting('test.aud'),
  'TK-85: con la prueba reemitida el hook vuelve a dar la audiencia canonica'
);

SELECT * FROM finish();
ROLLBACK;
