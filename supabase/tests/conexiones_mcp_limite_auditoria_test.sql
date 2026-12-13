BEGIN;
SELECT plan(45);

-- TK-85: limite fijo de 60s por conexion y auditoria privada por
-- operacion MCP. La admision exige conexion y evidencia vigente con
-- IDs exactos (conexion, usuario, empresa) y un limite tecnico
-- valido pasado por el backend (1..10000); solo cuando admite
-- consume cuota y fija ultimo_uso_en. Hay una sola fila de estado
-- por conexion (nunca una por ventana): al vencer la ventana se
-- reinicia esa misma fila. La auditoria va a auditoria_eventos
-- (sin FK: revocar o borrar la conexion no borra el rastro), solo
-- por private.auditar_operacion_mcp con nombres/codigos simples y
-- acotados, jamas texto libre ni datos sensibles. Tras revocar
-- concurrentemente una operacion ya autorizada, la evidencia
-- exacta todavia se puede auditar; los IDs cruzados, no.

SELECT set_config('test.demo1',
  (SELECT id::text FROM public.empresas WHERE nombre = 'RRHH Demo S.A.'), true);
SELECT set_config('test.demo2',
  (SELECT id::text FROM public.empresas WHERE nombre = 'Segunda Demo S.A.'), true);
SELECT set_config('test.admin', '00000000-0000-4000-8000-000000000101', true);
SELECT set_config('test.empleado', '00000000-0000-4000-8000-000000000105', true);
SELECT set_config('test.ultimo', '2026-01-02 03:04:05+00', true);
SELECT set_config('test.corr1', 'd1111111-1111-4111-8111-111111111111', true);
SELECT set_config('test.corr2', 'd2222222-2222-4222-8222-222222222222', true);
SELECT set_config('test.corr3', 'd3333333-3333-4333-8333-333333333333', true);
SELECT set_config('test.factor_emp', 'c1111111-1111-4111-8111-111111111111', true);
SELECT set_config('test.s_web_emp', 'a1111111-1111-4111-8111-111111111111', true);
SELECT set_config('test.s_web_admin', 'a2222222-2222-4222-8222-222222222222', true);

INSERT INTO auth.mfa_factors (id, user_id, factor_type, status, created_at, updated_at, secret)
VALUES (current_setting('test.factor_emp')::uuid, current_setting('test.empleado')::uuid,
        'totp', 'verified', statement_timestamp(), statement_timestamp(), 'secreto');

INSERT INTO private.conexiones_mcp
  (empresa_id, usuario_id, integracion, nombre, tipo, puede_conectar, permite_escritura, huella_clave, ultimo_uso_en)
VALUES
  (current_setting('test.demo1')::bigint, current_setting('test.admin')::uuid,
   'script', 'Clave limite ADMIN', 'CLAVE', true, false, repeat('a', 64),
   current_setting('test.ultimo')::timestamptz),
  (current_setting('test.demo1')::bigint, current_setting('test.empleado')::uuid,
   'script', 'Clave limite empleado', 'CLAVE', true, false, repeat('b', 64), NULL),
  (current_setting('test.demo1')::bigint, current_setting('test.empleado')::uuid,
   'script', 'Clave sin evidencia', 'CLAVE', true, false, repeat('d', 64), NULL);
SELECT set_config('test.c1',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('a', 64)), true);
SELECT set_config('test.c2',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('b', 64)), true);
SELECT set_config('test.c_sin_ev',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('d', 64)), true);

INSERT INTO private.evidencia_sesion_web_mcp
  (conexion_id, empresa_id, usuario_id, sesion_origen_id, tenia_doble_factor, factor_id, sesion_origen_aal2)
VALUES
  (current_setting('test.c1')::bigint, current_setting('test.demo1')::bigint,
   current_setting('test.admin')::uuid, current_setting('test.s_web_admin')::uuid, false, NULL, false),
  (current_setting('test.c2')::bigint, current_setting('test.demo1')::bigint,
   current_setting('test.empleado')::uuid, current_setting('test.s_web_emp')::uuid, true,
   current_setting('test.factor_emp')::uuid, true);

-- 1. Minima autoridad: solo EXECUTE para rrhh_app en ambas funciones;
--    sin acceso directo a la tabla de estado ni a auditoria_eventos.
SELECT ok(
  has_function_privilege('rrhh_app', 'private.admitir_peticion_mcp(bigint, uuid, bigint, integer)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.auditar_operacion_mcp(bigint, uuid, bigint, text, text, uuid, text)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'private.admitir_peticion_mcp(bigint, uuid, bigint, integer)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'private.admitir_peticion_mcp(bigint, uuid, bigint, integer)', 'EXECUTE')
  AND NOT has_function_privilege('service_role', 'private.admitir_peticion_mcp(bigint, uuid, bigint, integer)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'private.auditar_operacion_mcp(bigint, uuid, bigint, text, text, uuid, text)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'private.auditar_operacion_mcp(bigint, uuid, bigint, text, text, uuid, text)', 'EXECUTE')
  AND NOT has_function_privilege('service_role', 'private.auditar_operacion_mcp(bigint, uuid, bigint, text, text, uuid, text)', 'EXECUTE')
  AND (SELECT relrowsecurity FROM pg_class WHERE oid = 'private.conexion_mcp_limite'::regclass)
  AND NOT has_table_privilege('rrhh_app', 'private.conexion_mcp_limite', 'SELECT')
  AND NOT has_table_privilege('rrhh_app', 'private.conexion_mcp_limite', 'INSERT')
  AND NOT has_table_privilege('rrhh_app', 'private.conexion_mcp_limite', 'UPDATE')
  AND NOT has_table_privilege('rrhh_app', 'private.conexion_mcp_limite', 'DELETE')
  AND NOT has_table_privilege('anon', 'private.conexion_mcp_limite', 'SELECT')
  AND NOT has_table_privilege('rrhh_app', 'public.auditoria_eventos', 'SELECT')
  AND NOT has_table_privilege('rrhh_app', 'public.auditoria_eventos', 'INSERT')
  AND NOT has_table_privilege('rrhh_app', 'public.auditoria_eventos', 'UPDATE')
  AND NOT has_table_privilege('rrhh_app', 'public.auditoria_eventos', 'DELETE'),
  'TK-85: admision y auditoria solo EXECUTE rrhh_app, sin CRUD directo a estado ni a la auditoria'
);

-- Limite por conexion: admite hasta el limite, fija ultimo_uso_en al
-- admitir y una sola fila de estado con el conteo de la ventana.
SELECT is(
  private.admitir_peticion_mcp(current_setting('test.c1')::bigint,
    current_setting('test.admin')::uuid, current_setting('test.demo1')::bigint, 2),
  true, 'TK-85: la primera peticion autenticada dentro del limite se admite'
);
SELECT ok(
  (SELECT ultimo_uso_en > current_setting('test.ultimo')::timestamptz
     AND ultimo_uso_en <= statement_timestamp()
   FROM private.conexiones_mcp WHERE id = current_setting('test.c1')::bigint),
  'TK-85: al admitir se actualiza ultimo_uso_en'
);
SELECT is(
  private.admitir_peticion_mcp(current_setting('test.c1')::bigint,
    current_setting('test.admin')::uuid, current_setting('test.demo1')::bigint, 2),
  true, 'TK-85: la segunda peticion tambien se admite hasta el limite'
);
SELECT is(
  private.admitir_peticion_mcp(current_setting('test.c1')::bigint,
    current_setting('test.admin')::uuid, current_setting('test.demo1')::bigint, 2),
  false, 'TK-85: la peticion por encima del limite de la ventana no se admite'
);
SELECT is(
  (SELECT count(*)::text || '/' || max(peticiones)::text
   FROM private.conexion_mcp_limite WHERE conexion_id = current_setting('test.c1')::bigint),
  '1/2', 'TK-85: una sola fila de estado por conexion, con el conteo de la ventana'
);
UPDATE private.conexiones_mcp
   SET ultimo_uso_en = current_setting('test.ultimo')::timestamptz
 WHERE id = current_setting('test.c1')::bigint;
SELECT is(
  private.admitir_peticion_mcp(current_setting('test.c1')::bigint,
    current_setting('test.admin')::uuid, current_setting('test.demo1')::bigint, 2),
  false, 'TK-85: ya alcanzado el limite se sigue rechazando'
);
SELECT is(
  (SELECT ultimo_uso_en FROM private.conexiones_mcp WHERE id = current_setting('test.c1')::bigint),
  current_setting('test.ultimo')::timestamptz,
  'TK-85: el rechazo por limite no actualiza ultimo_uso_en'
);

-- El limite tecnico lo valida la SQL: fuera de 1..10000 (o nulo) no
-- admite, no consume cuota ni toca ultimo_uso_en.
SELECT is(
  private.admitir_peticion_mcp(current_setting('test.c1')::bigint,
    current_setting('test.admin')::uuid, current_setting('test.demo1')::bigint, 0),
  false, 'TK-85: un limite de 0 no admite'
);
SELECT is(
  private.admitir_peticion_mcp(current_setting('test.c1')::bigint,
    current_setting('test.admin')::uuid, current_setting('test.demo1')::bigint, -1),
  false, 'TK-85: un limite negativo no admite'
);
SELECT is(
  private.admitir_peticion_mcp(current_setting('test.c1')::bigint,
    current_setting('test.admin')::uuid, current_setting('test.demo1')::bigint, NULL::integer),
  false, 'TK-85: un limite nulo no admite'
);
SELECT is(
  private.admitir_peticion_mcp(current_setting('test.c1')::bigint,
    current_setting('test.admin')::uuid, current_setting('test.demo1')::bigint, 10001),
  false, 'TK-85: un limite sobre el maximo tecnico (10000) no admite'
);
SELECT is(
  (SELECT peticiones::text || '/' ||
          (ultimo_uso_en = current_setting('test.ultimo')::timestamptz)::text
   FROM private.conexion_mcp_limite AS e
   JOIN private.conexiones_mcp AS c ON c.id = e.conexion_id
   WHERE e.conexion_id = current_setting('test.c1')::bigint),
  '2/true', 'TK-85: los limites invalidos no consumen cuota ni actualizan ultimo_uso_en'
);

-- IDs exactos: usuario, empresa o conexion cruzados no admiten.
SELECT is(
  private.admitir_peticion_mcp(current_setting('test.c1')::bigint,
    current_setting('test.empleado')::uuid, current_setting('test.demo1')::bigint, 10),
  false, 'TK-85: la conexion de otro usuario no admite con el usuario exacto ajeno'
);
SELECT is(
  private.admitir_peticion_mcp(current_setting('test.c1')::bigint,
    current_setting('test.admin')::uuid, current_setting('test.demo2')::bigint, 10),
  false, 'TK-85: la conexion no admite con otra empresa exacta'
);
SELECT is(
  private.admitir_peticion_mcp(current_setting('test.c2')::bigint,
    current_setting('test.admin')::uuid, current_setting('test.demo1')::bigint, 10),
  false, 'TK-85: usuario y conexion cruzados (del empleado con el ADMIN) no admiten'
);
SELECT is(
  private.admitir_peticion_mcp(NULL::bigint,
    current_setting('test.admin')::uuid, current_setting('test.demo1')::bigint, 10),
  false, 'TK-85: sin conexion no admite'
);
SELECT is(
  (SELECT peticiones::text || '/' ||
          (ultimo_uso_en = current_setting('test.ultimo')::timestamptz)::text
   FROM private.conexion_mcp_limite AS e
   JOIN private.conexiones_mcp AS c ON c.id = e.conexion_id
   WHERE e.conexion_id = current_setting('test.c1')::bigint),
  '2/true', 'TK-85: los IDs cruzados no consumen cuota ni actualizan ultimo_uso_en'
);

-- El conteo es por conexion: la segunda conexion tiene su propia
-- ventana aunque la primera este llena.
SELECT is(
  private.admitir_peticion_mcp(current_setting('test.c2')::bigint,
    current_setting('test.empleado')::uuid, current_setting('test.demo1')::bigint, 1),
  true, 'TK-85: otra conexion admite con su propio conteo'
);
SELECT is(
  private.admitir_peticion_mcp(current_setting('test.c2')::bigint,
    current_setting('test.empleado')::uuid, current_setting('test.demo1')::bigint, 1),
  false, 'TK-85: la segunda conexion respeta su propio limite de 1'
);

-- Revocada y sin evidencia: no admiten ni consumen.
UPDATE private.conexiones_mcp
   SET estado = 'REVOCADA', revocado_en = statement_timestamp(),
       ultimo_uso_en = current_setting('test.ultimo')::timestamptz
 WHERE id = current_setting('test.c2')::bigint;
SELECT is(
  private.admitir_peticion_mcp(current_setting('test.c2')::bigint,
    current_setting('test.empleado')::uuid, current_setting('test.demo1')::bigint, 10),
  false, 'TK-85: una conexion revocada no admite'
);
SELECT is(
  (SELECT ultimo_uso_en FROM private.conexiones_mcp WHERE id = current_setting('test.c2')::bigint),
  current_setting('test.ultimo')::timestamptz,
  'TK-85: la revocada tampoco actualiza ultimo_uso_en al ser rechazada'
);
SELECT is(
  private.admitir_peticion_mcp(current_setting('test.c_sin_ev')::bigint,
    current_setting('test.empleado')::uuid, current_setting('test.demo1')::bigint, 10),
  false, 'TK-85: sin evidencia de sesion web vigente no admite'
);

-- Reset de ventana: vencidas las 60s desde el inicio de la ventana,
-- la misma fila unica empieza de cero y vuelve a admitir.
UPDATE private.conexion_mcp_limite
   SET ventana_inicio = statement_timestamp() - interval '61 seconds'
 WHERE conexion_id = current_setting('test.c1')::bigint;
SELECT is(
  private.admitir_peticion_mcp(current_setting('test.c1')::bigint,
    current_setting('test.admin')::uuid, current_setting('test.demo1')::bigint, 2),
  true, 'TK-85: vencida la ventana de 60s vuelve a admitir'
);
SELECT is(
  (SELECT count(*)::text || '/' || max(peticiones)::text
   FROM private.conexion_mcp_limite WHERE conexion_id = current_setting('test.c1')::bigint),
  '1/1', 'TK-85: al vencer, la misma fila unica se reinicia (sin una fila por ventana)'
);
SELECT ok(
  (SELECT ultimo_uso_en > current_setting('test.ultimo')::timestamptz
   FROM private.conexiones_mcp WHERE id = current_setting('test.c1')::bigint),
  'TK-85: la admision tras el reset actualiza ultimo_uso_en'
);

-- Auditoria por operacion: fila exacta y completa en auditoria_eventos.
SELECT is(
  private.auditar_operacion_mcp(current_setting('test.c1')::bigint,
    current_setting('test.admin')::uuid, current_setting('test.demo1')::bigint,
    'consultar_calendario_feriados', 'OK', current_setting('test.corr1')::uuid, NULL),
  true, 'TK-85: auditar una operacion exacta devuelve true'
);
SELECT ok(
  EXISTS (
    SELECT 1 FROM public.auditoria_eventos AS a
    WHERE a.usuario_id = current_setting('test.admin')::uuid
      AND a.accion = 'OPERACION_MCP'
      AND a.entidad = 'conexiones_mcp'
      AND a.entidad_id = current_setting('test.c1')::bigint
      AND a.datos_nuevos->>'empresa_id' = current_setting('test.demo1')
      AND a.datos_nuevos->>'operacion' = 'consultar_calendario_feriados'
      AND a.datos_nuevos->>'resultado' = 'OK'
      AND a.datos_nuevos->>'correlacion' = current_setting('test.corr1')
      AND a.datos_nuevos->>'registro' IS NULL
  ),
  'TK-85: la auditoria guarda conexion, usuario, empresa, operacion, resultado y correlacion exactos'
);

-- Revocacion concurrente posterior a una operacion ya autorizada: la
-- evidencia exacta todavia se audita (sin exigir vigencia), pero los
-- IDs cruzados siguen sin pasar.
UPDATE private.conexiones_mcp
   SET estado = 'REVOCADA', revocado_en = statement_timestamp()
 WHERE id = current_setting('test.c1')::bigint;
SELECT is(
  private.auditar_operacion_mcp(current_setting('test.c1')::bigint,
    current_setting('test.admin')::uuid, current_setting('test.demo1')::bigint,
    'consultar_calendario_feriados', 'OK', current_setting('test.corr2')::uuid, 'calendario'),
  true, 'TK-85: tras revocar concurrentemente, la operacion ya autorizada igual se audita'
);
SELECT ok(
  EXISTS (
    SELECT 1 FROM public.auditoria_eventos AS a
    WHERE a.accion = 'OPERACION_MCP'
      AND a.entidad_id = current_setting('test.c1')::bigint
      AND a.datos_nuevos->>'correlacion' = current_setting('test.corr2')
      AND a.datos_nuevos->>'registro' = 'calendario'
  ) AND (SELECT count(*) FROM public.auditoria_eventos AS a
         WHERE a.accion = 'OPERACION_MCP'
           AND a.entidad_id = current_setting('test.c1')::bigint) = 2,
  'TK-85: la segunda auditoria quedo registrada con su correlacion y registro simples'
);
SELECT is(
  private.auditar_operacion_mcp(current_setting('test.c2')::bigint,
    current_setting('test.empleado')::uuid, current_setting('test.demo1')::bigint,
    'consultar_calendario_feriados', 'MCP-CONEXION-NO-AUTORIZADA',
    current_setting('test.corr3')::uuid, NULL),
  true, 'TK-85: la conexion revocada del empleado tambien conserva su evidencia exacta'
);
SELECT is(
  private.auditar_operacion_mcp(current_setting('test.c1')::bigint,
    current_setting('test.empleado')::uuid, current_setting('test.demo1')::bigint,
    'consultar_calendario_feriados', 'OK', current_setting('test.corr1')::uuid, NULL),
  false, 'TK-85: auditar con usuario cruzado no registra'
);
SELECT is(
  private.auditar_operacion_mcp(current_setting('test.c1')::bigint,
    current_setting('test.admin')::uuid, current_setting('test.demo2')::bigint,
    'consultar_calendario_feriados', 'OK', current_setting('test.corr1')::uuid, NULL),
  false, 'TK-85: auditar con empresa cruzada no registra'
);
SELECT is(
  private.auditar_operacion_mcp(current_setting('test.c2')::bigint,
    current_setting('test.admin')::uuid, current_setting('test.demo1')::bigint,
    'consultar_calendario_feriados', 'OK', current_setting('test.corr1')::uuid, NULL),
  false, 'TK-85: auditar la conexion ajena con su titular cambiado no registra'
);
SELECT is(
  private.auditar_operacion_mcp(999999999::bigint,
    current_setting('test.admin')::uuid, current_setting('test.demo1')::bigint,
    'consultar_calendario_feriados', 'OK', current_setting('test.corr1')::uuid, NULL),
  false, 'TK-85: auditar una conexion inexistente no registra'
);

-- Formas simples y acotadas, sin datos sensibles: nombre de operacion
-- en minusculas, codigo de resultado en mayusculas, correlacion uuid
-- real y registro simple o nulo; todo lo demas se rechaza.
SELECT is(
  private.auditar_operacion_mcp(current_setting('test.c1')::bigint,
    current_setting('test.admin')::uuid, current_setting('test.demo1')::bigint,
    'Consultar Calendario', 'OK', current_setting('test.corr1')::uuid, NULL),
  false, 'TK-85: una operacion que no es un nombre simple en minusculas no registra'
);
SELECT is(
  private.auditar_operacion_mcp(current_setting('test.c1')::bigint,
    current_setting('test.admin')::uuid, current_setting('test.demo1')::bigint,
    'consultar_calendario_feriados', 'ok', current_setting('test.corr1')::uuid, NULL),
  false, 'TK-85: un resultado que no es un codigo en mayusculas no registra'
);
SELECT is(
  private.auditar_operacion_mcp(current_setting('test.c1')::bigint,
    current_setting('test.admin')::uuid, current_setting('test.demo1')::bigint,
    'consultar_calendario_feriados', 'OK', NULL::uuid, NULL),
  false, 'TK-85: sin correlacion no registra'
);
SELECT is(
  private.auditar_operacion_mcp(current_setting('test.c1')::bigint,
    current_setting('test.admin')::uuid, current_setting('test.demo1')::bigint,
    'consultar_calendario_feriados', 'OK',
    '00000000-0000-0000-0000-000000000000'::uuid, NULL),
  false, 'TK-85: una correlacion uuid vacia (ceros) no registra'
);
SELECT is(
  private.auditar_operacion_mcp(current_setting('test.c1')::bigint,
    current_setting('test.admin')::uuid, current_setting('test.demo1')::bigint,
    'consultar_calendario_feriados', 'OK', current_setting('test.corr1')::uuid,
    'nombre apellido documento texto libre'),
  false, 'TK-85: un registro de texto libre con datos personales no registra'
);
SELECT is(
  private.auditar_operacion_mcp(current_setting('test.c1')::bigint,
    current_setting('test.admin')::uuid, current_setting('test.demo1')::bigint,
    repeat('a', 65), 'OK', current_setting('test.corr1')::uuid, NULL),
  false, 'TK-85: una operacion sobre el maximo (64) no registra'
);
SELECT is(
  private.auditar_operacion_mcp(current_setting('test.c1')::bigint,
    current_setting('test.admin')::uuid, current_setting('test.demo1')::bigint,
    'consultar_calendario_feriados', repeat('A', 65),
    current_setting('test.corr1')::uuid, NULL),
  false, 'TK-85: un resultado sobre el maximo (64) no registra'
);
SELECT is(
  (SELECT count(*) FROM public.auditoria_eventos AS a
   WHERE a.accion = 'OPERACION_MCP'
     AND a.entidad_id = current_setting('test.c1')::bigint),
  2::bigint, 'TK-85: ningun rechazo de auditoria dejo fila'
);

-- El rastro no depende de la fila de la conexion: borrar la conexion
-- borra su estado de limite (CASCADE) pero no su auditoria.
DELETE FROM private.conexiones_mcp WHERE id = current_setting('test.c2')::bigint;
SELECT is(
  (SELECT count(*) FROM public.auditoria_eventos AS a
    WHERE a.accion = 'OPERACION_MCP' AND a.entidad_id = current_setting('test.c2')::bigint)::text
  || '/' ||
  (SELECT count(*) FROM private.conexion_mcp_limite AS e
    WHERE e.conexion_id = current_setting('test.c2')::bigint)::text,
  '1/0', 'TK-85: borrar la conexion no borra su auditoria (sin FK) y si su estado de limite'
);
SELECT is(
  private.auditar_operacion_mcp(current_setting('test.c2')::bigint,
    current_setting('test.empleado')::uuid, current_setting('test.demo1')::bigint,
    'consultar_calendario_feriados', 'OK', current_setting('test.corr1')::uuid, NULL),
  false, 'TK-85: sin fila de conexion ya no hay relacion exacta que auditar'
);

SELECT * FROM finish();
ROLLBACK;
