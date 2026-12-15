BEGIN;
SELECT plan(56);

-- TK-89: escrituras MCP acotadas (corregir/eliminar calendario, carga de
-- horas, horas adicionales, registrar falta, revisar justificacion y
-- cancelar vacaciones). Cada wrapper valida el sello, exige la puerta de
-- escritura con su permiso, reclama la clave ANTES del negocio y audita
-- OK/REPETIDA en la misma transaccion; si el negocio devuelve un codigo,
-- el llamador revierte todo (aca se simula con SAVEPOINT). Un replay con
-- la misma huella devuelve el resultado guardado sin re-ejecutar el
-- negocio; otra huella es conflicto. Permisos cruzados: una conexion con
-- los demas permisos pero no el de la operacion no pasa la puerta, y una
-- revocada tampoco, sin reclamar clave ni ejecutar el negocio.

SELECT set_config('test.demo1',
  (SELECT id::text FROM public.empresas WHERE nombre = 'RRHH Demo S.A.'), true);
SELECT set_config('test.rrhh', '00000000-0000-4000-8000-000000000102', true);
SELECT set_config('test.huella1', repeat('ab', 32), true);
SELECT set_config('test.huella2', repeat('cd', 32), true);
SELECT set_config('test.corr1', 'd89d89d8-8989-4898-8898-898989898989', true);
SELECT set_config('test.corr_rep', 'd89d89d8-8989-4898-8898-898989898990', true);
SELECT set_config('test.corr_inv', 'd89d89d8-8989-4898-8898-898989898991', true);

-- Fixture: unidad y legajos de la empresa demo para los negocios.
INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre)
VALUES (current_setting('test.demo1')::bigint, 'TK89U', 'Unidad TK89');
SELECT set_config('test.unidad',
  (SELECT id::text FROM public.unidades_negocio WHERE codigo = 'TK89U'), true);
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT '99189001', 'Carga', 'TK89', '2020-01-01', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.demo1')::bigint LIMIT 1;
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT '99189002', 'Falta', 'TK89', '2020-01-01', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.demo1')::bigint LIMIT 1;
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT '99189003', 'Revision', 'TK89', '2020-01-01', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.demo1')::bigint LIMIT 1;
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT '99189004', 'Pagada', 'TK89', '2020-01-01', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.demo1')::bigint LIMIT 1;
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT '99189005', 'Vacaciones', 'TK89', '2020-01-01', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.demo1')::bigint LIMIT 1;
SELECT set_config('test.emp_carga',
  (SELECT id::text FROM public.empleados WHERE dni = '99189001'), true);
SELECT set_config('test.emp_falta',
  (SELECT id::text FROM public.empleados WHERE dni = '99189002'), true);
SELECT set_config('test.emp_revision',
  (SELECT id::text FROM public.empleados WHERE dni = '99189003'), true);
SELECT set_config('test.emp_pagada',
  (SELECT id::text FROM public.empleados WHERE dni = '99189004'), true);
SELECT set_config('test.emp_vac',
  (SELECT id::text FROM public.empleados WHERE dni = '99189005'), true);
INSERT INTO public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
VALUES (current_setting('test.emp_carga')::bigint,
        current_setting('test.unidad')::bigint, '2020-01-01');
SELECT set_config('test.tipo_falta',
  (SELECT id::text FROM public.tipos_falta
   WHERE empresa_id = current_setting('test.demo1')::bigint AND activo
   ORDER BY id LIMIT 1), true);

-- Fixture: dias de calendario a corregir y a eliminar (sin confirmaciones).
INSERT INTO public.calendario_empresa (empresa_id, fecha, nombre, tipo)
VALUES (current_setting('test.demo1')::bigint, '2027-04-10', 'Nombre original', 'FERIADO_NACIONAL'),
       (current_setting('test.demo1')::bigint, '2027-04-11', 'Dia a eliminar', 'DIA_NO_LABORABLE');
SELECT set_config('test.cal_corregir',
  (SELECT id::text FROM public.calendario_empresa
   WHERE empresa_id = current_setting('test.demo1')::bigint AND fecha = '2027-04-10'), true);
SELECT set_config('test.cal_eliminar',
  (SELECT id::text FROM public.calendario_empresa
   WHERE empresa_id = current_setting('test.demo1')::bigint AND fecha = '2027-04-11'), true);

-- Fixture: faltas pendientes de revision, una en periodo pagado.
INSERT INTO public.faltas (empleado_id, tipo_falta_id, fecha_desde, fecha_hasta,
  estado_justificacion, justificacion, descuenta_sueldo, exige_certificado)
SELECT current_setting('test.emp_revision')::bigint, t.id, '2020-02-06', '2020-02-07',
       'PENDIENTE_REVISION', 'Certificado presentado', t.descuenta_sueldo, t.exige_certificado
FROM public.tipos_falta AS t WHERE t.id = current_setting('test.tipo_falta')::bigint;
SELECT set_config('test.falta_revision',
  (SELECT id::text FROM public.faltas
   WHERE empleado_id = current_setting('test.emp_revision')::bigint
     AND fecha_desde = '2020-02-06'), true);
INSERT INTO public.periodos_liquidacion (empresa_id, anio, mes, fecha_desde, fecha_hasta)
VALUES (current_setting('test.demo1')::bigint, 2020, 1, '2020-01-01', '2020-01-31');
INSERT INTO public.planillas (periodo_id, estado, pagada_en)
SELECT id, 'PAGADA', '2020-02-10' FROM public.periodos_liquidacion
WHERE empresa_id = current_setting('test.demo1')::bigint AND anio = 2020 AND mes = 1;
INSERT INTO public.faltas (empleado_id, tipo_falta_id, fecha_desde, fecha_hasta,
  estado_justificacion, justificacion, descuenta_sueldo, exige_certificado)
SELECT current_setting('test.emp_pagada')::bigint, t.id, '2020-01-20', '2020-01-21',
       'PENDIENTE_REVISION', 'Justificacion presentada', t.descuenta_sueldo, t.exige_certificado
FROM public.tipos_falta AS t WHERE t.id = current_setting('test.tipo_falta')::bigint;
SELECT set_config('test.falta_pagada',
  (SELECT id::text FROM public.faltas
   WHERE empleado_id = current_setting('test.emp_pagada')::bigint
     AND fecha_desde = '2020-01-20'), true);

-- Fixture: solicitud de vacaciones a cancelar.
INSERT INTO public.solicitudes_vacaciones (empleado_id, anio_periodo, fecha_desde, fecha_hasta, dias, estado)
VALUES (current_setting('test.emp_vac')::bigint, 2027, '2027-01-04', '2027-01-08', 5, 'SOLICITADA');
SELECT set_config('test.sol_vac',
  (SELECT id::text FROM public.solicitudes_vacaciones
   WHERE empleado_id = current_setting('test.emp_vac')::bigint
     AND fecha_desde = '2027-01-04'), true);

-- Conexiones: completa, dos parciales cruzadas y una revocada.
INSERT INTO private.conexiones_mcp
  (empresa_id, usuario_id, integracion, nombre, tipo, estado, puede_conectar,
   permite_escritura, huella_clave, expira_en, revocado_en)
VALUES
  (current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
   'script', 'Completa TK89', 'CLAVE', 'ACTIVA', true, true,
   repeat('a', 64), statement_timestamp() + interval '1 day', NULL),
  (current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
   'script', 'Solo feriados y horas TK89', 'CLAVE', 'ACTIVA', true, true,
   repeat('b', 64), statement_timestamp() + interval '1 day', NULL),
  (current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
   'script', 'Solo faltas y vacaciones TK89', 'CLAVE', 'ACTIVA', true, true,
   repeat('c', 64), statement_timestamp() + interval '1 day', NULL),
  (current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
   'script', 'Revocada TK89', 'CLAVE', 'REVOCADA', true, true,
   repeat('f', 64), statement_timestamp() + interval '1 day', statement_timestamp());
SELECT set_config('test.c_ok',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('a', 64)), true);
SELECT set_config('test.c_fh',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('b', 64)), true);
SELECT set_config('test.c_fv',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('c', 64)), true);
SELECT set_config('test.c_rev',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('f', 64)), true);

INSERT INTO private.conexion_mcp_permisos (conexion_id, permiso_id)
SELECT v.conexion, p.id
FROM (VALUES
  (current_setting('test.c_ok')::bigint, 'feriados:administrar'),
  (current_setting('test.c_ok')::bigint, 'horas:cargar'),
  (current_setting('test.c_ok')::bigint, 'faltas:registrar'),
  (current_setting('test.c_ok')::bigint, 'faltas:revisar'),
  (current_setting('test.c_ok')::bigint, 'vacaciones:solicitar'),
  (current_setting('test.c_fh')::bigint, 'feriados:administrar'),
  (current_setting('test.c_fh')::bigint, 'horas:cargar'),
  (current_setting('test.c_fv')::bigint, 'faltas:registrar'),
  (current_setting('test.c_fv')::bigint, 'faltas:revisar'),
  (current_setting('test.c_fv')::bigint, 'vacaciones:solicitar'),
  (current_setting('test.c_rev')::bigint, 'feriados:administrar'),
  (current_setting('test.c_rev')::bigint, 'horas:cargar'),
  (current_setting('test.c_rev')::bigint, 'faltas:registrar'),
  (current_setting('test.c_rev')::bigint, 'faltas:revisar'),
  (current_setting('test.c_rev')::bigint, 'vacaciones:solicitar')
) AS v(conexion, codigo)
JOIN public.permisos AS p ON p.codigo = v.codigo;

INSERT INTO private.evidencia_sesion_web_mcp
  (conexion_id, empresa_id, usuario_id, sesion_origen_id, tenia_doble_factor,
   factor_id, sesion_origen_aal2)
SELECT c.id, current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
       gen_random_uuid(), false, NULL, false
FROM private.conexiones_mcp AS c
WHERE c.id IN (current_setting('test.c_ok')::bigint, current_setting('test.c_fh')::bigint,
               current_setting('test.c_fv')::bigint, current_setting('test.c_rev')::bigint);

SELECT set_config('app.usuario_id', current_setting('test.rrhh'), true);
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);

-- 1. Firmas exactas y privilegio minimo: los 7 wrappers solo EXECUTE para
--    rrhh_app; los helpers privados sin EXECUTE para nadie de la API.
SELECT ok(
  has_function_privilege('rrhh_app', 'private.corregir_dia_calendario_mcp(bigint, text, text, uuid, bigint, text, public.calendario_tipo, boolean)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.eliminar_dia_calendario_mcp(bigint, text, text, uuid, bigint)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.guardar_carga_horas_mcp(bigint, text, text, uuid, bigint, integer, integer, numeric, text)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.guardar_horas_adicionales_mcp(bigint, text, text, uuid, bigint, date, text, smallint, smallint, smallint, text)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.registrar_falta_mcp(bigint, text, text, uuid, bigint, bigint, date, date)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.revisar_justificacion_mcp(bigint, text, text, uuid, bigint, boolean, text)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.cancelar_solicitud_vacaciones_mcp(bigint, text, text, uuid, bigint, text)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'private.corregir_dia_calendario_mcp(bigint, text, text, uuid, bigint, text, public.calendario_tipo, boolean)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'private.guardar_carga_horas_mcp(bigint, text, text, uuid, bigint, integer, integer, numeric, text)', 'EXECUTE')
  AND NOT has_function_privilege('service_role', 'private.registrar_falta_mcp(bigint, text, text, uuid, bigint, bigint, date, date)', 'EXECUTE')
  AND NOT has_function_privilege('rrhh_app', 'private._validar_sello_escritura_mcp(text, text, uuid)', 'EXECUTE')
  AND NOT has_function_privilege('rrhh_app', 'private._reclamar_operacion_mcp(bigint, text, text, text, uuid, uuid, bigint)', 'EXECUTE')
  AND NOT has_function_privilege('rrhh_app', 'private._completar_operacion_mcp(bigint, bigint, jsonb)', 'EXECUTE'),
  'TK-89: firmas exactas de los 7 wrappers solo EXECUTE rrhh_app y helpers sin EXECUTE'
);

-- 2-3. Sello invalido (compartido por los helpers) en dos operaciones.
SELECT ok(EXISTS (
  SELECT 1 FROM private.corregir_dia_calendario_mcp(current_setting('test.c_ok')::bigint,
    'corta', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.cal_corregir')::bigint, 'Nombre nuevo', 'DIA_NO_LABORABLE'::public.calendario_tipo, false) AS r
  WHERE r.error = 'MCP-CLAVE-IDEMPOTENCIA-INVALIDA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: corregir con clave corta se rechaza por el sello');
SELECT ok(EXISTS (
  SELECT 1 FROM private.cancelar_solicitud_vacaciones_mcp(current_setting('test.c_ok')::bigint,
    'cancelar-vac-89', current_setting('test.huella1'),
    '00000000-0000-0000-0000-000000000000'::uuid,
    current_setting('test.sol_vac')::bigint, 'Cambio de planes') AS r
  WHERE r.error = 'MCP-CORRELACION-INVALIDA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: cancelar con correlacion de ceros se rechaza por el sello');
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE conexion_id IN (current_setting('test.c_ok')::bigint, current_setting('test.c_fh')::bigint,
                         current_setting('test.c_fv')::bigint, current_setting('test.c_rev')::bigint))::text,
  '0', 'TK-89: los sellos invalidos no reclamaron ninguna clave'
);

-- =====================================================================
-- 1. corregir_dia_calendario_mcp
-- =====================================================================
SELECT ok(EXISTS (
  SELECT 1 FROM private.corregir_dia_calendario_mcp(current_setting('test.c_fv')::bigint,
    'corregir-cruzada-89', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.cal_corregir')::bigint, 'Nombre cruzado', 'DIA_NO_LABORABLE'::public.calendario_tipo, false) AS r
  WHERE r.error = 'AUT-SIN-PERMISO' AND r.id IS NULL AND NOT r.repetida
) AND (SELECT nombre FROM public.calendario_empresa
       WHERE id = current_setting('test.cal_corregir')::bigint) = 'Nombre original',
  'TK-89: corregir por una conexion sin feriados:administrar no cambia el dia');
SELECT ok(EXISTS (
  SELECT 1 FROM private.corregir_dia_calendario_mcp(current_setting('test.c_rev')::bigint,
    'corregir-revocada-89', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.cal_corregir')::bigint, 'Nombre revocado', 'DIA_NO_LABORABLE'::public.calendario_tipo, false) AS r
  WHERE r.error = 'MCP-CONEXION-NO-AUTORIZADA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: corregir por una conexion revocada se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.corregir_dia_calendario_mcp(current_setting('test.c_ok')::bigint,
    'corregir-dia-89', current_setting('test.huella1'), current_setting('test.corr1')::uuid,
    current_setting('test.cal_corregir')::bigint, 'Nombre corregido', 'DIA_NO_LABORABLE'::public.calendario_tipo, false) AS r
  WHERE r.error IS NULL AND NOT r.repetida AND r.id = current_setting('test.cal_corregir')::bigint
    AND r.fecha = '2027-04-10'::date AND r.nombre = 'Nombre corregido' AND r.tipo = 'DIA_NO_LABORABLE'
), 'TK-89: corregir un dia por MCP devuelve el dia corregido');
SELECT ok(EXISTS (
  SELECT 1 FROM private.corregir_dia_calendario_mcp(current_setting('test.c_ok')::bigint,
    'corregir-dia-89', current_setting('test.huella1'), current_setting('test.corr_rep')::uuid,
    current_setting('test.cal_corregir')::bigint, 'Nombre corregido', 'DIA_NO_LABORABLE'::public.calendario_tipo, false) AS r
  WHERE r.error IS NULL AND r.repetida AND r.id = current_setting('test.cal_corregir')::bigint
    AND r.fecha = '2027-04-10'::date AND r.nombre = 'Nombre corregido' AND r.tipo = 'DIA_NO_LABORABLE'
), 'TK-89: repetir clave y huella al corregir devuelve el resultado guardado');
SELECT ok(EXISTS (
  SELECT 1 FROM private.corregir_dia_calendario_mcp(current_setting('test.c_ok')::bigint,
    'corregir-dia-89', current_setting('test.huella2'), current_setting('test.corr1')::uuid,
    current_setting('test.cal_corregir')::bigint, 'Nombre en conflicto', 'FERIADO_NACIONAL'::public.calendario_tipo, false) AS r
  WHERE r.error = 'MCP-IDEMPOTENCIA-CONFLICTO' AND r.id IS NULL AND NOT r.repetida
) AND (SELECT nombre FROM public.calendario_empresa
       WHERE id = current_setting('test.cal_corregir')::bigint) = 'Nombre corregido',
  'TK-89: la misma clave con otra huella al corregir es conflicto y no ejecuta el negocio');
SAVEPOINT sp_corregir;
SELECT ok(EXISTS (
  SELECT 1 FROM private.corregir_dia_calendario_mcp(current_setting('test.c_ok')::bigint,
    'corregir-vacio-89', current_setting('test.huella1'), current_setting('test.corr1')::uuid,
    current_setting('test.cal_corregir')::bigint, '   ', 'DIA_NO_LABORABLE'::public.calendario_tipo, false) AS r
  WHERE r.error = 'FER-CALENDARIO-NOMBRE-REQUERIDO' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: corregir con nombre vacio devuelve el codigo del negocio');
ROLLBACK TO SAVEPOINT sp_corregir;
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'corregir-vacio-89')::text,
  '0', 'TK-89: tras revertir el error de negocio al corregir no queda la reclamacion'
);

-- =====================================================================
-- 2. eliminar_dia_calendario_mcp
-- =====================================================================
SELECT ok(EXISTS (
  SELECT 1 FROM private.eliminar_dia_calendario_mcp(current_setting('test.c_fv')::bigint,
    'eliminar-cruzada-89', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.cal_eliminar')::bigint) AS r
  WHERE r.error = 'AUT-SIN-PERMISO' AND r.id IS NULL AND NOT r.repetida AND NOT r.eliminado
), 'TK-89: eliminar por una conexion sin feriados:administrar se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.eliminar_dia_calendario_mcp(current_setting('test.c_rev')::bigint,
    'eliminar-revocada-89', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.cal_eliminar')::bigint) AS r
  WHERE r.error = 'MCP-CONEXION-NO-AUTORIZADA' AND r.id IS NULL AND NOT r.repetida AND NOT r.eliminado
), 'TK-89: eliminar por una conexion revocada se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.eliminar_dia_calendario_mcp(current_setting('test.c_ok')::bigint,
    'eliminar-dia-89', current_setting('test.huella1'), current_setting('test.corr1')::uuid,
    current_setting('test.cal_eliminar')::bigint) AS r
  WHERE r.error IS NULL AND NOT r.repetida AND r.eliminado
    AND r.id = current_setting('test.cal_eliminar')::bigint
    AND r.fecha = '2027-04-11'::date AND r.nombre = 'Dia a eliminar' AND r.tipo = 'DIA_NO_LABORABLE'
), 'TK-89: eliminar un dia por MCP devuelve el snapshot previo con eliminado=true');
SELECT is(
  (SELECT count(*) FROM public.calendario_empresa
   WHERE id = current_setting('test.cal_eliminar')::bigint)::text,
  '0', 'TK-89: el dia eliminado ya no existe en el calendario'
);
SELECT ok(EXISTS (
  SELECT 1 FROM private.eliminar_dia_calendario_mcp(current_setting('test.c_ok')::bigint,
    'eliminar-dia-89', current_setting('test.huella1'), current_setting('test.corr_rep')::uuid,
    current_setting('test.cal_eliminar')::bigint) AS r
  WHERE r.error IS NULL AND r.repetida AND r.eliminado
    AND r.id = current_setting('test.cal_eliminar')::bigint
    AND r.fecha = '2027-04-11'::date AND r.nombre = 'Dia a eliminar' AND r.tipo = 'DIA_NO_LABORABLE'
), 'TK-89: repetir clave y huella al eliminar devuelve el snapshot guardado');
SELECT ok(EXISTS (
  SELECT 1 FROM private.eliminar_dia_calendario_mcp(current_setting('test.c_ok')::bigint,
    'eliminar-dia-89', current_setting('test.huella2'), current_setting('test.corr1')::uuid,
    current_setting('test.cal_eliminar')::bigint) AS r
  WHERE r.error = 'MCP-IDEMPOTENCIA-CONFLICTO' AND r.id IS NULL AND NOT r.repetida AND NOT r.eliminado
), 'TK-89: la misma clave con otra huella al eliminar es conflicto');
SAVEPOINT sp_eliminar;
SELECT ok(EXISTS (
  SELECT 1 FROM private.eliminar_dia_calendario_mcp(current_setting('test.c_ok')::bigint,
    'eliminar-otra-vez-89', current_setting('test.huella1'), current_setting('test.corr1')::uuid,
    current_setting('test.cal_eliminar')::bigint) AS r
  WHERE r.error = 'FER-CALENDARIO-NO-ENCONTRADO' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: eliminar con otra clave un dia ya eliminado devuelve el codigo del negocio');
ROLLBACK TO SAVEPOINT sp_eliminar;
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'eliminar-otra-vez-89')::text,
  '0', 'TK-89: tras revertir el error de negocio al eliminar no queda la reclamacion'
);

-- =====================================================================
-- 3. guardar_carga_horas_mcp
-- =====================================================================
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_carga_horas_mcp(current_setting('test.c_fv')::bigint,
    'carga-cruzada-89', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.emp_carga')::bigint, 2099, 1, 160, 'Confirmacion del calculo') AS r
  WHERE r.error = 'AUT-SIN-PERMISO' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: guardar la carga por una conexion sin horas:cargar se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_carga_horas_mcp(current_setting('test.c_rev')::bigint,
    'carga-revocada-89', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.emp_carga')::bigint, 2099, 1, 160, 'Confirmacion del calculo') AS r
  WHERE r.error = 'MCP-CONEXION-NO-AUTORIZADA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: guardar la carga por una conexion revocada se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_carga_horas_mcp(current_setting('test.c_ok')::bigint,
    'carga-horas-89', current_setting('test.huella1'), current_setting('test.corr1')::uuid,
    current_setting('test.emp_carga')::bigint, 2099, 1, 160, 'Confirmacion del calculo') AS r
  WHERE r.error IS NULL AND NOT r.repetida AND r.id IS NOT NULL
    AND r.empleado_id = current_setting('test.emp_carga')::bigint
    AND r.anio = 2099 AND r.mes = 1 AND r.horas = 160
), 'TK-89: guardar la carga de horas por MCP devuelve la carga del periodo');
SELECT set_config('test.carga1',
  (SELECT c.id::text FROM public.cargas_horarias AS c
   JOIN public.periodos_liquidacion AS p ON p.id = c.periodo_id
   WHERE c.empleado_id = current_setting('test.emp_carga')::bigint
     AND p.anio = 2099 AND p.mes = 1
     AND p.empresa_id = current_setting('test.demo1')::bigint), true);
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_carga_horas_mcp(current_setting('test.c_ok')::bigint,
    'carga-horas-89', current_setting('test.huella1'), current_setting('test.corr_rep')::uuid,
    current_setting('test.emp_carga')::bigint, 2099, 1, 160, 'Confirmacion del calculo') AS r
  WHERE r.error IS NULL AND r.repetida AND r.id = current_setting('test.carga1')::bigint
    AND r.empleado_id = current_setting('test.emp_carga')::bigint
    AND r.anio = 2099 AND r.mes = 1 AND r.horas = 160
), 'TK-89: repetir clave y huella en la carga devuelve el resultado guardado');
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_carga_horas_mcp(current_setting('test.c_ok')::bigint,
    'carga-horas-89', current_setting('test.huella2'), current_setting('test.corr1')::uuid,
    current_setting('test.emp_carga')::bigint, 2099, 1, 170, 'Otra confirmacion') AS r
  WHERE r.error = 'MCP-IDEMPOTENCIA-CONFLICTO' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: la misma clave con otra huella en la carga es conflicto');
SAVEPOINT sp_carga;
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_carga_horas_mcp(current_setting('test.c_ok')::bigint,
    'carga-sin-motivo-89', current_setting('test.huella1'), current_setting('test.corr1')::uuid,
    current_setting('test.emp_carga')::bigint, 2099, 1, 160, '   ') AS r
  WHERE r.error = 'LIQ-MOTIVO-REQUERIDO' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: guardar la carga sin motivo devuelve el codigo del negocio');
ROLLBACK TO SAVEPOINT sp_carga;
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'carga-sin-motivo-89')::text,
  '0', 'TK-89: tras revertir el error de negocio en la carga no queda la reclamacion'
);

-- =====================================================================
-- 4. guardar_horas_adicionales_mcp
-- =====================================================================
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_horas_adicionales_mcp(current_setting('test.c_fv')::bigint,
    'horas-cruzada-89', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.emp_carga')::bigint, '2020-02-10'::date, 'MINUTOS',
    120::smallint, NULL::smallint, NULL::smallint, 'Cobertura de ausencia') AS r
  WHERE r.error = 'AUT-SIN-PERMISO' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: guardar horas adicionales por una conexion sin horas:cargar se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_horas_adicionales_mcp(current_setting('test.c_rev')::bigint,
    'horas-revocada-89', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.emp_carga')::bigint, '2020-02-10'::date, 'MINUTOS',
    120::smallint, NULL::smallint, NULL::smallint, 'Cobertura de ausencia') AS r
  WHERE r.error = 'MCP-CONEXION-NO-AUTORIZADA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: guardar horas adicionales por una conexion revocada se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_horas_adicionales_mcp(current_setting('test.c_ok')::bigint,
    'horas-adicionales-89', current_setting('test.huella1'), current_setting('test.corr1')::uuid,
    current_setting('test.emp_carga')::bigint, '2020-02-10'::date, 'MINUTOS',
    120::smallint, NULL::smallint, NULL::smallint, 'Cobertura de ausencia') AS r
  WHERE r.error IS NULL AND NOT r.repetida AND r.id IS NOT NULL
    AND r.empleado_id = current_setting('test.emp_carga')::bigint
    AND r.fecha = '2020-02-10'::date AND r.modo = 'MINUTOS' AND r.minutos = 120
    AND r.tramo_desde IS NULL AND r.tramo_hasta IS NULL
), 'TK-89: guardar horas adicionales por MCP devuelve la fila exacta');
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_horas_adicionales_mcp(current_setting('test.c_ok')::bigint,
    'horas-adicionales-89', current_setting('test.huella1'), current_setting('test.corr_rep')::uuid,
    current_setting('test.emp_carga')::bigint, '2020-02-10'::date, 'MINUTOS',
    120::smallint, NULL::smallint, NULL::smallint, 'Cobertura de ausencia') AS r
  WHERE r.error IS NULL AND r.repetida AND r.id IS NOT NULL
    AND r.empleado_id = current_setting('test.emp_carga')::bigint
    AND r.fecha = '2020-02-10'::date AND r.modo = 'MINUTOS' AND r.minutos = 120
), 'TK-89: repetir clave y huella en horas adicionales devuelve el resultado guardado');
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_horas_adicionales_mcp(current_setting('test.c_ok')::bigint,
    'horas-adicionales-89', current_setting('test.huella2'), current_setting('test.corr1')::uuid,
    current_setting('test.emp_carga')::bigint, '2020-02-10'::date, 'MINUTOS',
    180::smallint, NULL::smallint, NULL::smallint, 'Cobertura de ausencia') AS r
  WHERE r.error = 'MCP-IDEMPOTENCIA-CONFLICTO' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: la misma clave con otra huella en horas adicionales es conflicto');
SAVEPOINT sp_horas;
SELECT ok(EXISTS (
  SELECT 1 FROM private.guardar_horas_adicionales_mcp(current_setting('test.c_ok')::bigint,
    'horas-duplicada-89', current_setting('test.huella1'), current_setting('test.corr1')::uuid,
    current_setting('test.emp_carga')::bigint, '2020-02-10'::date, 'MINUTOS',
    120::smallint, NULL::smallint, NULL::smallint, 'Cobertura de ausencia') AS r
  WHERE r.error = 'HOR-HORA-DUPLICADA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: la carga identica con otra clave devuelve HOR-HORA-DUPLICADA del negocio');
ROLLBACK TO SAVEPOINT sp_horas;
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'horas-duplicada-89')::text,
  '0', 'TK-89: tras revertir el duplicado de horas no queda la reclamacion'
);

-- =====================================================================
-- 5. registrar_falta_mcp
-- =====================================================================
SELECT ok(EXISTS (
  SELECT 1 FROM private.registrar_falta_mcp(current_setting('test.c_fh')::bigint,
    'falta-cruzada-89', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.emp_falta')::bigint, current_setting('test.tipo_falta')::bigint,
    '2020-02-03'::date, '2020-02-04'::date) AS r
  WHERE r.error = 'AUT-SIN-PERMISO' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: registrar una falta por una conexion sin faltas:registrar se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.registrar_falta_mcp(current_setting('test.c_rev')::bigint,
    'falta-revocada-89', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.emp_falta')::bigint, current_setting('test.tipo_falta')::bigint,
    '2020-02-03'::date, '2020-02-04'::date) AS r
  WHERE r.error = 'MCP-CONEXION-NO-AUTORIZADA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: registrar una falta por una conexion revocada se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.registrar_falta_mcp(current_setting('test.c_ok')::bigint,
    'registrar-falta-89', current_setting('test.huella1'), current_setting('test.corr1')::uuid,
    current_setting('test.emp_falta')::bigint, current_setting('test.tipo_falta')::bigint,
    '2020-02-03'::date, '2020-02-04'::date) AS r
  WHERE r.error IS NULL AND NOT r.repetida AND r.id IS NOT NULL
    AND r.empleado_id = current_setting('test.emp_falta')::bigint
    AND r.tipo_falta_id = current_setting('test.tipo_falta')::bigint
    AND r.desde = '2020-02-03'::date AND r.hasta = '2020-02-04'::date
), 'TK-89: registrar una falta por MCP devuelve la falta exacta');
SELECT ok(EXISTS (
  SELECT 1 FROM private.registrar_falta_mcp(current_setting('test.c_ok')::bigint,
    'registrar-falta-89', current_setting('test.huella1'), current_setting('test.corr_rep')::uuid,
    current_setting('test.emp_falta')::bigint, current_setting('test.tipo_falta')::bigint,
    '2020-02-03'::date, '2020-02-04'::date) AS r
  WHERE r.error IS NULL AND r.repetida AND r.id IS NOT NULL
    AND r.empleado_id = current_setting('test.emp_falta')::bigint
    AND r.tipo_falta_id = current_setting('test.tipo_falta')::bigint
    AND r.desde = '2020-02-03'::date AND r.hasta = '2020-02-04'::date
), 'TK-89: repetir clave y huella al registrar la falta devuelve el resultado guardado');
SELECT ok(EXISTS (
  SELECT 1 FROM private.registrar_falta_mcp(current_setting('test.c_ok')::bigint,
    'registrar-falta-89', current_setting('test.huella2'), current_setting('test.corr1')::uuid,
    current_setting('test.emp_falta')::bigint, current_setting('test.tipo_falta')::bigint,
    '2020-02-05'::date, '2020-02-06'::date) AS r
  WHERE r.error = 'MCP-IDEMPOTENCIA-CONFLICTO' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: la misma clave con otra huella al registrar la falta es conflicto');
SAVEPOINT sp_falta;
SELECT ok(EXISTS (
  SELECT 1 FROM private.registrar_falta_mcp(current_setting('test.c_ok')::bigint,
    'falta-solapada-89', current_setting('test.huella1'), current_setting('test.corr1')::uuid,
    current_setting('test.emp_falta')::bigint, current_setting('test.tipo_falta')::bigint,
    '2020-02-03'::date, '2020-02-04'::date) AS r
  WHERE r.error = 'FAL-SOLAPADA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: la falta solapada con otra clave devuelve FAL-SOLAPADA del negocio');
ROLLBACK TO SAVEPOINT sp_falta;
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'falta-solapada-89')::text,
  '0', 'TK-89: tras revertir la falta solapada no queda la reclamacion'
);

-- =====================================================================
-- 6. revisar_justificacion_mcp
-- =====================================================================
SELECT ok(EXISTS (
  SELECT 1 FROM private.revisar_justificacion_mcp(current_setting('test.c_fh')::bigint,
    'revision-cruzada-89', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.falta_revision')::bigint, true, NULL) AS r
  WHERE r.error = 'AUT-SIN-PERMISO' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: revisar por una conexion sin faltas:revisar se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.revisar_justificacion_mcp(current_setting('test.c_rev')::bigint,
    'revision-revocada-89', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.falta_revision')::bigint, true, NULL) AS r
  WHERE r.error = 'MCP-CONEXION-NO-AUTORIZADA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: revisar por una conexion revocada se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.revisar_justificacion_mcp(current_setting('test.c_ok')::bigint,
    'revisar-justificacion-89', current_setting('test.huella1'), current_setting('test.corr1')::uuid,
    current_setting('test.falta_revision')::bigint, true, NULL) AS r
  WHERE r.error IS NULL AND NOT r.repetida
    AND r.id = current_setting('test.falta_revision')::bigint
    AND r.empleado_id = current_setting('test.emp_revision')::bigint
    AND r.estado = 'JUSTIFICADA'
), 'TK-89: revisar una justificacion por MCP la deja JUSTIFICADA');
SELECT ok(EXISTS (
  SELECT 1 FROM private.revisar_justificacion_mcp(current_setting('test.c_ok')::bigint,
    'revisar-justificacion-89', current_setting('test.huella1'), current_setting('test.corr_rep')::uuid,
    current_setting('test.falta_revision')::bigint, true, NULL) AS r
  WHERE r.error IS NULL AND r.repetida
    AND r.id = current_setting('test.falta_revision')::bigint
    AND r.empleado_id = current_setting('test.emp_revision')::bigint
    AND r.estado = 'JUSTIFICADA'
), 'TK-89: repetir clave y huella al revisar devuelve el resultado guardado sin re-ejecutar');
SELECT ok(EXISTS (
  SELECT 1 FROM private.revisar_justificacion_mcp(current_setting('test.c_ok')::bigint,
    'revisar-justificacion-89', current_setting('test.huella2'), current_setting('test.corr1')::uuid,
    current_setting('test.falta_revision')::bigint, false, 'Otro motivo') AS r
  WHERE r.error = 'MCP-IDEMPOTENCIA-CONFLICTO' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: la misma clave con otra huella al revisar es conflicto');
SAVEPOINT sp_revision;
SELECT ok(EXISTS (
  SELECT 1 FROM private.revisar_justificacion_mcp(current_setting('test.c_ok')::bigint,
    'revision-pagada-89', current_setting('test.huella1'), current_setting('test.corr1')::uuid,
    current_setting('test.falta_pagada')::bigint, true, NULL) AS r
  WHERE r.error = 'FAL-PERIODO-PAGADO' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: revisar una falta de un periodo pagado devuelve FAL-PERIODO-PAGADO como error');
ROLLBACK TO SAVEPOINT sp_revision;
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'revision-pagada-89')::text || '/' ||
  (SELECT estado_justificacion::text FROM public.faltas
   WHERE id = current_setting('test.falta_pagada')::bigint),
  '0/PENDIENTE_REVISION', 'TK-89: tras revertir el periodo pagado no queda reclamacion y la falta sigue pendiente'
);

-- =====================================================================
-- 7. cancelar_solicitud_vacaciones_mcp
-- =====================================================================
SELECT ok(EXISTS (
  SELECT 1 FROM private.cancelar_solicitud_vacaciones_mcp(current_setting('test.c_fh')::bigint,
    'cancelar-cruzada-89', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.sol_vac')::bigint, 'Cambio de planes') AS r
  WHERE r.error = 'AUT-SIN-PERMISO' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: cancelar por una conexion sin vacaciones:solicitar se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.cancelar_solicitud_vacaciones_mcp(current_setting('test.c_rev')::bigint,
    'cancelar-revocada-89', current_setting('test.huella1'), current_setting('test.corr_inv')::uuid,
    current_setting('test.sol_vac')::bigint, 'Cambio de planes') AS r
  WHERE r.error = 'MCP-CONEXION-NO-AUTORIZADA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: cancelar por una conexion revocada se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.cancelar_solicitud_vacaciones_mcp(current_setting('test.c_ok')::bigint,
    'cancelar-vacaciones-89', current_setting('test.huella1'), current_setting('test.corr1')::uuid,
    current_setting('test.sol_vac')::bigint, 'Cambio de planes') AS r
  WHERE r.error IS NULL AND NOT r.repetida
    AND r.id = current_setting('test.sol_vac')::bigint
    AND r.empleado_id = current_setting('test.emp_vac')::bigint
    AND r.estado = 'CANCELADA'
), 'TK-89: cancelar una solicitud por MCP la deja CANCELADA');
SELECT ok(EXISTS (
  SELECT 1 FROM private.cancelar_solicitud_vacaciones_mcp(current_setting('test.c_ok')::bigint,
    'cancelar-vacaciones-89', current_setting('test.huella1'), current_setting('test.corr_rep')::uuid,
    current_setting('test.sol_vac')::bigint, 'Cambio de planes') AS r
  WHERE r.error IS NULL AND r.repetida
    AND r.id = current_setting('test.sol_vac')::bigint
    AND r.empleado_id = current_setting('test.emp_vac')::bigint
    AND r.estado = 'CANCELADA'
), 'TK-89: repetir clave y huella al cancelar devuelve el resultado guardado sin re-ejecutar');
SELECT ok(EXISTS (
  SELECT 1 FROM private.cancelar_solicitud_vacaciones_mcp(current_setting('test.c_ok')::bigint,
    'cancelar-vacaciones-89', current_setting('test.huella2'), current_setting('test.corr1')::uuid,
    current_setting('test.sol_vac')::bigint, 'Otro comentario') AS r
  WHERE r.error = 'MCP-IDEMPOTENCIA-CONFLICTO' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: la misma clave con otra huella al cancelar es conflicto');
SAVEPOINT sp_cancelar;
SELECT ok(EXISTS (
  SELECT 1 FROM private.cancelar_solicitud_vacaciones_mcp(current_setting('test.c_ok')::bigint,
    'cancelar-otra-vez-89', current_setting('test.huella1'), current_setting('test.corr1')::uuid,
    current_setting('test.sol_vac')::bigint, 'Cambio de planes') AS r
  WHERE r.error = 'VAC-TRANSICION-INVALIDA' AND r.id IS NULL AND NOT r.repetida
), 'TK-89: cancelar con otra clave una solicitud ya cancelada devuelve VAC-TRANSICION-INVALIDA');
ROLLBACK TO SAVEPOINT sp_cancelar;
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'cancelar-otra-vez-89')::text,
  '0', 'TK-89: tras revertir la transicion invalida al cancelar no queda la reclamacion'
);

-- Auditoria OK y REPETIDA de las siete operaciones en la conexion completa.
SELECT ok(
  EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP' AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'corregir_dia_calendario' AND a.datos_nuevos->>'resultado' = 'OK')
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP' AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'corregir_dia_calendario' AND a.datos_nuevos->>'resultado' = 'REPETIDA')
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP' AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'eliminar_dia_calendario' AND a.datos_nuevos->>'resultado' = 'OK')
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP' AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'eliminar_dia_calendario' AND a.datos_nuevos->>'resultado' = 'REPETIDA')
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP' AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'guardar_carga_horas' AND a.datos_nuevos->>'resultado' = 'OK')
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP' AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'guardar_carga_horas' AND a.datos_nuevos->>'resultado' = 'REPETIDA')
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP' AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'guardar_horas_adicionales' AND a.datos_nuevos->>'resultado' = 'OK')
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP' AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'guardar_horas_adicionales' AND a.datos_nuevos->>'resultado' = 'REPETIDA')
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP' AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'registrar_falta' AND a.datos_nuevos->>'resultado' = 'OK')
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP' AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'registrar_falta' AND a.datos_nuevos->>'resultado' = 'REPETIDA')
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP' AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'revisar_justificacion' AND a.datos_nuevos->>'resultado' = 'OK')
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP' AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'revisar_justificacion' AND a.datos_nuevos->>'resultado' = 'REPETIDA')
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP' AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'cancelar_solicitud_vacaciones' AND a.datos_nuevos->>'resultado' = 'OK')
  AND EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP' AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'cancelar_solicitud_vacaciones' AND a.datos_nuevos->>'resultado' = 'REPETIDA'),
  'TK-89: las siete operaciones quedan auditadas OK y REPETIDA en la misma transaccion'
);
-- El resultado guardado nunca lleva motivo ni comentario (payload sensible).
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE conexion_id = current_setting('test.c_ok')::bigint
     AND (resultado ? 'motivo' OR resultado ? 'comentario'
          OR resultado ? 'comentario_cancelacion' OR resultado ? 'motivo_rechazo'))::text,
  '0', 'TK-89: ningun resultado guardado contiene motivo ni comentario'
);

SELECT * FROM finish();
ROLLBACK;
