BEGIN;
SELECT plan(12);

-- TK-32 · logs_aplicacion: destino LOG_DESTINO=base (LOG-05).
-- El entorno pgTAP no puede SET ROLE (ver empresa_configuracion_test.sql):
-- se verifica el catálogo (RLS, privilegios y política) y la forma de la fila.
SELECT has_table('public', 'logs_aplicacion', 'existe la tabla de logs de la aplicación');
SELECT has_column('public', 'logs_aplicacion', 'nivel', 'tiene nivel');
SELECT has_column('public', 'logs_aplicacion', 'contexto', 'tiene contexto jsonb ya redactado');
SELECT has_column('public', 'logs_aplicacion', 'detalle', 'tiene detalle jsonb ya redactado');
SELECT ok(
  coalesce((SELECT relrowsecurity FROM pg_class WHERE oid = 'public.logs_aplicacion'::regclass), false),
  'RLS activa en logs_aplicacion'
);
SELECT ok(
  has_table_privilege('rrhh_app', 'public.logs_aplicacion', 'INSERT')
    AND has_sequence_privilege('rrhh_app', 'public.logs_aplicacion_id_seq', 'USAGE'),
  'rrhh_app puede insertar logs y usar la secuencia del identity'
);
SELECT ok(
  NOT has_table_privilege('rrhh_app', 'public.logs_aplicacion', 'SELECT')
    AND NOT has_table_privilege('rrhh_app', 'public.logs_aplicacion', 'UPDATE')
    AND NOT has_table_privilege('rrhh_app', 'public.logs_aplicacion', 'DELETE'),
  'rrhh_app no puede leer, modificar ni borrar logs desde la aplicación'
);
SELECT ok(
  NOT has_table_privilege('anon', 'public.logs_aplicacion', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'public.logs_aplicacion', 'SELECT')
    AND NOT has_table_privilege('anon', 'public.logs_aplicacion', 'INSERT'),
  'anon y authenticated sin acceso a los logs'
);
SELECT ok(
  EXISTS (
    SELECT 1 FROM pg_policy
    WHERE polname = 'logs_aplicacion_insert' AND polrelid = 'public.logs_aplicacion'::regclass
      AND polcmd = 'a' AND 'rrhh_app'::regrole = ANY (polroles)
  ),
  'la única política permite INSERT a rrhh_app'
);
SELECT ok(
  NOT EXISTS (
    SELECT 1 FROM pg_policy
    WHERE polrelid = 'public.logs_aplicacion'::regclass AND polcmd IN ('r', 'w', 'd')
  ),
  'no hay políticas de lectura, actualización ni borrado: la consulta es del dueño'
);

SELECT lives_ok(
  $$INSERT INTO public.logs_aplicacion (nivel, operacion, request_id, codigo, contexto, detalle)
    VALUES ('error', 'prueba.logs', '9c1e5f6a-1234-4abc-8def-0123456789ab', 'LOG-PRUEBA',
      '{"ruta": "/prueba"}'::jsonb, '{"mensaje": "hola"}'::jsonb)$$,
  'una fila de log con las columnas del destino base se puede insertar'
);
SELECT results_eq(
  $$SELECT nivel, operacion, codigo FROM public.logs_aplicacion WHERE operacion = 'prueba.logs'$$,
  $$VALUES ('error', 'prueba.logs', 'LOG-PRUEBA')$$,
  'la fila queda con nivel, operación y código'
);

SELECT * FROM finish();
ROLLBACK;
