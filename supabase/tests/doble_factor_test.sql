BEGIN;
SELECT plan(38);

-- TK-56 (ADR 0019, RN-AUT-17 a 22, UC-65 a UC-72): doble factor.
SELECT ok(
  has_function_privilege('rrhh_app', 'private.estado_doble_factor(uuid)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.reemplazar_codigos_respaldo(text[])', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.consumir_codigo_respaldo(text, uuid)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.registrar_dispositivo(text, text)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.validar_dispositivo(text)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.listar_dispositivos()', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.revocar_dispositivo(bigint)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.registrar_sesion_verificada(uuid, text)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.revocar_mis_datos_doble_factor()', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.revocar_dispositivos_y_sesiones()', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.puede_restablecer_doble_factor(uuid)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.revocar_datos_doble_factor(uuid, text)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'private.consumir_codigo_respaldo(text, uuid)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'private.validar_dispositivo(text)', 'EXECUTE')
  AND NOT has_table_privilege('rrhh_app', 'private.codigos_respaldo', 'SELECT')
  AND NOT has_table_privilege('rrhh_app', 'private.dispositivos_confiables', 'SELECT')
  AND NOT has_table_privilege('rrhh_app', 'private.sesiones_2fa', 'SELECT'),
  'TK-56: solo rrhh_app ejecuta las funciones de doble factor, sin SELECT directo a las tablas'
);

SELECT set_config('test.demo1',
  (SELECT id::text FROM public.empresas WHERE nombre = 'RRHH Demo S.A.'), true);
SELECT set_config('test.sesion1', '11111111-1111-4111-8111-111111111111', true);
SELECT set_config('test.sesion2', '22222222-2222-4222-8222-222222222222', true);

-- RN-AUT-18: los codigos de respaldo son 10, de un solo uso, solo como hash.
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000105';
SELECT is(
  private.reemplazar_codigos_respaldo(ARRAY['h01','h02','h03','h04','h05','h06','h07','h08','h09','h10']),
  NULL, 'RN-AUT-18: se guardan los 10 hashes de respaldo');
SELECT is(
  (SELECT count(*) FROM private.codigos_respaldo
   WHERE usuario_id = '00000000-0000-4000-8000-000000000105'),
  10::bigint, 'RN-AUT-18: quedaron 10 codigos');
SELECT is(
  private.reemplazar_codigos_respaldo(ARRAY['h01','h02']),
  'DFA-CODIGOS-INVALIDOS', 'RN-AUT-18: una cantidad distinta de 10 se rechaza');
SELECT is(
  private.consumir_codigo_respaldo('hash-inexistente', current_setting('test.sesion1')::uuid),
  false, 'RN-AUT-18: un hash que no existe no verifica');
SELECT is(
  private.consumir_codigo_respaldo('h01', current_setting('test.sesion1')::uuid),
  true, 'UC-67: el codigo correcto verifica la sesion');
SELECT is(
  private.consumir_codigo_respaldo('h01', current_setting('test.sesion1')::uuid),
  false, 'RN-AUT-18: el mismo codigo no sirve dos veces');
SELECT is(
  (SELECT count(*) FROM private.sesiones_2fa
   WHERE usuario_id = '00000000-0000-4000-8000-000000000105'
     AND session_id = current_setting('test.sesion1')::uuid AND motivo = 'respaldo'),
  1::bigint, 'UC-67 · RN-AUT-22: la sesion quedo registrada por respaldo');
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000104';
SELECT is(
  private.consumir_codigo_respaldo('h02', current_setting('test.sesion1')::uuid),
  false, 'RN-AUT-18 · RN-AUT-04: otro usuario no consume el codigo ajeno');

-- RN-AUT-19: el dispositivo recordado vence a los 30 dias y se puede revocar.
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000105';
SELECT is(
  private.registrar_dispositivo('hashdispo1', 'Chrome · Linux'),
  NULL, 'UC-66: el dispositivo queda recordado');
SELECT is(
  private.validar_dispositivo('hashdispo1'),
  true, 'RN-AUT-19: un dispositivo vigente valida');
SELECT is(
  (SELECT count(*) FROM private.listar_dispositivos() WHERE nombre = 'Chrome · Linux'),
  1::bigint, 'UC-69: el dispositivo propio aparece en la lista');
SELECT set_config('test.dispositivo1',
  (SELECT id::text FROM private.dispositivos_confiables WHERE hash_token = 'hashdispo1'), true);
SELECT is(
  private.revocar_dispositivo(current_setting('test.dispositivo1')::bigint),
  NULL, 'UC-69: el dispositivo propio se revoca');
SELECT is(
  private.validar_dispositivo('hashdispo1'),
  false, 'RN-AUT-19: un dispositivo revocado vuelve a pedir el codigo');
SELECT is(
  (SELECT count(*) FROM private.listar_dispositivos()),
  0::bigint, 'UC-69: el dispositivo revocado ya no se ofrece');
INSERT INTO private.dispositivos_confiables (usuario_id, hash_token, nombre, creado_en, expira_en)
VALUES ('00000000-0000-4000-8000-000000000105', 'hashvencido', 'Firefox viejo',
        statement_timestamp() - interval '40 days', statement_timestamp() - interval '10 days');
SELECT is(
  private.validar_dispositivo('hashvencido'),
  false, 'RN-AUT-19: un dispositivo vencido no valida');
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000104';
SELECT is(
  private.revocar_dispositivo(current_setting('test.dispositivo1')::bigint),
  'DFA-DISPOSITIVO-NO-ENCONTRADO', 'UC-69 · RN-AUT-04: no se revoca el dispositivo ajeno');
SELECT is(
  (SELECT count(*) FROM private.listar_dispositivos()),
  0::bigint, 'UC-69 · RN-AUT-04: cada quien lista solo lo suyo');

-- RN-AUT-22: el estado sale del factor verificado en Auth y de la sesion registrada.
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000105';
SELECT is(
  (SELECT tiene_doble_factor FROM private.estado_doble_factor(current_setting('test.sesion1')::uuid)),
  false, 'RN-AUT-17: sin factor verificado en Auth no hay doble factor');
SELECT is(
  (SELECT sesion_registrada FROM private.estado_doble_factor(current_setting('test.sesion1')::uuid)),
  true, 'RN-AUT-22: la sesion registrada por respaldo consta en el estado');
INSERT INTO auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at, secret)
VALUES ('33333333-3333-4333-8333-333333333333', '00000000-0000-4000-8000-000000000105',
        'totp', 'verified', statement_timestamp(), statement_timestamp(), 'secreto');
SELECT is(
  (SELECT tiene_doble_factor FROM private.estado_doble_factor(current_setting('test.sesion1')::uuid)),
  true, 'RN-AUT-22: el factor verificado en Auth activa el doble factor');

-- RN-AUT-21: revocar los datos propios (desactivar o cambio de clave).
SELECT private.revocar_mis_datos_doble_factor();
SELECT is(
  private.consumir_codigo_respaldo('h03', current_setting('test.sesion2')::uuid),
  false, 'RN-AUT-21: tras revocar, los codigos ya no sirven');
SELECT is(
  (SELECT sesion_registrada FROM private.estado_doble_factor(current_setting('test.sesion1')::uuid)),
  false, 'RN-AUT-21: tras revocar, las sesiones verificadas dejan de constar');
SELECT is(
  (SELECT count(*) FROM private.dispositivos_confiables
   WHERE usuario_id = '00000000-0000-4000-8000-000000000105' AND revocado_en IS NULL),
  0::bigint, 'RN-AUT-21: tras revocar, ningun dispositivo queda vigente');

-- RN-AUT-21 (recuperacion): se revocan dispositivos y sesiones, no los codigos.
SELECT private.reemplazar_codigos_respaldo(ARRAY['hr01','hr02','hr03','hr04','hr05','hr06','hr07','hr08','hr09','hr10']);
SELECT private.registrar_dispositivo('hashdisp2', 'Safari · macOS');
SELECT private.registrar_sesion_verificada(current_setting('test.sesion2')::uuid, 'dispositivo');
SELECT private.revocar_dispositivos_y_sesiones();
SELECT is(
  private.validar_dispositivo('hashdisp2'),
  false, 'RN-AUT-21: tras la recuperacion el dispositivo vuelve a pedir el codigo');
SELECT is(
  private.consumir_codigo_respaldo('hr01', current_setting('test.sesion2')::uuid),
  true, 'RN-AUT-21: tras la recuperacion los codigos de respaldo siguen sirviendo');

-- UC-71: el administrador de la empresa restablece (mismo alcance que UC-60).
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000105';
SELECT private.reemplazar_codigos_respaldo(ARRAY['hx01','hx02','hx03','hx04','hx05','hx06','hx07','hx08','hx09','hx10']);
SELECT private.consumir_codigo_respaldo('hx01', current_setting('test.sesion2')::uuid);
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000102';
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);
SELECT is(
  private.puede_restablecer_doble_factor('00000000-0000-4000-8000-000000000105'::uuid),
  true, 'UC-71: RRHH puede restablecer el doble factor de un miembro');
SELECT is(
  private.revocar_datos_doble_factor('00000000-0000-4000-8000-000000000105'::uuid, 'empresa'),
  NULL, 'UC-71: la base revoca los datos del objetivo');
SELECT is(
  (SELECT count(*) FROM public.auditoria_eventos
   WHERE accion = 'DOBLE_FACTOR_RESTABLECIDO'
     AND datos_nuevos ->> 'usuario_id' = '00000000-0000-4000-8000-000000000105'),
  1::bigint, 'UC-71 · RN-AUT-21: el restablecimiento quedo auditado');
SELECT is(
  (SELECT count(*) FROM private.codigos_respaldo
   WHERE usuario_id = '00000000-0000-4000-8000-000000000105'),
  0::bigint, 'UC-71 · RN-AUT-21: los codigos del objetivo se descartaron');
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000105';
SELECT is(
  private.puede_restablecer_doble_factor('00000000-0000-4000-8000-000000000104'::uuid),
  false, 'UC-71 · RN-AUT-03: sin usuarios:administrar no restablece');
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000102';
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);
SELECT is(
  private.puede_restablecer_doble_factor('00000000-0000-4000-8000-000000000106'::uuid),
  false, 'UC-71 · RN-AUT-04: quien no es miembro de la empresa activa queda fuera');

-- UC-72: el super admin restablece (mismo alcance que UC-64).
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000100';
SELECT is(
  private.puede_restablecer_doble_factor_plataforma('00000000-0000-4000-8000-000000000105'::uuid),
  true, 'UC-72: el super admin puede restablecer a un usuario con membresia');
SELECT is(
  private.puede_restablecer_doble_factor_plataforma('00000000-0000-4000-8000-000000000100'::uuid),
  false, 'UC-72 · RN-AUT-11: nunca sobre otra cuenta de super admin');
SELECT is(
  private.revocar_datos_doble_factor('00000000-0000-4000-8000-000000000100'::uuid, 'plataforma'),
  'AUT-SIN-PERMISO', 'UC-72 · RN-AUT-11: el super admin tampoco revoca al super admin');
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000101';
SELECT is(
  private.puede_restablecer_doble_factor_plataforma('00000000-0000-4000-8000-000000000105'::uuid),
  false, 'UC-72: un ADMIN de empresa no usa la via de plataforma');

-- Indicador en los listados de usuarios.
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000102';
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);
SELECT is(
  (SELECT count(*) FROM private.listar_usuarios()
   WHERE id = '00000000-0000-4000-8000-000000000105' AND doble_factor_activo),
  1::bigint, 'UC-71: el listado de la empresa marca el doble factor activo');
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000100';
SELECT is(
  (SELECT count(*) FROM private.listar_usuarios_plataforma(current_setting('test.demo1')::bigint)
   WHERE id = '00000000-0000-4000-8000-000000000105' AND doble_factor_activo),
  1::bigint, 'UC-72: el listado de plataforma marca el doble factor activo');

SELECT * FROM finish();
ROLLBACK;
