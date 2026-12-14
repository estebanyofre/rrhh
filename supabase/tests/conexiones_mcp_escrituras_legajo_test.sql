BEGIN;
SELECT plan(60);

-- TK-89: escrituras MCP de legajo (crear y editar empleado, cambiar unidad
-- y categoria, guardar horario y agregar/quitar excepciones de horario).
-- Cada wrapper valida el sello, exige la puerta de escritura con su permiso
-- exacto y la empresa exacta de la conexion, reclama la clave ANTES del
-- negocio y audita OK/REPETIDA en la misma transaccion; si el negocio
-- devuelve un codigo, el llamador revierte todo (aca se simula con
-- SAVEPOINT). Un replay con la misma huella devuelve el resultado minimal
-- guardado sin re-ejecutar el negocio; otra huella es conflicto. El
-- resultado guardado nunca lleva DNI, contacto, motivo ni observaciones.
-- Una conexion con los demas permisos pero no el de la operacion no pasa
-- la puerta, una revocada tampoco, una con la empresa del contexto en
-- otra empresa sale AUT-FUERA-DE-ALCANCE y una cuya evidencia fotografia
-- un factor 2FA hoy inexistente sale MCP-CONEXION-NO-AUTORIZADA, sin
-- reclamar clave ni ejecutar el negocio en ningun caso.

SELECT set_config('test.demo1',
  (SELECT id::text FROM public.empresas WHERE nombre = 'RRHH Demo S.A.'), true);
SELECT set_config('test.demo2',
  (SELECT id::text FROM public.empresas WHERE nombre = 'Segunda Demo S.A.'), true);
SELECT set_config('test.rrhh', '00000000-0000-4000-8000-000000000102', true);
SELECT set_config('test.huella1', repeat('ab', 32), true);
SELECT set_config('test.huella2', repeat('cd', 32), true);
SELECT set_config('test.corr1', 'd89d89d8-8989-4898-8898-898989898989', true);
SELECT set_config('test.corr_rep', 'd89d89d8-8989-4898-8898-898989898990', true);
SELECT set_config('test.corr_inv', 'd89d89d8-8989-4898-8898-898989898991', true);

-- Fixture: unidades, categorias y formas de pago de la empresa demo.
INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre)
VALUES (current_setting('test.demo1')::bigint, 'TK89LU1', 'Unidad origen TK89'),
       (current_setting('test.demo1')::bigint, 'TK89LU2', 'Unidad destino TK89');
INSERT INTO public.categorias (empresa_id, codigo, nombre, modalidad)
VALUES (current_setting('test.demo1')::bigint, 'TK89LC1', 'Categoria origen TK89', 'MENSUAL'),
       (current_setting('test.demo1')::bigint, 'TK89LC2', 'Categoria destino TK89', 'MENSUAL');
SELECT set_config('test.unidad1',
  (SELECT id::text FROM public.unidades_negocio WHERE codigo = 'TK89LU1'), true);
SELECT set_config('test.unidad2',
  (SELECT id::text FROM public.unidades_negocio WHERE codigo = 'TK89LU2'), true);
SELECT set_config('test.cat1',
  (SELECT id::text FROM public.categorias WHERE codigo = 'TK89LC1'), true);
SELECT set_config('test.cat2',
  (SELECT id::text FROM public.categorias WHERE codigo = 'TK89LC2'), true);
SELECT set_config('test.forma_pago',
  (SELECT id::text FROM public.formas_pago
   WHERE empresa_id = current_setting('test.demo1')::bigint ORDER BY id LIMIT 1), true);

-- Fixture: legajos para editar, cambiar unidad/categoria y horarios.
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT '99189102', 'Editar', 'TK89', '2020-01-01', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.demo1')::bigint ORDER BY id LIMIT 1;
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT '99189109', 'Otro', 'TK89', '2020-01-01', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.demo1')::bigint ORDER BY id LIMIT 1;
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT '99189103', 'Unidad', 'TK89', '2020-01-01', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.demo1')::bigint ORDER BY id LIMIT 1;
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT '99189104', 'Categoria', 'TK89', '2020-01-01', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.demo1')::bigint ORDER BY id LIMIT 1;
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT '99189105', 'Horario', 'TK89', '2020-01-01', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.demo1')::bigint ORDER BY id LIMIT 1;
SELECT set_config('test.emp_editar',
  (SELECT id::text FROM public.empleados WHERE dni = '99189102'), true);
SELECT set_config('test.emp_unidad',
  (SELECT id::text FROM public.empleados WHERE dni = '99189103'), true);
SELECT set_config('test.emp_categoria',
  (SELECT id::text FROM public.empleados WHERE dni = '99189104'), true);
SELECT set_config('test.emp_horario',
  (SELECT id::text FROM public.empleados WHERE dni = '99189105'), true);
INSERT INTO public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
VALUES (current_setting('test.emp_unidad')::bigint,
        current_setting('test.unidad1')::bigint, '2020-01-01');
INSERT INTO public.empleado_categorias (empleado_id, categoria_id, vigente_desde)
VALUES (current_setting('test.emp_categoria')::bigint,
        current_setting('test.cat1')::bigint, '2020-01-01');

-- Conexiones: completa, solo categorias, solo personal, revocada y una
-- con evidencia 2FA rota (factor fotografiado inexistente hoy).
INSERT INTO private.conexiones_mcp
  (empresa_id, usuario_id, integracion, nombre, tipo, estado, puede_conectar,
   permite_escritura, huella_clave, expira_en, revocado_en)
VALUES
  (current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
   'script', 'Completa legajo TK89', 'CLAVE', 'ACTIVA', true, true,
   repeat('a', 64), statement_timestamp() + interval '1 day', NULL),
  (current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
   'script', 'Solo categorias TK89', 'CLAVE', 'ACTIVA', true, true,
   repeat('b', 64), statement_timestamp() + interval '1 day', NULL),
  (current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
   'script', 'Solo personal TK89', 'CLAVE', 'ACTIVA', true, true,
   repeat('c', 64), statement_timestamp() + interval '1 day', NULL),
  (current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
   'script', 'Revocada legajo TK89', 'CLAVE', 'REVOCADA', true, true,
   repeat('f', 64), statement_timestamp() + interval '1 day', statement_timestamp()),
  (current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
   'script', '2FA rota TK89', 'CLAVE', 'ACTIVA', true, true,
   repeat('e', 64), statement_timestamp() + interval '1 day', NULL);
SELECT set_config('test.c_ok',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('a', 64)), true);
SELECT set_config('test.c_cat',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('b', 64)), true);
SELECT set_config('test.c_pers',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('c', 64)), true);
SELECT set_config('test.c_rev',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('f', 64)), true);
SELECT set_config('test.c_2farota',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('e', 64)), true);

INSERT INTO private.conexion_mcp_permisos (conexion_id, permiso_id)
SELECT v.conexion, p.id
FROM (VALUES
  (current_setting('test.c_ok')::bigint, 'personal:escribir'),
  (current_setting('test.c_ok')::bigint, 'categorias:administrar'),
  (current_setting('test.c_cat')::bigint, 'categorias:administrar'),
  (current_setting('test.c_pers')::bigint, 'personal:escribir'),
  (current_setting('test.c_rev')::bigint, 'personal:escribir'),
  (current_setting('test.c_rev')::bigint, 'categorias:administrar'),
  (current_setting('test.c_2farota')::bigint, 'personal:escribir'),
  (current_setting('test.c_2farota')::bigint, 'categorias:administrar')
) AS v(conexion, codigo)
JOIN public.permisos AS p ON p.codigo = v.codigo;

INSERT INTO private.evidencia_sesion_web_mcp
  (conexion_id, empresa_id, usuario_id, sesion_origen_id, tenia_doble_factor,
   factor_id, sesion_origen_aal2)
SELECT c.id, current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
       gen_random_uuid(), false, NULL, false
FROM private.conexiones_mcp AS c
WHERE c.id IN (current_setting('test.c_ok')::bigint, current_setting('test.c_cat')::bigint,
               current_setting('test.c_pers')::bigint, current_setting('test.c_rev')::bigint);
INSERT INTO private.evidencia_sesion_web_mcp
  (conexion_id, empresa_id, usuario_id, sesion_origen_id, tenia_doble_factor,
   factor_id, sesion_origen_aal2)
VALUES (current_setting('test.c_2farota')::bigint, current_setting('test.demo1')::bigint,
        current_setting('test.rrhh')::uuid, gen_random_uuid(), true,
        '22222222-2222-4222-8222-222222222222', true);

SELECT set_config('app.usuario_id', current_setting('test.rrhh'), true);
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);

-- 1. Firmas exactas y privilegio minimo: los 7 wrappers solo EXECUTE para
--    rrhh_app; los helpers compartidos sin EXECUTE para nadie de la API.
SELECT ok(
  has_function_privilege('rrhh_app', 'private.crear_empleado_mcp(bigint, text, text, uuid, bigint, bigint, bigint, text, text, text, date, jsonb)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.editar_empleado_mcp(bigint, text, text, uuid, bigint, jsonb)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.cambiar_unidad_mcp(bigint, text, text, uuid, bigint, bigint, date, text)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.cambiar_categoria_mcp(bigint, text, text, uuid, bigint, bigint, date, text)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.guardar_horario_mcp(bigint, text, text, uuid, bigint, jsonb)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.agregar_excepcion_horario_mcp(bigint, text, text, uuid, bigint, date, boolean, jsonb)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.quitar_excepcion_horario_mcp(bigint, text, text, uuid, bigint, date)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'private.crear_empleado_mcp(bigint, text, text, uuid, bigint, bigint, bigint, text, text, text, date, jsonb)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'private.guardar_horario_mcp(bigint, text, text, uuid, bigint, jsonb)', 'EXECUTE')
  AND NOT has_function_privilege('service_role', 'private.cambiar_categoria_mcp(bigint, text, text, uuid, bigint, bigint, date, text)', 'EXECUTE')
  AND NOT has_function_privilege('rrhh_app', 'private._validar_sello_escritura_mcp(text, text, uuid)', 'EXECUTE')
  AND NOT has_function_privilege('rrhh_app', 'private._reclamar_operacion_mcp(bigint, text, text, text, uuid, uuid, bigint)', 'EXECUTE')
  AND NOT has_function_privilege('rrhh_app', 'private._completar_operacion_mcp(bigint, bigint, jsonb)', 'EXECUTE'),
  'TK-89: firmas exactas de los 7 wrappers de legajo solo EXECUTE rrhh_app y helpers sin EXECUTE'
);

-- 2-3. Sello invalido (compartido por los helpers) en dos operaciones.
SELECT ok(EXISTS (
  SELECT 1 FROM private.crear_empleado_mcp(current_setting('test.c_ok')::bigint,
    'corta', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.unidad1')::bigint, current_setting('test.cat1')::bigint,
    current_setting('test.forma_pago')::bigint, '99189101', 'Alta', 'TK89',
    '2026-01-05'::date, '{"telefono":"1155551111"}'::jsonb) AS r
  WHERE r.error = 'MCP-CLAVE-IDEMPOTENCIA-INVALIDA' AND r.id IS NULL AND NOT r.repetida
    AND r.empleado_id IS NULL
), 'TK-89: crear con clave corta se rechaza por el sello');
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_horario_mcp(current_setting('test.c_ok')::bigint,
    'horario-sello-89', current_setting('test.huella1'),
    '00000000-0000-0000-0000-000000000000'::uuid,
    current_setting('test.emp_horario')::bigint,
    '{"vigenteDesde":"2026-01-05","semanasCiclo":1}'::jsonb) AS r
  WHERE r.error = 'MCP-CORRELACION-INVALIDA' AND r.id IS NULL AND NOT r.repetida
    AND r.horario_id IS NULL
), 'TK-89: guardar horario con correlacion de ceros se rechaza por el sello');
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE conexion_id = current_setting('test.c_ok')::bigint)::text,
  '0', 'TK-89: los sellos invalidos no reclamaron ninguna clave'
);

-- 4. Empresa del contexto distinta de la de la conexion: fuera de alcance.
SELECT set_config('app.empresa_id', current_setting('test.demo2'), true);
SELECT ok(EXISTS (
  SELECT 1 FROM private.crear_empleado_mcp(current_setting('test.c_ok')::bigint,
    'crear-empresa-89', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.unidad1')::bigint, current_setting('test.cat1')::bigint,
    current_setting('test.forma_pago')::bigint, '99189101', 'Alta', 'TK89',
    '2026-01-05'::date, '{}'::jsonb) AS r
  WHERE r.error = 'AUT-FUERA-DE-ALCANCE' AND r.id IS NULL AND NOT r.repetida
    AND r.empleado_id IS NULL
), 'TK-89: crear con la empresa del contexto en otra empresa se rechaza AUT-FUERA-DE-ALCANCE');
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);

-- 5. Evidencia con factor 2FA fotografiado ya inexistente: no autorizada.
SELECT ok(EXISTS (
  SELECT 1 FROM private.crear_empleado_mcp(current_setting('test.c_2farota')::bigint,
    'crear-2fa-rota-89', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.unidad1')::bigint, current_setting('test.cat1')::bigint,
    current_setting('test.forma_pago')::bigint, '99189101', 'Alta', 'TK89',
    '2026-01-05'::date, '{}'::jsonb) AS r
  WHERE r.error = 'MCP-CONEXION-NO-AUTORIZADA' AND r.id IS NULL AND NOT r.repetida
    AND r.empleado_id IS NULL
), 'TK-89: crear con la evidencia 2FA rota se rechaza MCP-CONEXION-NO-AUTORIZADA');

-- =====================================================================
-- 1. crear_empleado_mcp
-- =====================================================================
SELECT ok(EXISTS (
  SELECT 1 FROM private.crear_empleado_mcp(current_setting('test.c_cat')::bigint,
    'crear-cruzada-89', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.unidad1')::bigint, current_setting('test.cat1')::bigint,
    current_setting('test.forma_pago')::bigint, '99189101', 'Alta', 'TK89',
    '2026-01-05'::date, '{}'::jsonb) AS r
  WHERE r.error = 'AUT-SIN-PERMISO' AND r.id IS NULL AND NOT r.repetida AND r.empleado_id IS NULL
) AND NOT EXISTS (
  SELECT 1 FROM public.empleados WHERE dni = '99189101'
), 'TK-89: crear por una conexion sin personal:escribir no crea el legajo');
SELECT ok(EXISTS (
  SELECT 1 FROM private.crear_empleado_mcp(current_setting('test.c_rev')::bigint,
    'crear-revocada-89', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.unidad1')::bigint, current_setting('test.cat1')::bigint,
    current_setting('test.forma_pago')::bigint, '99189101', 'Alta', 'TK89',
    '2026-01-05'::date, '{}'::jsonb) AS r
  WHERE r.error = 'MCP-CONEXION-NO-AUTORIZADA' AND r.id IS NULL AND NOT r.repetida
    AND r.empleado_id IS NULL
), 'TK-89: crear por una conexion revocada se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.crear_empleado_mcp(current_setting('test.c_ok')::bigint,
    'crear-empleado-89', current_setting('test.huella1'), current_setting('test.corr1')::uuid,
    current_setting('test.unidad1')::bigint, current_setting('test.cat1')::bigint,
    current_setting('test.forma_pago')::bigint, '99189101', 'Alta', 'TK89',
    '2026-01-05'::date, '{"telefono":"1155551111","observaciones":"Obs TK89"}'::jsonb) AS r
  WHERE r.error IS NULL AND NOT r.repetida AND r.id IS NOT NULL AND r.id = r.empleado_id
), 'TK-89: crear un empleado por MCP devuelve id y empleado_id sin el DNI');
SELECT set_config('test.emp_creado',
  (SELECT id::text FROM public.empleados WHERE dni = '99189101'), true);
SELECT ok(EXISTS (
  SELECT 1 FROM private.crear_empleado_mcp(current_setting('test.c_ok')::bigint,
    'crear-empleado-89', current_setting('test.huella1'), current_setting('test.corr_rep')::uuid,
    current_setting('test.unidad1')::bigint, current_setting('test.cat1')::bigint,
    current_setting('test.forma_pago')::bigint, '99189101', 'Alta', 'TK89',
    '2026-01-05'::date, '{"telefono":"1155551111","observaciones":"Obs TK89"}'::jsonb) AS r
  WHERE r.error IS NULL AND r.repetida
    AND r.id = current_setting('test.emp_creado')::bigint
    AND r.empleado_id = current_setting('test.emp_creado')::bigint
) AND (SELECT count(*) FROM public.empleados WHERE dni = '99189101') = 1,
  'TK-89: repetir clave y huella al crear devuelve el legajo guardado sin duplicar');
SELECT ok(EXISTS (
  SELECT 1 FROM private.crear_empleado_mcp(current_setting('test.c_ok')::bigint,
    'crear-empleado-89', current_setting('test.huella2'), current_setting('test.corr1')::uuid,
    current_setting('test.unidad1')::bigint, current_setting('test.cat1')::bigint,
    current_setting('test.forma_pago')::bigint, '99189101', 'Otro', 'TK89',
    '2026-01-06'::date, '{}'::jsonb) AS r
  WHERE r.error = 'MCP-IDEMPOTENCIA-CONFLICTO' AND r.id IS NULL AND NOT r.repetida
    AND r.empleado_id IS NULL
) AND (SELECT count(*) FROM public.empleados WHERE dni = '99189101') = 1,
  'TK-89: la misma clave con otra huella al crear es conflicto y no ejecuta el negocio');
SAVEPOINT sp_crear;
SELECT ok(EXISTS (
  SELECT 1 FROM private.crear_empleado_mcp(current_setting('test.c_ok')::bigint,
    'crear-duplicada-89', current_setting('test.huella1'), current_setting('test.corr1')::uuid,
    current_setting('test.unidad1')::bigint, current_setting('test.cat1')::bigint,
    current_setting('test.forma_pago')::bigint, '99189101', 'Alta', 'TK89',
    '2026-01-05'::date, '{}'::jsonb) AS r
  WHERE r.error = 'EMP-DNI-DUPLICADO' AND r.id IS NULL AND NOT r.repetida AND r.empleado_id IS NULL
), 'TK-89: crear el mismo DNI con otra clave devuelve EMP-DNI-DUPLICADO del negocio');
ROLLBACK TO SAVEPOINT sp_crear;
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'crear-duplicada-89')::text,
  '0', 'TK-89: tras revertir el DNI duplicado al crear no queda la reclamacion'
);

-- =====================================================================
-- 2. editar_empleado_mcp
-- =====================================================================
SELECT ok(EXISTS (
  SELECT 1 FROM private.editar_empleado_mcp(current_setting('test.c_cat')::bigint,
    'editar-cruzada-89', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.emp_editar')::bigint,
    '{"nombres":"Cruzado","telefono":"1155550000"}'::jsonb) AS r
  WHERE r.error = 'AUT-SIN-PERMISO' AND r.id IS NULL AND NOT r.repetida AND r.empleado_id IS NULL
) AND (SELECT nombres FROM public.empleados
       WHERE id = current_setting('test.emp_editar')::bigint) = 'Editar',
  'TK-89: editar por una conexion sin personal:escribir no cambia el legajo');
SELECT ok(EXISTS (
  SELECT 1 FROM private.editar_empleado_mcp(current_setting('test.c_rev')::bigint,
    'editar-revocada-89', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.emp_editar')::bigint, '{"nombres":"Revocado"}'::jsonb) AS r
  WHERE r.error = 'MCP-CONEXION-NO-AUTORIZADA' AND r.id IS NULL AND NOT r.repetida
    AND r.empleado_id IS NULL
), 'TK-89: editar por una conexion revocada se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.editar_empleado_mcp(current_setting('test.c_ok')::bigint,
    'editar-empleado-89', current_setting('test.huella1'), current_setting('test.corr1')::uuid,
    current_setting('test.emp_editar')::bigint,
    '{"nombres":"Editado89","telefono":"1155550000"}'::jsonb) AS r
  WHERE r.error IS NULL AND NOT r.repetida
    AND r.id = current_setting('test.emp_editar')::bigint
    AND r.empleado_id = current_setting('test.emp_editar')::bigint
), 'TK-89: editar un empleado por MCP devuelve solo su id');
SELECT is(
  (SELECT nombres FROM public.empleados
   WHERE id = current_setting('test.emp_editar')::bigint),
  'Editado89', 'TK-89: la edicion por MCP quedo aplicada en el legajo'
);
SELECT ok(EXISTS (
  SELECT 1 FROM private.editar_empleado_mcp(current_setting('test.c_ok')::bigint,
    'editar-empleado-89', current_setting('test.huella1'), current_setting('test.corr_rep')::uuid,
    current_setting('test.emp_editar')::bigint,
    '{"nombres":"Editado89","telefono":"1155550000"}'::jsonb) AS r
  WHERE r.error IS NULL AND r.repetida
    AND r.id = current_setting('test.emp_editar')::bigint
    AND r.empleado_id = current_setting('test.emp_editar')::bigint
), 'TK-89: repetir clave y huella al editar devuelve el resultado guardado');
SELECT ok(EXISTS (
  SELECT 1 FROM private.editar_empleado_mcp(current_setting('test.c_ok')::bigint,
    'editar-empleado-89', current_setting('test.huella2'), current_setting('test.corr1')::uuid,
    current_setting('test.emp_editar')::bigint, '{"nombres":"Conflicto"}'::jsonb) AS r
  WHERE r.error = 'MCP-IDEMPOTENCIA-CONFLICTO' AND r.id IS NULL AND NOT r.repetida
    AND r.empleado_id IS NULL
) AND (SELECT nombres FROM public.empleados
       WHERE id = current_setting('test.emp_editar')::bigint) = 'Editado89',
  'TK-89: la misma clave con otra huella al editar es conflicto y no ejecuta el negocio');
SAVEPOINT sp_editar;
SELECT ok(EXISTS (
  SELECT 1 FROM private.editar_empleado_mcp(current_setting('test.c_ok')::bigint,
    'editar-duplicada-89', current_setting('test.huella1'), current_setting('test.corr1')::uuid,
    current_setting('test.emp_editar')::bigint, '{"dni":"99189109"}'::jsonb) AS r
  WHERE r.error = 'EMP-DNI-DUPLICADO' AND r.id IS NULL AND NOT r.repetida AND r.empleado_id IS NULL
), 'TK-89: editar al DNI de otro legajo con otra clave devuelve EMP-DNI-DUPLICADO');
ROLLBACK TO SAVEPOINT sp_editar;
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'editar-duplicada-89')::text || '/' ||
  (SELECT dni FROM public.empleados
   WHERE id = current_setting('test.emp_editar')::bigint),
  '0/99189102', 'TK-89: tras revertir la edicion duplicada no queda reclamacion y el DNI sigue'
);

-- =====================================================================
-- 3. cambiar_unidad_mcp
-- =====================================================================
SELECT ok(EXISTS (
  SELECT 1 FROM private.cambiar_unidad_mcp(current_setting('test.c_cat')::bigint,
    'unidad-cruzada-89', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.emp_unidad')::bigint, current_setting('test.unidad2')::bigint,
    '2027-02-01'::date, 'Motivo unidad TK89') AS r
  WHERE r.error = 'AUT-SIN-PERMISO' AND r.id IS NULL AND NOT r.repetida
    AND r.empleado_id IS NULL AND r.unidad_id IS NULL AND r.vigente_desde IS NULL
), 'TK-89: cambiar la unidad por una conexion sin personal:escribir se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.cambiar_unidad_mcp(current_setting('test.c_rev')::bigint,
    'unidad-revocada-89', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.emp_unidad')::bigint, current_setting('test.unidad2')::bigint,
    '2027-02-01'::date, 'Motivo unidad TK89') AS r
  WHERE r.error = 'MCP-CONEXION-NO-AUTORIZADA' AND r.id IS NULL AND NOT r.repetida
    AND r.empleado_id IS NULL AND r.unidad_id IS NULL AND r.vigente_desde IS NULL
), 'TK-89: cambiar la unidad por una conexion revocada se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.cambiar_unidad_mcp(current_setting('test.c_ok')::bigint,
    'cambiar-unidad-89', current_setting('test.huella1'), current_setting('test.corr1')::uuid,
    current_setting('test.emp_unidad')::bigint, current_setting('test.unidad2')::bigint,
    '2027-02-01'::date, 'Motivo unidad TK89') AS r
  WHERE r.error IS NULL AND NOT r.repetida AND r.id IS NOT NULL
    AND r.empleado_id = current_setting('test.emp_unidad')::bigint
    AND r.unidad_id = current_setting('test.unidad2')::bigint
    AND r.vigente_desde = '2027-02-01'::date
), 'TK-89: cambiar la unidad por MCP devuelve la asignacion vigente abierta');
SELECT set_config('test.asig_unidad',
  (SELECT id::text FROM public.empleado_unidad_negocio
   WHERE empleado_id = current_setting('test.emp_unidad')::bigint
     AND vigente_hasta IS NULL), true);
SELECT ok(EXISTS (
  SELECT 1 FROM private.cambiar_unidad_mcp(current_setting('test.c_ok')::bigint,
    'cambiar-unidad-89', current_setting('test.huella1'), current_setting('test.corr_rep')::uuid,
    current_setting('test.emp_unidad')::bigint, current_setting('test.unidad2')::bigint,
    '2027-02-01'::date, 'Motivo unidad TK89') AS r
  WHERE r.error IS NULL AND r.repetida
    AND r.id = current_setting('test.asig_unidad')::bigint
    AND r.empleado_id = current_setting('test.emp_unidad')::bigint
    AND r.unidad_id = current_setting('test.unidad2')::bigint
    AND r.vigente_desde = '2027-02-01'::date
), 'TK-89: repetir clave y huella al cambiar la unidad devuelve el resultado guardado');
SELECT ok(EXISTS (
  SELECT 1 FROM private.cambiar_unidad_mcp(current_setting('test.c_ok')::bigint,
    'cambiar-unidad-89', current_setting('test.huella2'), current_setting('test.corr1')::uuid,
    current_setting('test.emp_unidad')::bigint, current_setting('test.unidad1')::bigint,
    '2027-03-01'::date, 'Otro motivo') AS r
  WHERE r.error = 'MCP-IDEMPOTENCIA-CONFLICTO' AND r.id IS NULL AND NOT r.repetida
    AND r.empleado_id IS NULL AND r.unidad_id IS NULL AND r.vigente_desde IS NULL
) AND (SELECT unidad_negocio_id FROM public.empleado_unidad_negocio
       WHERE empleado_id = current_setting('test.emp_unidad')::bigint
         AND vigente_hasta IS NULL) = current_setting('test.unidad2')::bigint,
  'TK-89: la misma clave con otra huella al cambiar la unidad es conflicto');
SAVEPOINT sp_unidad;
SELECT ok(EXISTS (
  SELECT 1 FROM private.cambiar_unidad_mcp(current_setting('test.c_ok')::bigint,
    'unidad-duplicada-89', current_setting('test.huella1'), current_setting('test.corr1')::uuid,
    current_setting('test.emp_unidad')::bigint, current_setting('test.unidad2')::bigint,
    '2027-02-01'::date, 'Motivo unidad TK89') AS r
  WHERE r.error = 'EMP-VIGENCIA-SOLAPADA' AND r.id IS NULL AND NOT r.repetida
    AND r.empleado_id IS NULL AND r.unidad_id IS NULL AND r.vigente_desde IS NULL
), 'TK-89: repetir el cambio de unidad con otra clave devuelve EMP-VIGENCIA-SOLAPADA');
ROLLBACK TO SAVEPOINT sp_unidad;
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'unidad-duplicada-89')::text,
  '0', 'TK-89: tras revertir el cambio de unidad solapado no queda la reclamacion'
);

-- =====================================================================
-- 4. cambiar_categoria_mcp
-- =====================================================================
SELECT ok(EXISTS (
  SELECT 1 FROM private.cambiar_categoria_mcp(current_setting('test.c_pers')::bigint,
    'categoria-cruzada-89', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.emp_categoria')::bigint, current_setting('test.cat2')::bigint,
    '2027-02-01'::date, 'Motivo categoria TK89') AS r
  WHERE r.error = 'AUT-SIN-PERMISO' AND r.id IS NULL AND NOT r.repetida
    AND r.empleado_id IS NULL AND r.categoria_id IS NULL AND r.vigente_desde IS NULL
), 'TK-89: cambiar la categoria por una conexion sin categorias:administrar se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.cambiar_categoria_mcp(current_setting('test.c_rev')::bigint,
    'categoria-revocada-89', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.emp_categoria')::bigint, current_setting('test.cat2')::bigint,
    '2027-02-01'::date, 'Motivo categoria TK89') AS r
  WHERE r.error = 'MCP-CONEXION-NO-AUTORIZADA' AND r.id IS NULL AND NOT r.repetida
    AND r.empleado_id IS NULL AND r.categoria_id IS NULL AND r.vigente_desde IS NULL
), 'TK-89: cambiar la categoria por una conexion revocada se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.cambiar_categoria_mcp(current_setting('test.c_ok')::bigint,
    'cambiar-categoria-89', current_setting('test.huella1'), current_setting('test.corr1')::uuid,
    current_setting('test.emp_categoria')::bigint, current_setting('test.cat2')::bigint,
    '2027-02-01'::date, 'Motivo categoria TK89') AS r
  WHERE r.error IS NULL AND NOT r.repetida AND r.id IS NOT NULL
    AND r.empleado_id = current_setting('test.emp_categoria')::bigint
    AND r.categoria_id = current_setting('test.cat2')::bigint
    AND r.vigente_desde = '2027-02-01'::date
), 'TK-89: cambiar la categoria por MCP devuelve la asignacion vigente abierta');
SELECT set_config('test.asig_categoria',
  (SELECT id::text FROM public.empleado_categorias
   WHERE empleado_id = current_setting('test.emp_categoria')::bigint
     AND vigente_hasta IS NULL), true);
SELECT ok(EXISTS (
  SELECT 1 FROM private.cambiar_categoria_mcp(current_setting('test.c_ok')::bigint,
    'cambiar-categoria-89', current_setting('test.huella1'), current_setting('test.corr_rep')::uuid,
    current_setting('test.emp_categoria')::bigint, current_setting('test.cat2')::bigint,
    '2027-02-01'::date, 'Motivo categoria TK89') AS r
  WHERE r.error IS NULL AND r.repetida
    AND r.id = current_setting('test.asig_categoria')::bigint
    AND r.empleado_id = current_setting('test.emp_categoria')::bigint
    AND r.categoria_id = current_setting('test.cat2')::bigint
    AND r.vigente_desde = '2027-02-01'::date
), 'TK-89: repetir clave y huella al cambiar la categoria devuelve el resultado guardado');
SELECT ok(EXISTS (
  SELECT 1 FROM private.cambiar_categoria_mcp(current_setting('test.c_ok')::bigint,
    'cambiar-categoria-89', current_setting('test.huella2'), current_setting('test.corr1')::uuid,
    current_setting('test.emp_categoria')::bigint, current_setting('test.cat1')::bigint,
    '2027-03-01'::date, 'Otro motivo') AS r
  WHERE r.error = 'MCP-IDEMPOTENCIA-CONFLICTO' AND r.id IS NULL AND NOT r.repetida
    AND r.empleado_id IS NULL AND r.categoria_id IS NULL AND r.vigente_desde IS NULL
) AND (SELECT categoria_id FROM public.empleado_categorias
       WHERE empleado_id = current_setting('test.emp_categoria')::bigint
         AND vigente_hasta IS NULL) = current_setting('test.cat2')::bigint,
  'TK-89: la misma clave con otra huella al cambiar la categoria es conflicto');
SAVEPOINT sp_categoria;
SELECT ok(EXISTS (
  SELECT 1 FROM private.cambiar_categoria_mcp(current_setting('test.c_ok')::bigint,
    'categoria-duplicada-89', current_setting('test.huella1'), current_setting('test.corr1')::uuid,
    current_setting('test.emp_categoria')::bigint, current_setting('test.cat2')::bigint,
    '2027-02-01'::date, 'Motivo categoria TK89') AS r
  WHERE r.error = 'EMP-VIGENCIA-SOLAPADA' AND r.id IS NULL AND NOT r.repetida
    AND r.empleado_id IS NULL AND r.categoria_id IS NULL AND r.vigente_desde IS NULL
), 'TK-89: repetir el cambio de categoria con otra clave devuelve EMP-VIGENCIA-SOLAPADA');
ROLLBACK TO SAVEPOINT sp_categoria;
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'categoria-duplicada-89')::text,
  '0', 'TK-89: tras revertir el cambio de categoria solapado no queda la reclamacion'
);

-- =====================================================================
-- 5. guardar_horario_mcp
-- =====================================================================
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_horario_mcp(current_setting('test.c_cat')::bigint,
    'horario-cruzada-89', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.emp_horario')::bigint,
    '{"vigenteDesde":"2026-01-05","semanasCiclo":2,"reglasSemanales":[],"reglasMensuales":[],"excepciones":[]}'::jsonb) AS r
  WHERE r.error = 'AUT-SIN-PERMISO' AND r.id IS NULL AND NOT r.repetida
    AND r.horario_id IS NULL AND r.empleado_id IS NULL AND r.vigente_desde IS NULL
    AND r.semanas_ciclo IS NULL
), 'TK-89: guardar el horario por una conexion sin personal:escribir se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_horario_mcp(current_setting('test.c_rev')::bigint,
    'horario-revocada-89', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.emp_horario')::bigint,
    '{"vigenteDesde":"2026-01-05","semanasCiclo":2,"reglasSemanales":[],"reglasMensuales":[],"excepciones":[]}'::jsonb) AS r
  WHERE r.error = 'MCP-CONEXION-NO-AUTORIZADA' AND r.id IS NULL AND NOT r.repetida
    AND r.horario_id IS NULL AND r.empleado_id IS NULL AND r.vigente_desde IS NULL
    AND r.semanas_ciclo IS NULL
), 'TK-89: guardar el horario por una conexion revocada se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_horario_mcp(current_setting('test.c_ok')::bigint,
    'guardar-horario-89', current_setting('test.huella1'), current_setting('test.corr1')::uuid,
    current_setting('test.emp_horario')::bigint,
    '{"vigenteDesde":"2026-01-05","semanasCiclo":2,"reglasSemanales":[{"diaSemana":1,"semanaCiclo":1,"tramos":[{"desde":540,"hasta":720}]}],"reglasMensuales":[],"excepciones":[]}'::jsonb) AS r
  WHERE r.error IS NULL AND NOT r.repetida AND r.id IS NOT NULL AND r.id = r.horario_id
    AND r.empleado_id = current_setting('test.emp_horario')::bigint
    AND r.vigente_desde = '2026-01-05'::date AND r.semanas_ciclo = 2
), 'TK-89: guardar un horario por MCP devuelve la vigencia abierta resultante');
SELECT set_config('test.horario1',
  (SELECT id::text FROM public.empleado_horarios
   WHERE empleado_id = current_setting('test.emp_horario')::bigint
     AND vigente_hasta IS NULL), true);
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_horario_mcp(current_setting('test.c_ok')::bigint,
    'guardar-horario-89', current_setting('test.huella1'), current_setting('test.corr_rep')::uuid,
    current_setting('test.emp_horario')::bigint,
    '{"vigenteDesde":"2026-01-05","semanasCiclo":2,"reglasSemanales":[{"diaSemana":1,"semanaCiclo":1,"tramos":[{"desde":540,"hasta":720}]}],"reglasMensuales":[],"excepciones":[]}'::jsonb) AS r
  WHERE r.error IS NULL AND r.repetida
    AND r.id = current_setting('test.horario1')::bigint
    AND r.horario_id = current_setting('test.horario1')::bigint
    AND r.empleado_id = current_setting('test.emp_horario')::bigint
    AND r.vigente_desde = '2026-01-05'::date AND r.semanas_ciclo = 2
), 'TK-89: repetir clave y huella al guardar el horario devuelve el resultado guardado');
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_horario_mcp(current_setting('test.c_ok')::bigint,
    'guardar-horario-89', current_setting('test.huella2'), current_setting('test.corr1')::uuid,
    current_setting('test.emp_horario')::bigint,
    '{"vigenteDesde":"2027-01-04","semanasCiclo":1,"reglasSemanales":[],"reglasMensuales":[],"excepciones":[]}'::jsonb) AS r
  WHERE r.error = 'MCP-IDEMPOTENCIA-CONFLICTO' AND r.id IS NULL AND NOT r.repetida
    AND r.horario_id IS NULL AND r.empleado_id IS NULL AND r.vigente_desde IS NULL
    AND r.semanas_ciclo IS NULL
), 'TK-89: la misma clave con otra huella al guardar el horario es conflicto');
SAVEPOINT sp_horario;
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_horario_mcp(current_setting('test.c_ok')::bigint,
    'horario-duplicada-89', current_setting('test.huella1'), current_setting('test.corr1')::uuid,
    current_setting('test.emp_horario')::bigint,
    '{"vigenteDesde":"2026-01-05","semanasCiclo":2,"reglasSemanales":[],"reglasMensuales":[],"excepciones":[]}'::jsonb) AS r
  WHERE r.error = 'HOR-VIGENCIA-SOLAPADA' AND r.id IS NULL AND NOT r.repetida
    AND r.horario_id IS NULL AND r.empleado_id IS NULL AND r.vigente_desde IS NULL
    AND r.semanas_ciclo IS NULL
), 'TK-89: guardar el mismo horario con otra clave devuelve HOR-VIGENCIA-SOLAPADA');
ROLLBACK TO SAVEPOINT sp_horario;
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'horario-duplicada-89')::text,
  '0', 'TK-89: tras revertir el horario solapado no queda la reclamacion'
);

-- =====================================================================
-- 6. agregar_excepcion_horario_mcp
-- =====================================================================
SELECT ok(EXISTS (
  SELECT 1 FROM private.agregar_excepcion_horario_mcp(current_setting('test.c_cat')::bigint,
    'excepcion-cruzada-89', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.emp_horario')::bigint, '2026-01-06'::date, true, '[]'::jsonb) AS r
  WHERE r.error = 'AUT-SIN-PERMISO' AND r.id IS NULL AND NOT r.repetida
    AND r.excepcion_id IS NULL AND r.horario_id IS NULL AND r.empleado_id IS NULL
    AND r.fecha IS NULL
), 'TK-89: agregar la excepcion por una conexion sin personal:escribir se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.agregar_excepcion_horario_mcp(current_setting('test.c_rev')::bigint,
    'excepcion-revocada-89', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.emp_horario')::bigint, '2026-01-06'::date, true, '[]'::jsonb) AS r
  WHERE r.error = 'MCP-CONEXION-NO-AUTORIZADA' AND r.id IS NULL AND NOT r.repetida
    AND r.excepcion_id IS NULL AND r.horario_id IS NULL AND r.empleado_id IS NULL
    AND r.fecha IS NULL
), 'TK-89: agregar la excepcion por una conexion revocada se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.agregar_excepcion_horario_mcp(current_setting('test.c_ok')::bigint,
    'agregar-excepcion-89', current_setting('test.huella1'), current_setting('test.corr1')::uuid,
    current_setting('test.emp_horario')::bigint, '2026-01-06'::date, true, '[]'::jsonb) AS r
  WHERE r.error IS NULL AND NOT r.repetida AND r.id IS NOT NULL AND r.id = r.excepcion_id
    AND r.horario_id = current_setting('test.horario1')::bigint
    AND r.empleado_id = current_setting('test.emp_horario')::bigint
    AND r.fecha = '2026-01-06'::date
), 'TK-89: agregar una excepcion de horario por MCP devuelve la excepcion de la vigencia abierta');
SELECT set_config('test.excepcion1',
  (SELECT id::text FROM public.empleado_horario_excepciones
   WHERE horario_id = current_setting('test.horario1')::bigint
     AND fecha = '2026-01-06'), true);
SELECT ok(EXISTS (
  SELECT 1 FROM private.agregar_excepcion_horario_mcp(current_setting('test.c_ok')::bigint,
    'agregar-excepcion-89', current_setting('test.huella1'), current_setting('test.corr_rep')::uuid,
    current_setting('test.emp_horario')::bigint, '2026-01-06'::date, true, '[]'::jsonb) AS r
  WHERE r.error IS NULL AND r.repetida
    AND r.id = current_setting('test.excepcion1')::bigint
    AND r.excepcion_id = current_setting('test.excepcion1')::bigint
    AND r.horario_id = current_setting('test.horario1')::bigint
    AND r.empleado_id = current_setting('test.emp_horario')::bigint
    AND r.fecha = '2026-01-06'::date
), 'TK-89: repetir clave y huella al agregar la excepcion devuelve el resultado guardado');
SELECT ok(EXISTS (
  SELECT 1 FROM private.agregar_excepcion_horario_mcp(current_setting('test.c_ok')::bigint,
    'agregar-excepcion-89', current_setting('test.huella2'), current_setting('test.corr1')::uuid,
    current_setting('test.emp_horario')::bigint, '2026-01-06'::date, false,
    '[{"desde":480,"hasta":780}]'::jsonb) AS r
  WHERE r.error = 'MCP-IDEMPOTENCIA-CONFLICTO' AND r.id IS NULL AND NOT r.repetida
    AND r.excepcion_id IS NULL AND r.horario_id IS NULL AND r.empleado_id IS NULL
    AND r.fecha IS NULL
) AND (SELECT sin_jornada FROM public.empleado_horario_excepciones
       WHERE id = current_setting('test.excepcion1')::bigint),
  'TK-89: la misma clave con otra huella al agregar la excepcion es conflicto y no la reemplaza');
SAVEPOINT sp_excepcion;
SELECT ok(EXISTS (
  SELECT 1 FROM private.agregar_excepcion_horario_mcp(current_setting('test.c_ok')::bigint,
    'excepcion-invalida-89', current_setting('test.huella1'), current_setting('test.corr1')::uuid,
    current_setting('test.emp_horario')::bigint, '2026-01-04'::date, true, '[]'::jsonb) AS r
  WHERE r.error = 'HOR-EXCEPCION-INVALIDA' AND r.id IS NULL AND NOT r.repetida
    AND r.excepcion_id IS NULL AND r.horario_id IS NULL AND r.empleado_id IS NULL
    AND r.fecha IS NULL
), 'TK-89: agregar una excepcion fuera de la vigencia con otra clave devuelve HOR-EXCEPCION-INVALIDA');
ROLLBACK TO SAVEPOINT sp_excepcion;
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'excepcion-invalida-89')::text,
  '0', 'TK-89: tras revertir la excepcion invalida no queda la reclamacion'
);

-- =====================================================================
-- 7. quitar_excepcion_horario_mcp
-- =====================================================================
SELECT ok(EXISTS (
  SELECT 1 FROM private.quitar_excepcion_horario_mcp(current_setting('test.c_cat')::bigint,
    'quitar-cruzada-89', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.emp_horario')::bigint, '2026-01-06'::date) AS r
  WHERE r.error = 'AUT-SIN-PERMISO' AND r.id IS NULL AND NOT r.repetida
    AND r.excepcion_id IS NULL AND r.empleado_id IS NULL AND r.fecha IS NULL
    AND NOT r.eliminada
) AND EXISTS (
  SELECT 1 FROM public.empleado_horario_excepciones
  WHERE id = current_setting('test.excepcion1')::bigint
), 'TK-89: quitar la excepcion por una conexion sin personal:escribir no la elimina');
SELECT ok(EXISTS (
  SELECT 1 FROM private.quitar_excepcion_horario_mcp(current_setting('test.c_rev')::bigint,
    'quitar-revocada-89', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.emp_horario')::bigint, '2026-01-06'::date) AS r
  WHERE r.error = 'MCP-CONEXION-NO-AUTORIZADA' AND r.id IS NULL AND NOT r.repetida
    AND r.excepcion_id IS NULL AND r.empleado_id IS NULL AND r.fecha IS NULL
    AND NOT r.eliminada
), 'TK-89: quitar la excepcion por una conexion revocada se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.quitar_excepcion_horario_mcp(current_setting('test.c_ok')::bigint,
    'quitar-excepcion-89', current_setting('test.huella1'), current_setting('test.corr1')::uuid,
    current_setting('test.emp_horario')::bigint, '2026-01-06'::date) AS r
  WHERE r.error IS NULL AND NOT r.repetida AND r.eliminada
    AND r.id = current_setting('test.excepcion1')::bigint
    AND r.excepcion_id = current_setting('test.excepcion1')::bigint
    AND r.empleado_id = current_setting('test.emp_horario')::bigint
    AND r.fecha = '2026-01-06'::date
), 'TK-89: quitar una excepcion por MCP devuelve el snapshot previo con eliminada=true');
SELECT is(
  (SELECT count(*) FROM public.empleado_horario_excepciones
   WHERE id = current_setting('test.excepcion1')::bigint)::text,
  '0', 'TK-89: la excepcion quitada por MCP ya no existe'
);
SELECT ok(EXISTS (
  SELECT 1 FROM private.quitar_excepcion_horario_mcp(current_setting('test.c_ok')::bigint,
    'quitar-excepcion-89', current_setting('test.huella1'), current_setting('test.corr_rep')::uuid,
    current_setting('test.emp_horario')::bigint, '2026-01-06'::date) AS r
  WHERE r.error IS NULL AND r.repetida AND r.eliminada
    AND r.id = current_setting('test.excepcion1')::bigint
    AND r.excepcion_id = current_setting('test.excepcion1')::bigint
    AND r.empleado_id = current_setting('test.emp_horario')::bigint
    AND r.fecha = '2026-01-06'::date
), 'TK-89: repetir clave y huella al quitar la excepcion devuelve el snapshot guardado');
SELECT ok(EXISTS (
  SELECT 1 FROM private.quitar_excepcion_horario_mcp(current_setting('test.c_ok')::bigint,
    'quitar-excepcion-89', current_setting('test.huella2'), current_setting('test.corr1')::uuid,
    current_setting('test.emp_horario')::bigint, '2026-01-06'::date) AS r
  WHERE r.error = 'MCP-IDEMPOTENCIA-CONFLICTO' AND r.id IS NULL AND NOT r.repetida
    AND r.excepcion_id IS NULL AND r.empleado_id IS NULL AND r.fecha IS NULL
    AND NOT r.eliminada
), 'TK-89: la misma clave con otra huella al quitar la excepcion es conflicto');
SAVEPOINT sp_quitar;
SELECT ok(EXISTS (
  SELECT 1 FROM private.quitar_excepcion_horario_mcp(current_setting('test.c_ok')::bigint,
    'quitar-otra-vez-89', current_setting('test.huella1'), current_setting('test.corr1')::uuid,
    current_setting('test.emp_horario')::bigint, '2026-01-06'::date) AS r
  WHERE r.error = 'HOR-EXCEPCION-INEXISTENTE' AND r.id IS NULL AND NOT r.repetida
    AND r.excepcion_id IS NULL AND r.empleado_id IS NULL AND r.fecha IS NULL
    AND NOT r.eliminada
), 'TK-89: quitar con otra clave una excepcion ya quitada devuelve HOR-EXCEPCION-INEXISTENTE');
ROLLBACK TO SAVEPOINT sp_quitar;
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'quitar-otra-vez-89')::text,
  '0', 'TK-89: tras revertir quitar dos veces no queda la reclamacion'
);

-- Auditoria OK y REPETIDA de las siete operaciones en la conexion completa.
SELECT ok(
  EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP' AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'crear_empleado' AND a.datos_nuevos->>'resultado' = 'OK')
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP' AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'crear_empleado' AND a.datos_nuevos->>'resultado' = 'REPETIDA')
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP' AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'editar_empleado' AND a.datos_nuevos->>'resultado' = 'OK')
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP' AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'editar_empleado' AND a.datos_nuevos->>'resultado' = 'REPETIDA')
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP' AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'cambiar_unidad' AND a.datos_nuevos->>'resultado' = 'OK')
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP' AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'cambiar_unidad' AND a.datos_nuevos->>'resultado' = 'REPETIDA')
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP' AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'cambiar_categoria' AND a.datos_nuevos->>'resultado' = 'OK')
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP' AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'cambiar_categoria' AND a.datos_nuevos->>'resultado' = 'REPETIDA')
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP' AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'guardar_horario' AND a.datos_nuevos->>'resultado' = 'OK')
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP' AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'guardar_horario' AND a.datos_nuevos->>'resultado' = 'REPETIDA')
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP' AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'agregar_excepcion_horario' AND a.datos_nuevos->>'resultado' = 'OK')
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP' AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'agregar_excepcion_horario' AND a.datos_nuevos->>'resultado' = 'REPETIDA')
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP' AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'quitar_excepcion_horario' AND a.datos_nuevos->>'resultado' = 'OK')
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP' AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'quitar_excepcion_horario' AND a.datos_nuevos->>'resultado' = 'REPETIDA'),
  'TK-89: las siete operaciones de legajo quedan auditadas OK y REPETIDA en la misma transaccion'
);
-- El resultado guardado nunca lleva datos sensibles del legajo ni motivos.
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE conexion_id = current_setting('test.c_ok')::bigint
     AND (resultado ?| ARRAY['dni', 'nombres', 'apellido', 'cuit_cuil', 'cbu',
                              'alias_bancario', 'telefono', 'email', 'calle',
                              'numero', 'localidad', 'provincia', 'observaciones',
                              'motivo', 'fecha_nacimiento']
          OR resultado::text LIKE '%99189101%'
          OR resultado::text LIKE '%1155551111%'
          OR resultado::text LIKE '%1155550000%'))::text,
  '0', 'TK-89: ningun resultado guardado contiene DNI, contacto, motivo ni observaciones'
);
-- Las conexiones cruzadas, revocada y 2FA rota nunca reclamaron una clave.
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE conexion_id IN (current_setting('test.c_cat')::bigint,
                         current_setting('test.c_pers')::bigint,
                         current_setting('test.c_rev')::bigint,
                         current_setting('test.c_2farota')::bigint))::text,
  '0', 'TK-89: permiso, revocacion, empresa y 2FA se exigen antes de reclamar la clave'
);

SELECT * FROM finish();
ROLLBACK;
