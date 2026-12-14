BEGIN;
SELECT plan(36);

-- TK-89: operacion MCP atomica en dos pasos para un repositorio Drizzle.
-- private.iniciar_operacion_mcp valida el sello, exige la puerta de
-- escritura (FOR SHARE), valida el nombre de la operacion y reclama la
-- clave SIN tocar el negocio ni auditar OK; private.finalizar_operacion_mcp
-- completa la fila reclamada y audita OK solo ahi. Un replay con la misma
-- clave y huella devuelve el resultado guardado y audita REPETIDA en la
-- misma transaccion; sin resultado todavia es conflicto, y otra clave es
-- siempre una operacion nueva. Entre iniciar y finalizar el llamador puede
-- ejecutar su negocio en la MISMA transaccion: si revierte (SAVEPOINT aca),
-- desaparecen negocio, reclamacion y auditoria juntos. Finalizar no
-- revalida la vigencia (el inicio ya sostuvo el FOR SHARE), pero si exige
-- la correlacion guardada, un resultado coherente y la tupla
-- conexion/empresa/usuario de la fila de la operacion.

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
SELECT set_config('test.corr_neg', 'd89d89d8-8989-4898-8898-898989898992', true);
SELECT set_config('test.corr_tupla', 'd89d89d8-8989-4898-8898-898989898993', true);
SELECT set_config('test.corr_vig', 'd89d89d8-8989-4898-8898-898989898994', true);

-- Fixture: conexiones completa, sin el permiso pedido, sin escritura,
-- revocada y con la evidencia 2FA rota (factor fotografiado inexistente).
INSERT INTO private.conexiones_mcp
  (empresa_id, usuario_id, integracion, nombre, tipo, estado, puede_conectar,
   permite_escritura, huella_clave, expira_en, revocado_en)
VALUES
  (current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
   'script', 'Completa atomica TK89', 'CLAVE', 'ACTIVA', true, true,
   repeat('a', 64), statement_timestamp() + interval '1 day', NULL),
  (current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
   'script', 'Otro permiso atomica TK89', 'CLAVE', 'ACTIVA', true, true,
   repeat('b', 64), statement_timestamp() + interval '1 day', NULL),
  (current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
   'script', 'Sin escritura atomica TK89', 'CLAVE', 'ACTIVA', true, false,
   repeat('c', 64), statement_timestamp() + interval '1 day', NULL),
  (current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
   'script', 'Revocada atomica TK89', 'CLAVE', 'REVOCADA', true, true,
   repeat('f', 64), statement_timestamp() + interval '1 day', statement_timestamp()),
  (current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
   'script', '2FA rota atomica TK89', 'CLAVE', 'ACTIVA', true, true,
   repeat('e', 64), statement_timestamp() + interval '1 day', NULL);
SELECT set_config('test.c_ok',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('a', 64)), true);
SELECT set_config('test.c_sinpermiso',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('b', 64)), true);
SELECT set_config('test.c_sinescritura',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('c', 64)), true);
SELECT set_config('test.c_rev',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('f', 64)), true);
SELECT set_config('test.c_2farota',
  (SELECT id::text FROM private.conexiones_mcp WHERE huella_clave = repeat('e', 64)), true);

INSERT INTO private.conexion_mcp_permisos (conexion_id, permiso_id)
SELECT v.conexion, p.id
FROM (VALUES
  (current_setting('test.c_ok')::bigint, 'personal:escribir'),
  (current_setting('test.c_sinpermiso')::bigint, 'faltas:registrar'),
  (current_setting('test.c_sinescritura')::bigint, 'personal:escribir'),
  (current_setting('test.c_rev')::bigint, 'personal:escribir'),
  (current_setting('test.c_2farota')::bigint, 'personal:escribir')
) AS v(conexion, codigo)
JOIN public.permisos AS p ON p.codigo = v.codigo;

INSERT INTO private.evidencia_sesion_web_mcp
  (conexion_id, empresa_id, usuario_id, sesion_origen_id, tenia_doble_factor,
   factor_id, sesion_origen_aal2)
SELECT c.id, current_setting('test.demo1')::bigint, current_setting('test.rrhh')::uuid,
       gen_random_uuid(), false, NULL, false
FROM private.conexiones_mcp AS c
WHERE c.id IN (current_setting('test.c_ok')::bigint,
               current_setting('test.c_sinpermiso')::bigint,
               current_setting('test.c_sinescritura')::bigint,
               current_setting('test.c_rev')::bigint);
INSERT INTO private.evidencia_sesion_web_mcp
  (conexion_id, empresa_id, usuario_id, sesion_origen_id, tenia_doble_factor,
   factor_id, sesion_origen_aal2)
VALUES (current_setting('test.c_2farota')::bigint, current_setting('test.demo1')::bigint,
        current_setting('test.rrhh')::uuid, gen_random_uuid(), true,
        '22222222-2222-4222-8222-222222222222', true);

SELECT set_config('app.usuario_id', current_setting('test.rrhh'), true);
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);

-- 1. Firmas exactas y privilegio minimo: ambas funciones solo EXECUTE para
--    rrhh_app; los helpers privados compartidos siguen sin EXECUTE para
--    rrhh_app (un repositorio Drizzle no los necesita ni puede llamarlos).
SELECT ok(
  has_function_privilege('rrhh_app', 'private.iniciar_operacion_mcp(bigint, text, text, text, uuid, text)', 'EXECUTE')
  AND has_function_privilege('rrhh_app', 'private.finalizar_operacion_mcp(bigint, bigint, jsonb, uuid)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'private.iniciar_operacion_mcp(bigint, text, text, text, uuid, text)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'private.iniciar_operacion_mcp(bigint, text, text, text, uuid, text)', 'EXECUTE')
  AND NOT has_function_privilege('service_role', 'private.finalizar_operacion_mcp(bigint, bigint, jsonb, uuid)', 'EXECUTE')
  AND NOT has_function_privilege('anon', 'private.finalizar_operacion_mcp(bigint, bigint, jsonb, uuid)', 'EXECUTE')
  AND NOT has_function_privilege('rrhh_app', 'private._validar_sello_escritura_mcp(text, text, uuid)', 'EXECUTE')
  AND NOT has_function_privilege('rrhh_app', 'private._reclamar_operacion_mcp(bigint, text, text, text, uuid, uuid, bigint)', 'EXECUTE')
  AND NOT has_function_privilege('rrhh_app', 'private._completar_operacion_mcp(bigint, bigint, jsonb)', 'EXECUTE'),
  'TK-89: firmas exactas de iniciar/finalizar solo EXECUTE rrhh_app y helpers sin EXECUTE'
);

-- 2-6. Sello invalido y nombre de operacion fuera de regex: sin reclamar.
SELECT ok(EXISTS (
  SELECT 1 FROM private.iniciar_operacion_mcp(current_setting('test.c_ok')::bigint,
    'guardar_dia_atomico', 'corta', current_setting('test.huella1'),
    current_setting('test.corr_inv')::uuid, 'personal:escribir') AS r
  WHERE r.error = 'MCP-CLAVE-IDEMPOTENCIA-INVALIDA' AND r.operacion_id IS NULL
    AND NOT r.repetida AND r.resultado_id IS NULL AND r.resultado IS NULL
    AND r.usuario_id IS NULL AND r.empresa_id IS NULL
), 'TK-89: iniciar con clave corta se rechaza por el sello');
SELECT ok(EXISTS (
  SELECT 1 FROM private.iniciar_operacion_mcp(current_setting('test.c_ok')::bigint,
    'guardar_dia_atomico', 'atomica-sello-89', 'no-es-hex64',
    current_setting('test.corr_inv')::uuid, 'personal:escribir') AS r
  WHERE r.error = 'MCP-HUELLA-INVALIDA' AND r.operacion_id IS NULL AND NOT r.repetida
), 'TK-89: iniciar con huella invalida se rechaza por el sello');
SELECT ok(EXISTS (
  SELECT 1 FROM private.iniciar_operacion_mcp(current_setting('test.c_ok')::bigint,
    'guardar_dia_atomico', 'atomica-sello-89', current_setting('test.huella1'),
    '00000000-0000-0000-0000-000000000000'::uuid, 'personal:escribir') AS r
  WHERE r.error = 'MCP-CORRELACION-INVALIDA' AND r.operacion_id IS NULL AND NOT r.repetida
), 'TK-89: iniciar con correlacion de ceros se rechaza por el sello');
SELECT ok(EXISTS (
  SELECT 1 FROM private.iniciar_operacion_mcp(current_setting('test.c_ok')::bigint,
    'Guardar-Dia-Atomico', 'atomica-operacion-89', current_setting('test.huella1'),
    current_setting('test.corr_inv')::uuid, 'personal:escribir') AS r
  WHERE r.error = 'MCP-OPERACION-INVALIDA' AND r.operacion_id IS NULL AND NOT r.repetida
    AND r.resultado_id IS NULL AND r.resultado IS NULL
), 'TK-89: iniciar con un nombre de operacion fuera de regex se rechaza');
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE conexion_id = current_setting('test.c_ok')::bigint)::text,
  '0', 'TK-89: el sello y la operacion invalidos no reclamaron ninguna clave'
);

-- 7-13. Puerta de escritura antes de reclamar: permiso, escritura,
-- revocacion, evidencia 2FA y empresa exacta del contexto.
SELECT ok(EXISTS (
  SELECT 1 FROM private.iniciar_operacion_mcp(current_setting('test.c_sinpermiso')::bigint,
    'guardar_dia_atomico', 'atomica-sinpermiso-89', current_setting('test.huella1'),
    current_setting('test.corr_inv')::uuid, 'personal:escribir') AS r
  WHERE r.error = 'AUT-SIN-PERMISO' AND r.operacion_id IS NULL AND NOT r.repetida
), 'TK-89: iniciar por una conexion sin el permiso pedido se rechaza AUT-SIN-PERMISO');
SELECT ok(EXISTS (
  SELECT 1 FROM private.iniciar_operacion_mcp(current_setting('test.c_ok')::bigint,
    'guardar_dia_atomico', 'atomica-sinpermiso2-89', current_setting('test.huella1'),
    current_setting('test.corr_inv')::uuid, NULL) AS r
  WHERE r.error = 'AUT-SIN-PERMISO' AND r.operacion_id IS NULL AND NOT r.repetida
), 'TK-89: iniciar sin permiso explicito se rechaza AUT-SIN-PERMISO');
SELECT ok(EXISTS (
  SELECT 1 FROM private.iniciar_operacion_mcp(current_setting('test.c_sinescritura')::bigint,
    'guardar_dia_atomico', 'atomica-sinescritura-89', current_setting('test.huella1'),
    current_setting('test.corr_inv')::uuid, 'personal:escribir') AS r
  WHERE r.error = 'MCP-ESCRITURA-NO-AUTORIZADA' AND r.operacion_id IS NULL AND NOT r.repetida
), 'TK-89: iniciar por una conexion sin permite_escritura se rechaza en la puerta');
SELECT ok(EXISTS (
  SELECT 1 FROM private.iniciar_operacion_mcp(current_setting('test.c_rev')::bigint,
    'guardar_dia_atomico', 'atomica-revocada-89', current_setting('test.huella1'),
    current_setting('test.corr_inv')::uuid, 'personal:escribir') AS r
  WHERE r.error = 'MCP-CONEXION-NO-AUTORIZADA' AND r.operacion_id IS NULL AND NOT r.repetida
), 'TK-89: iniciar por una conexion revocada se rechaza');
SELECT ok(EXISTS (
  SELECT 1 FROM private.iniciar_operacion_mcp(current_setting('test.c_2farota')::bigint,
    'guardar_dia_atomico', 'atomica-2farota-89', current_setting('test.huella1'),
    current_setting('test.corr_inv')::uuid, 'personal:escribir') AS r
  WHERE r.error = 'MCP-CONEXION-NO-AUTORIZADA' AND r.operacion_id IS NULL AND NOT r.repetida
), 'TK-89: iniciar con la evidencia 2FA rota se rechaza MCP-CONEXION-NO-AUTORIZADA');
SELECT set_config('app.empresa_id', current_setting('test.demo2'), true);
SELECT ok(EXISTS (
  SELECT 1 FROM private.iniciar_operacion_mcp(current_setting('test.c_ok')::bigint,
    'guardar_dia_atomico', 'atomica-empresa-89', current_setting('test.huella1'),
    current_setting('test.corr_inv')::uuid, 'personal:escribir') AS r
  WHERE r.error = 'AUT-FUERA-DE-ALCANCE' AND r.operacion_id IS NULL AND NOT r.repetida
), 'TK-89: iniciar con la empresa del contexto en otra empresa sale AUT-FUERA-DE-ALCANCE');
SELECT set_config('app.empresa_id', current_setting('test.demo1'), true);
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE conexion_id IN (current_setting('test.c_ok')::bigint,
                         current_setting('test.c_sinpermiso')::bigint,
                         current_setting('test.c_sinescritura')::bigint,
                         current_setting('test.c_rev')::bigint,
                         current_setting('test.c_2farota')::bigint))::text,
  '0', 'TK-89: permiso, escritura, revocacion, 2FA y empresa se exigen antes de reclamar'
);

-- =====================================================================
-- Inicio nuevo, conflicto sin finalizar y finalizacion
-- =====================================================================
SELECT set_config('test.ini1',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.iniciar_operacion_mcp(
     current_setting('test.c_ok')::bigint, 'guardar_dia_atomico',
     'atomica-principal-89', current_setting('test.huella1'),
     current_setting('test.corr1')::uuid, 'personal:escribir') AS r), true);
SELECT set_config('test.op1',
  (current_setting('test.ini1')::jsonb ->> 'operacion_id'), true);
SELECT ok(
  (current_setting('test.ini1')::jsonb ->> 'error') IS NULL
  AND (current_setting('test.ini1')::jsonb ->> 'operacion_id') IS NOT NULL
  AND (current_setting('test.ini1')::jsonb ->> 'repetida') = 'false'
  AND (current_setting('test.ini1')::jsonb ->> 'resultado_id') IS NULL
  AND (current_setting('test.ini1')::jsonb ->> 'resultado') IS NULL
  AND (current_setting('test.ini1')::jsonb ->> 'usuario_id') = current_setting('test.rrhh')
  AND (current_setting('test.ini1')::jsonb ->> 'empresa_id') = current_setting('test.demo1')
  AND EXISTS (
    SELECT 1 FROM private.conexion_mcp_operaciones AS o
    WHERE o.id = current_setting('test.op1')::bigint
      AND o.conexion_id = current_setting('test.c_ok')::bigint
      AND o.usuario_id = current_setting('test.rrhh')::uuid
      AND o.empresa_id = current_setting('test.demo1')::bigint
      AND o.resultado_id IS NULL AND o.resultado IS NULL
  ),
  'TK-89: iniciar una operacion nueva reclama la clave sin resultado y devuelve usuario/empresa'
);
SELECT is(
  (SELECT count(*) FROM public.auditoria_eventos AS a
   WHERE a.accion = 'OPERACION_MCP'
     AND a.entidad_id = current_setting('test.c_ok')::bigint
     AND a.datos_nuevos->>'correlacion' = current_setting('test.corr1'))::text,
  '0', 'TK-89: iniciar una operacion nueva todavia no audita nada'
);
SELECT ok(EXISTS (
  SELECT 1 FROM private.iniciar_operacion_mcp(current_setting('test.c_ok')::bigint,
    'guardar_dia_atomico', 'atomica-principal-89', current_setting('test.huella1'),
    current_setting('test.corr_inv')::uuid, 'personal:escribir') AS r
  WHERE r.error = 'MCP-IDEMPOTENCIA-CONFLICTO' AND r.operacion_id IS NULL AND NOT r.repetida
), 'TK-89: iniciar la misma clave sin finalizar todavia es conflicto, no repetida');
SELECT ok(NOT (SELECT private.finalizar_operacion_mcp(
    current_setting('test.op1')::bigint, 991001,
    pg_catalog.jsonb_build_object('id', 991001, 'detalle', 'atomico'),
    current_setting('test.corr_rep')::uuid)),
  'TK-89: finalizar con una correlacion distinta de la del inicio devuelve false');
SELECT ok(
  NOT (SELECT private.finalizar_operacion_mcp(
    current_setting('test.op1')::bigint, 991001, NULL::jsonb,
    current_setting('test.corr1')::uuid))
  AND NOT (SELECT private.finalizar_operacion_mcp(
    current_setting('test.op1')::bigint, NULL::bigint, NULL::jsonb,
    current_setting('test.corr1')::uuid))
  AND EXISTS (
    SELECT 1 FROM private.conexion_mcp_operaciones AS o
    WHERE o.id = current_setting('test.op1')::bigint
      AND o.resultado_id IS NULL AND o.resultado IS NULL
  ),
  'TK-89: finalizar con resultado incoherente devuelve false y la operacion sigue pendiente'
);
SELECT ok((SELECT private.finalizar_operacion_mcp(
    current_setting('test.op1')::bigint, 991001,
    pg_catalog.jsonb_build_object('id', 991001, 'detalle', 'atomico'),
    current_setting('test.corr1')::uuid)),
  'TK-89: finalizar con la correlacion del inicio y resultado coherente devuelve true');
SELECT is(
  (SELECT o.resultado_id::text || '/' || (o.resultado->>'detalle')
   FROM private.conexion_mcp_operaciones AS o
   WHERE o.id = current_setting('test.op1')::bigint),
  '991001/atomico', 'TK-89: la fila reclamada queda completada con el resultado minimal'
);
SELECT is(
  (SELECT count(*) FROM public.auditoria_eventos AS a
   WHERE a.accion = 'OPERACION_MCP'
     AND a.entidad_id = current_setting('test.c_ok')::bigint
     AND a.datos_nuevos->>'operacion' = 'guardar_dia_atomico'
     AND a.datos_nuevos->>'resultado' = 'OK'
     AND a.datos_nuevos->>'correlacion' = current_setting('test.corr1')
     AND a.usuario_id = current_setting('test.rrhh')::uuid
     AND (a.datos_nuevos->>'empresa_id') = current_setting('test.demo1'))::text,
  '1', 'TK-89: la auditoria OK se escribe recien al finalizar, con la correlacion del inicio'
);

-- =====================================================================
-- Replay, conflicto por huella y otra clave
-- =====================================================================
SELECT set_config('test.ini_rep',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.iniciar_operacion_mcp(
     current_setting('test.c_ok')::bigint, 'guardar_dia_atomico',
     'atomica-principal-89', current_setting('test.huella1'),
     current_setting('test.corr_rep')::uuid, 'personal:escribir') AS r), true);
SELECT ok(
  (current_setting('test.ini_rep')::jsonb ->> 'error') IS NULL
  AND (current_setting('test.ini_rep')::jsonb ->> 'repetida') = 'true'
  AND (current_setting('test.ini_rep')::jsonb ->> 'operacion_id') = current_setting('test.op1')
  AND (current_setting('test.ini_rep')::jsonb ->> 'resultado_id') = '991001'
  AND ((current_setting('test.ini_rep')::jsonb -> 'resultado') ->> 'detalle') = 'atomico'
  AND (current_setting('test.ini_rep')::jsonb ->> 'usuario_id') = current_setting('test.rrhh')
  AND (current_setting('test.ini_rep')::jsonb ->> 'empresa_id') = current_setting('test.demo1'),
  'TK-89: repetir clave y huella tras finalizar devuelve el resultado guardado'
);
SELECT ok(
  EXISTS (SELECT 1 FROM public.auditoria_eventos AS a
          WHERE a.accion = 'OPERACION_MCP'
            AND a.entidad_id = current_setting('test.c_ok')::bigint
            AND a.datos_nuevos->>'operacion' = 'guardar_dia_atomico'
            AND a.datos_nuevos->>'resultado' = 'REPETIDA'
            AND a.datos_nuevos->>'correlacion' = current_setting('test.corr_rep'))
  AND (SELECT count(*) FROM public.auditoria_eventos AS a
       WHERE a.accion = 'OPERACION_MCP'
         AND a.entidad_id = current_setting('test.c_ok')::bigint
         AND a.datos_nuevos->>'resultado' = 'OK'
         AND a.datos_nuevos->>'correlacion' = current_setting('test.corr1')) = 1,
  'TK-89: el replay audita REPETIDA sin escribir otra auditoria OK'
);
SELECT ok(EXISTS (
  SELECT 1 FROM private.iniciar_operacion_mcp(current_setting('test.c_ok')::bigint,
    'guardar_dia_atomico', 'atomica-principal-89', current_setting('test.huella2'),
    current_setting('test.corr1')::uuid, 'personal:escribir') AS r
  WHERE r.error = 'MCP-IDEMPOTENCIA-CONFLICTO' AND r.operacion_id IS NULL
    AND NOT r.repetida AND r.resultado_id IS NULL AND r.resultado IS NULL
), 'TK-89: la misma clave con otra huella tras finalizar es conflicto');
SELECT set_config('test.ini2',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.iniciar_operacion_mcp(
     current_setting('test.c_ok')::bigint, 'guardar_dia_atomico',
     'atomica-segunda-89', current_setting('test.huella1'),
     current_setting('test.corr_inv')::uuid, 'personal:escribir') AS r), true);
SELECT ok(
  (current_setting('test.ini2')::jsonb ->> 'error') IS NULL
  AND (current_setting('test.ini2')::jsonb ->> 'repetida') = 'false'
  AND (current_setting('test.ini2')::jsonb ->> 'operacion_id') IS NOT NULL
  AND (current_setting('test.ini2')::jsonb ->> 'operacion_id') <> current_setting('test.op1')
  AND (current_setting('test.ini2')::jsonb ->> 'resultado_id') IS NULL
  AND (current_setting('test.ini2')::jsonb ->> 'resultado') IS NULL,
  'TK-89: una operacion ya finalizada no se reutiliza al iniciar con otra clave'
);

-- =====================================================================
-- Finalizar bordes: inexistente y ya finalizada
-- =====================================================================
SELECT ok(NOT (SELECT private.finalizar_operacion_mcp(
    999999999::bigint, 991001,
    pg_catalog.jsonb_build_object('id', 991001),
    current_setting('test.corr1')::uuid)),
  'TK-89: finalizar una operacion inexistente devuelve false');
SELECT ok(
  NOT (SELECT private.finalizar_operacion_mcp(
    current_setting('test.op1')::bigint, 991009,
    pg_catalog.jsonb_build_object('id', 991009, 'detalle', 'pisado'),
    current_setting('test.corr1')::uuid))
  AND (SELECT o.resultado_id::text || '/' || (o.resultado->>'detalle')
       FROM private.conexion_mcp_operaciones AS o
       WHERE o.id = current_setting('test.op1')::bigint) = '991001/atomico',
  'TK-89: finalizar una operacion ya finalizada devuelve false y no pisa el resultado'
);

-- =====================================================================
-- Negocio entre iniciar y finalizar en la misma transaccion, con
-- rollback total si el llamador revierte (SAVEPOINT).
-- =====================================================================
SAVEPOINT sp_atomico;
SELECT set_config('test.ini_neg',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.iniciar_operacion_mcp(
     current_setting('test.c_ok')::bigint, 'guardar_dia_atomico',
     'atomica-negocio-89', current_setting('test.huella1'),
     current_setting('test.corr_neg')::uuid, 'personal:escribir') AS r), true);
INSERT INTO public.calendario_empresa (empresa_id, fecha, nombre, tipo)
VALUES (current_setting('test.demo1')::bigint, '2027-05-20', 'Dia atomico TK89', 'FERIADO_NACIONAL');
SELECT set_config('test.cal_neg',
  (SELECT id::text FROM public.calendario_empresa
   WHERE fecha = '2027-05-20'
     AND empresa_id = current_setting('test.demo1')::bigint), true);
SELECT ok((SELECT private.finalizar_operacion_mcp(
    (current_setting('test.ini_neg')::jsonb ->> 'operacion_id')::bigint,
    current_setting('test.cal_neg')::bigint,
    pg_catalog.jsonb_build_object('id', current_setting('test.cal_neg')::bigint,
                                  'fecha', '2027-05-20'),
    current_setting('test.corr_neg')::uuid)),
  'TK-89: el llamador puede ejecutar el negocio entre iniciar y finalizar en la misma transaccion');
SELECT ok(
  EXISTS (SELECT 1 FROM public.calendario_empresa
          WHERE id = current_setting('test.cal_neg')::bigint)
  AND EXISTS (SELECT 1 FROM private.conexion_mcp_operaciones AS o
              WHERE o.id = (current_setting('test.ini_neg')::jsonb ->> 'operacion_id')::bigint
                AND o.resultado_id = current_setting('test.cal_neg')::bigint),
  'TK-89: negocio y resultado quedan juntos antes del rollback'
);
ROLLBACK TO SAVEPOINT sp_atomico;
SELECT is(
  (SELECT count(*) FROM public.calendario_empresa WHERE fecha = '2027-05-20')::text,
  '0', 'TK-89: al revertir desaparece el negocio ejecutado entre iniciar y finalizar'
);
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'atomica-negocio-89')::text,
  '0', 'TK-89: al revertir desaparece la reclamacion de la operacion atomica'
);
SELECT is(
  (SELECT count(*) FROM public.auditoria_eventos AS a
   WHERE a.entidad_id = current_setting('test.c_ok')::bigint
     AND a.datos_nuevos->>'correlacion' = current_setting('test.corr_neg'))::text,
  '0', 'TK-89: al revertir desaparece la auditoria OK de la operacion atomica'
);

-- =====================================================================
-- Finalizar: tupla conexion/empresa/usuario de la fila y sin revalidar
-- la vigencia sostenida por el FOR SHARE del inicio.
-- =====================================================================
SELECT set_config('test.ini_tup',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.iniciar_operacion_mcp(
     current_setting('test.c_ok')::bigint, 'guardar_dia_atomico',
     'atomica-tupla-89', current_setting('test.huella1'),
     current_setting('test.corr_tupla')::uuid, 'personal:escribir') AS r), true);
UPDATE private.conexiones_mcp
   SET usuario_id = '00000000-0000-4000-8000-000000000104'
 WHERE id = current_setting('test.c_ok')::bigint;
SELECT ok(NOT (SELECT private.finalizar_operacion_mcp(
    (current_setting('test.ini_tup')::jsonb ->> 'operacion_id')::bigint, 991002,
    pg_catalog.jsonb_build_object('id', 991002),
    current_setting('test.corr_tupla')::uuid)),
  'TK-89: finalizar devuelve false si la tupla usuario/empresa de la fila ya no calza con la conexion');
UPDATE private.conexiones_mcp
   SET usuario_id = current_setting('test.rrhh')::uuid
 WHERE id = current_setting('test.c_ok')::bigint;
SELECT ok((SELECT private.finalizar_operacion_mcp(
    (current_setting('test.ini_tup')::jsonb ->> 'operacion_id')::bigint, 991002,
    pg_catalog.jsonb_build_object('id', 991002),
    current_setting('test.corr_tupla')::uuid)),
  'TK-89: finalizar devuelve true cuando la tupla de la fila vuelve a calzar'
);

SAVEPOINT sp_vigencia;
SELECT set_config('test.ini_vig',
  (SELECT pg_catalog.to_jsonb(r)::text FROM private.iniciar_operacion_mcp(
     current_setting('test.c_ok')::bigint, 'guardar_dia_atomico',
     'atomica-vigencia-89', current_setting('test.huella1'),
     current_setting('test.corr_vig')::uuid, 'personal:escribir') AS r), true);
UPDATE private.conexiones_mcp
   SET estado = 'REVOCADA', revocado_en = statement_timestamp()
 WHERE id = current_setting('test.c_ok')::bigint;
SELECT ok((SELECT private.finalizar_operacion_mcp(
    (current_setting('test.ini_vig')::jsonb ->> 'operacion_id')::bigint, 991003,
    pg_catalog.jsonb_build_object('id', 991003),
    current_setting('test.corr_vig')::uuid)),
  'TK-89: finalizar no revalida la vigencia porque el inicio ya sostuvo el FOR SHARE');
ROLLBACK TO SAVEPOINT sp_vigencia;
SELECT is(
  (SELECT count(*) FROM private.conexion_mcp_operaciones
   WHERE clave_idempotencia = 'atomica-vigencia-89')::text || '/' ||
  (SELECT estado::text FROM private.conexiones_mcp
   WHERE id = current_setting('test.c_ok')::bigint),
  '0/ACTIVA', 'TK-89: tras revertir no queda la operacion y la conexion sigue activa'
);

SELECT * FROM finish();
ROLLBACK;
