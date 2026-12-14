BEGIN;
SELECT plan(29);

-- TK-89: listado por empresa de conexiones MCP. Solo un actor ADMIN
-- activo en la empresa exacta del contexto (app.usuario_id +
-- app.empresa_id numerica igual a la activa, cuenta, membresia y
-- perfil activos) ve las conexiones ACTIVAS de esa empresa, propias
-- y ajenas. RRHH, un no admin, el super admin y un admin de otra
-- empresa ven cero filas. Nunca huella, client_id ni email.

SELECT set_config('test.demo1',
  (SELECT id::text FROM public.empresas WHERE nombre = 'RRHH Demo S.A.'), true);
SELECT set_config('test.demo2',
  (SELECT id::text FROM public.empresas WHERE nombre = 'Segunda Demo S.A.'), true);
SELECT set_config('test.admin', '00000000-0000-4000-8000-000000000101', true);
SELECT set_config('test.rrhh', '00000000-0000-4000-8000-000000000102', true);
SELECT set_config('test.empleado', '00000000-0000-4000-8000-000000000105', true);
SELECT set_config('test.admin2', '00000000-0000-4000-8000-000000000106', true);
SELECT set_config('test.super', '00000000-0000-4000-8000-000000000100', true);
SELECT set_config('test.h_admin', repeat('a', 64), true);
SELECT set_config('test.h_admin2', repeat('b', 64), true);
SELECT set_config('test.h_rev', repeat('d', 64), true);
SELECT set_config('test.h_otra', repeat('e', 64), true);
SELECT set_config('test.cliente_emp', 'cliente-empresa-uno', true);

-- Fixture: dos activas del ADMIN y una ajena activa (empleado) en
-- demo1, una revocada en demo1 mas nueva que todas y una activa en
-- demo2. La ajena y la segunda del ADMIN comparten creado_en: el
-- desempate es el id mas alto primero.
INSERT INTO private.conexiones_mcp
  (empresa_id, usuario_id, integracion, nombre, tipo, estado,
   puede_conectar, permite_escritura, huella_clave, creado_en)
VALUES
  (current_setting('test.demo1')::bigint, current_setting('test.admin')::uuid,
   'script', 'Clave del ADMIN', 'CLAVE', 'ACTIVA', true, false,
   current_setting('test.h_admin'), '2026-01-01 10:00:00+00'::timestamptz);
INSERT INTO private.conexiones_mcp
  (empresa_id, usuario_id, integracion, nombre, tipo, estado,
   puede_conectar, permite_escritura, client_id, huella_clave,
   expira_en, ultimo_uso_en, creado_en, revocado_en)
VALUES
  (current_setting('test.demo1')::bigint, current_setting('test.empleado')::uuid,
   'opencode', 'OpenCode del empleado', 'OAUTH', 'ACTIVA', true, true,
   current_setting('test.cliente_emp'), NULL,
   '2027-01-01 10:00:00+00'::timestamptz, '2026-06-01 12:00:00+00'::timestamptz,
   '2026-01-03 10:00:00+00'::timestamptz, NULL),
  (current_setting('test.demo1')::bigint, current_setting('test.admin')::uuid,
   'script', 'Segunda clave ADMIN', 'CLAVE', 'ACTIVA', true, false,
   NULL, current_setting('test.h_admin2'), NULL, NULL,
   '2026-01-03 10:00:00+00'::timestamptz, NULL),
  (current_setting('test.demo1')::bigint, current_setting('test.empleado')::uuid,
   'script', 'Revocada', 'CLAVE', 'REVOCADA', true, false,
   NULL, current_setting('test.h_rev'), NULL, NULL,
   '2026-01-04 10:00:00+00'::timestamptz, '2026-01-05 10:00:00+00'::timestamptz),
  (current_setting('test.demo2')::bigint, current_setting('test.admin2')::uuid,
   'script', 'Clave segunda empresa', 'CLAVE', 'ACTIVA', true, false,
   NULL, current_setting('test.h_otra'), NULL, NULL,
   '2026-01-06 10:00:00+00'::timestamptz, NULL);

SELECT set_config('test.c_admin',
  (SELECT id::text FROM private.conexiones_mcp
   WHERE huella_clave = current_setting('test.h_admin')), true);
SELECT set_config('test.c_admin2',
  (SELECT id::text FROM private.conexiones_mcp
   WHERE huella_clave = current_setting('test.h_admin2')), true);
SELECT set_config('test.c_emp',
  (SELECT id::text FROM private.conexiones_mcp
   WHERE client_id = current_setting('test.cliente_emp')), true);
SELECT set_config('test.c_rev',
  (SELECT id::text FROM private.conexiones_mcp
   WHERE huella_clave = current_setting('test.h_rev')), true);
SELECT set_config('test.c_otra',
  (SELECT id::text FROM private.conexiones_mcp
   WHERE huella_clave = current_setting('test.h_otra')), true);

-- Permisos cargados en orden inverso al alfabetico: la salida los
-- devuelve ordenados.
INSERT INTO private.conexion_mcp_permisos (conexion_id, permiso_id)
SELECT current_setting('test.c_admin')::bigint, p.id
FROM public.permisos AS p
WHERE p.codigo IN ('planilla:leer', 'personal:leer');
INSERT INTO private.conexion_mcp_permisos (conexion_id, permiso_id)
SELECT current_setting('test.c_emp')::bigint, p.id
FROM public.permisos AS p
WHERE p.codigo IN ('vacaciones:leer', 'personal:leer');

-- 1. Minima autoridad: SECURITY DEFINER, EXECUTE solo rrhh_app, sin
--    CRUD directo sobre las tablas privadas.
SELECT ok(
  has_function_privilege('rrhh_app', 'private.listar_conexiones_mcp_empresa()', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'private.listar_conexiones_mcp_empresa()', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'private.listar_conexiones_mcp_empresa()', 'EXECUTE')
  AND NOT has_function_privilege('service_role', 'private.listar_conexiones_mcp_empresa()', 'EXECUTE')
  AND NOT has_table_privilege('rrhh_app', 'private.conexiones_mcp', 'SELECT')
  AND NOT has_table_privilege('rrhh_app', 'private.conexiones_mcp', 'INSERT')
  AND NOT has_table_privilege('rrhh_app', 'private.conexiones_mcp', 'UPDATE')
  AND NOT has_table_privilege('rrhh_app', 'private.conexiones_mcp', 'DELETE')
  AND NOT has_table_privilege('rrhh_app', 'private.conexion_mcp_permisos', 'SELECT')
  AND EXISTS (
    SELECT 1 FROM pg_proc AS p
    WHERE p.pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'private')
      AND p.proname = 'listar_conexiones_mcp_empresa'
      AND p.prosecdef
  ),
  'TK-89: listar por empresa es SECURITY DEFINER y solo EXECUTE para rrhh_app, sin CRUD privado'
);

-- 2. Firma exacta de salida: sin huella_clave, client_id ni email.
SELECT is(
  (SELECT pg_catalog.array_agg(u.nombre ORDER BY u.ord)
   FROM pg_proc AS p
   CROSS JOIN LATERAL pg_catalog.unnest(p.proargnames)
     WITH ORDINALITY AS u(nombre, ord)
   WHERE p.pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'private')
     AND p.proname = 'listar_conexiones_mcp_empresa'
     AND p.proargmodes[u.ord] IN ('o', 't')),
  ARRAY['id', 'usuario_id', 'titular', 'integracion', 'nombre', 'tipo',
        'puede_conectar', 'permite_escritura', 'permisos', 'expira_en',
        'ultimo_uso_en', 'creado_en']::text[],
  'TK-89: la salida no lleva huella, client_id ni email y conserva el orden de columnas'
);

-- Actor ADMIN de demo1 en su empresa exacta.
SELECT set_config('app.usuario_id', current_setting('test.admin'), true);
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);

-- 3-5. Ve sus dos activas y la ajena activa de su empresa.
SELECT is(
  (SELECT count(*) FROM private.listar_conexiones_mcp_empresa()),
  3::bigint, 'TK-89: el ADMIN ve las tres conexiones ACTIVAS de su empresa'
);
SELECT ok(
  EXISTS (
    SELECT 1 FROM private.listar_conexiones_mcp_empresa() AS l
    WHERE l.id = current_setting('test.c_admin')::bigint
  ),
  'TK-89: el ADMIN ve su conexion propia'
);
SELECT ok(
  EXISTS (
    SELECT 1 FROM private.listar_conexiones_mcp_empresa() AS l
    WHERE l.id = current_setting('test.c_emp')::bigint
  ),
  'TK-89: el ADMIN ve la conexion ajena activa de su empresa'
);

-- 6-7. Revocada y de otra empresa quedan fuera aun siendo las mas nuevas.
SELECT is(
  (SELECT count(*) FROM private.listar_conexiones_mcp_empresa() AS l
   WHERE l.id = current_setting('test.c_rev')::bigint),
  0::bigint, 'TK-89: la conexion REVOCADA no aparece en el listado por empresa'
);
SELECT is(
  (SELECT count(*) FROM private.listar_conexiones_mcp_empresa() AS l
   WHERE l.id = current_setting('test.c_otra')::bigint),
  0::bigint, 'TK-89: la conexion de otra empresa no aparece para este ADMIN'
);

-- 8-10. Orden: creado_en desc, id desc en el empate.
SELECT is(
  (SELECT l.id FROM private.listar_conexiones_mcp_empresa() AS l LIMIT 1),
  current_setting('test.c_admin2')::bigint,
  'TK-89: primero la mas reciente y, en empate de creado_en, el id mayor'
);
SELECT is(
  (SELECT l.id FROM private.listar_conexiones_mcp_empresa() AS l LIMIT 1 OFFSET 1),
  current_setting('test.c_emp')::bigint,
  'TK-89: segunda la otra conexion del mismo creado_en, de id menor'
);
SELECT is(
  (SELECT l.id FROM private.listar_conexiones_mcp_empresa() AS l LIMIT 1 OFFSET 2),
  current_setting('test.c_admin')::bigint,
  'TK-89: tercera la conexion mas antigua de la empresa'
);

-- 11-12. Titular: nombres + apellido, nunca el email.
SELECT is(
  (SELECT l.titular FROM private.listar_conexiones_mcp_empresa() AS l
   WHERE l.id = current_setting('test.c_emp')::bigint),
  'Elena Vargas', 'TK-89: el titular ajeno es nombres + apellido, sin email'
);
SELECT is(
  (SELECT l.titular FROM private.listar_conexiones_mcp_empresa() AS l
   WHERE l.id = current_setting('test.c_admin')::bigint),
  'Ana Torres', 'TK-89: el titular propio es nombres + apellido, sin email'
);

-- 13-15. Permisos ordenados (cargados al reves) y arreglo vacio sin ninguno.
SELECT is(
  (SELECT l.permisos FROM private.listar_conexiones_mcp_empresa() AS l
   WHERE l.id = current_setting('test.c_emp')::bigint),
  ARRAY['personal:leer', 'vacaciones:leer']::text[],
  'TK-89: los permisos de la conexion ajena salen ordenados'
);
SELECT is(
  (SELECT l.permisos FROM private.listar_conexiones_mcp_empresa() AS l
   WHERE l.id = current_setting('test.c_admin')::bigint),
  ARRAY['personal:leer', 'planilla:leer']::text[],
  'TK-89: los permisos de la conexion propia salen ordenados'
);
SELECT is(
  (SELECT l.permisos FROM private.listar_conexiones_mcp_empresa() AS l
   WHERE l.id = current_setting('test.c_admin2')::bigint),
  '{}'::text[], 'TK-89: una conexion sin permisos devuelve el arreglo vacio'
);

-- 16-19. Resto de columnas tal cual la conexion ajena.
SELECT is(
  (SELECT l.usuario_id::text || '/' || l.integracion || '/' || l.nombre || '/' ||
          l.tipo || '/' || l.puede_conectar::text || '/' || l.permite_escritura::text
   FROM private.listar_conexiones_mcp_empresa() AS l
   WHERE l.id = current_setting('test.c_emp')::bigint),
  current_setting('test.empleado') || '/opencode/OpenCode del empleado/OAUTH/true/true',
  'TK-89: usuario, integracion, nombre, tipo y permisos explicitos de la ajena'
);
SELECT is(
  (SELECT l.expira_en FROM private.listar_conexiones_mcp_empresa() AS l
   WHERE l.id = current_setting('test.c_emp')::bigint),
  '2027-01-01 10:00:00+00'::timestamptz, 'TK-89: expira_en de la conexion ajena'
);
SELECT is(
  (SELECT l.ultimo_uso_en FROM private.listar_conexiones_mcp_empresa() AS l
   WHERE l.id = current_setting('test.c_emp')::bigint),
  '2026-06-01 12:00:00+00'::timestamptz, 'TK-89: ultimo_uso_en de la conexion ajena'
);
SELECT is(
  (SELECT l.creado_en FROM private.listar_conexiones_mcp_empresa() AS l
   WHERE l.id = current_setting('test.c_emp')::bigint),
  '2026-01-03 10:00:00+00'::timestamptz, 'TK-89: creado_en de la conexion ajena'
);

-- 20. Ningun valor devuelto es secreto ni identificador privado.
SELECT ok(
  NOT EXISTS (
    SELECT 1 FROM private.listar_conexiones_mcp_empresa() AS l
    WHERE l.titular LIKE '%@%'
       OR l.nombre IN (current_setting('test.h_admin'),
                       current_setting('test.h_admin2'),
                       current_setting('test.cliente_emp'))
       OR l.titular IN (current_setting('test.h_admin'),
                        current_setting('test.cliente_emp'))
       OR l.integracion IN (current_setting('test.h_admin'),
                            current_setting('test.cliente_emp'))
  ),
  'TK-89: ningun campo visible lleva la huella, el client_id ni un email'
);

-- 21. RRHH de la misma empresa: cero filas.
SELECT set_config('app.usuario_id', current_setting('test.rrhh'), true);
SELECT is(
  (SELECT count(*) FROM private.listar_conexiones_mcp_empresa()),
  0::bigint, 'TK-89: RRHH no lista conexiones de su empresa'
);

-- 22. Un no admin (empleado, titular de una de ellas): cero filas.
SELECT set_config('app.usuario_id', current_setting('test.empleado'), true);
SELECT is(
  (SELECT count(*) FROM private.listar_conexiones_mcp_empresa()),
  0::bigint, 'TK-89: un empleado no lista ni las suyas por la vista de empresa'
);

-- 23. Super admin sin membresia en la empresa: cero filas.
SELECT set_config('app.usuario_id', current_setting('test.super'), true);
SELECT is(
  (SELECT count(*) FROM private.listar_conexiones_mcp_empresa()),
  0::bigint, 'TK-89: el super admin sin membresia ADMIN no lista la empresa'
);

-- 24. ADMIN de otra empresa actuando sobre esta: cero filas.
SELECT set_config('app.usuario_id', current_setting('test.admin2'), true);
SELECT is(
  (SELECT count(*) FROM private.listar_conexiones_mcp_empresa()),
  0::bigint, 'TK-89: un ADMIN de otra empresa no lista esta empresa'
);

-- 25. ADMIN de demo1 pidiendo la empresa ajena en contexto: cero filas.
SELECT set_config('app.usuario_id', current_setting('test.admin'), true);
SELECT set_config('app.empresa_id', current_setting('test.demo2'), true);
SELECT is(
  (SELECT count(*) FROM private.listar_conexiones_mcp_empresa()),
  0::bigint, 'TK-89: sin empresa exacta propia en contexto no hay listado'
);

-- 26. Ese ADMIN ajeno si ve solo la suya en su empresa.
SELECT set_config('app.usuario_id', current_setting('test.admin2'), true);
SELECT is(
  (SELECT count(*) FROM private.listar_conexiones_mcp_empresa()),
  1::bigint, 'TK-89: el ADMIN de demo2 ve solo la conexion activa de demo2'
);

-- 27. Sin empresa pedida en contexto: cero filas aunque haya membresia.
SELECT set_config('app.usuario_id', current_setting('test.admin'), true);
SELECT set_config('app.empresa_id', '', true);
SELECT is(
  (SELECT count(*) FROM private.listar_conexiones_mcp_empresa()),
  0::bigint, 'TK-89: sin empresa exacta en contexto el ADMIN tampoco lista'
);
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);

-- 28. Membresia inactiva del actor: cero filas.
UPDATE public.empresa_usuarios SET activo = false
 WHERE empresa_id = current_setting('test.demo1')::bigint
   AND usuario_id = current_setting('test.admin')::uuid;
SELECT is(
  (SELECT count(*) FROM private.listar_conexiones_mcp_empresa()),
  0::bigint, 'TK-89: con la membresia inactiva el ADMIN no lista'
);
UPDATE public.empresa_usuarios SET activo = true
 WHERE empresa_id = current_setting('test.demo1')::bigint
   AND usuario_id = current_setting('test.admin')::uuid;

-- 29. Perfil ADMIN inactivo: cero filas.
UPDATE public.perfiles SET activo = false WHERE codigo = 'ADMIN';
SELECT is(
  (SELECT count(*) FROM private.listar_conexiones_mcp_empresa()),
  0::bigint, 'TK-89: con el perfil inactivo el actor no lista'
);
UPDATE public.perfiles SET activo = true WHERE codigo = 'ADMIN';

SELECT * FROM finish();
ROLLBACK;
