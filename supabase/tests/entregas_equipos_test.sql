BEGIN;
SELECT plan(34);

INSERT INTO public.empresas (nombre) VALUES ('TK19 entregas');
SELECT set_config('test.empresa_k19',
  (SELECT id::text FROM public.empresas WHERE nombre = 'TK19 entregas'), true);

INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT '99222001', 'Ana', 'Entregas', '2020-01-01', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.empresa_k19')::bigint LIMIT 1;
INSERT INTO public.empleados (dni, nombres, apellido, fecha_ingreso, fecha_egreso, forma_pago_default_id)
SELECT '99222002', 'Beto', 'Baja', '2020-01-01', '2026-01-15', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.empresa_k19')::bigint LIMIT 1;
SELECT set_config('test.emp', (SELECT id::text FROM public.empleados WHERE dni = '99222001'), true);
SELECT set_config('test.emp_baja', (SELECT id::text FROM public.empleados WHERE dni = '99222002'), true);

-- La empresa de trabajo de las funciones es la primera empresa cargada; los
-- catálogos del test se crean ahí para no depender de otra empresa.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT is(private.crear_deposito('CEN19', 'Central 19'), NULL, 'UC-47: RRHH crea el depósito Central');
SELECT is(private.crear_deposito('TAL19', 'Taller 19'), NULL, 'UC-47: RRHH crea el depósito Taller');
SELECT is(private.guardar_articulo('{"codigo":"BOT19","nombre":"Botines","unidadMedida":"PARES","seguimiento":"CANTIDAD","requiereDevolucion":true,"renovacionMeses":3,"variantes":["41","42"]}'::jsonb),
  NULL, 'UC-47: RRHH guarda el artículo con variantes');
SELECT is(private.guardar_articulo('{"codigo":"ACC19","nombre":"Accesorio retornable","unidadMedida":"UNIDADES","seguimiento":"CANTIDAD","requiereDevolucion":true,"renovacionMeses":null,"variantes":[]}'::jsonb),
  NULL, 'UC-47: RRHH guarda un accesorio sin plazo ni variantes');
SELECT is(private.guardar_articulo('{"codigo":"NBK19","nombre":"Notebook","unidadMedida":"UNIDADES","seguimiento":"UNIDAD","requiereDevolucion":true,"renovacionMeses":null,"variantes":[]}'::jsonb),
  NULL, 'UC-47: RRHH guarda un artículo por unidad');
SELECT set_config('test.dep_cen', (SELECT id::text FROM public.depositos WHERE codigo = 'CEN19'), true);
SELECT set_config('test.dep_tal', (SELECT id::text FROM public.depositos WHERE codigo = 'TAL19'), true);
SELECT set_config('test.bot', (SELECT id::text FROM public.articulos WHERE codigo = 'BOT19'), true);
SELECT set_config('test.acc', (SELECT id::text FROM public.articulos WHERE codigo = 'ACC19'), true);
SELECT set_config('test.nbk', (SELECT id::text FROM public.articulos WHERE codigo = 'NBK19'), true);
SELECT set_config('test.v41', (SELECT id::text FROM public.articulo_variantes WHERE articulo_id = current_setting('test.bot')::bigint AND codigo = '41'), true);
SELECT set_config('test.v42', (SELECT id::text FROM public.articulo_variantes WHERE articulo_id = current_setting('test.bot')::bigint AND codigo = '42'), true);

-- UC-48: stock inicial por depósito y variante (Demo 1).
SELECT is(private.mover_stock(jsonb_build_object('tipo','INGRESO','depositoId',current_setting('test.dep_cen')::bigint,'articuloId',current_setting('test.bot')::bigint,'varianteId',current_setting('test.v42')::bigint,'cantidad',1,'fecha','2026-03-01')),
  NULL, 'RN-EQU-01: ingreso del 42 en Central');
SELECT is(private.mover_stock(jsonb_build_object('tipo','INGRESO','depositoId',current_setting('test.dep_tal')::bigint,'articuloId',current_setting('test.bot')::bigint,'varianteId',current_setting('test.v42')::bigint,'cantidad',3,'fecha','2026-03-01')),
  NULL, 'RN-EQU-01: ingreso del 42 en Taller');
SELECT is(private.mover_stock(jsonb_build_object('tipo','INGRESO','depositoId',current_setting('test.dep_cen')::bigint,'articuloId',current_setting('test.bot')::bigint,'varianteId',current_setting('test.v41')::bigint,'cantidad',2,'fecha','2026-03-01')),
  NULL, 'RN-EQU-01: ingreso del 41 en Central');

-- UC-41/RN-EQU-02: entrega, saldos y reintento idempotente (Demo 1).
SELECT is((private.registrar_entrega(current_setting('test.emp')::bigint, '2026-03-10', 'k19-1', null, null,
  jsonb_build_array(jsonb_build_object('articuloId',current_setting('test.bot')::bigint,'varianteId',current_setting('test.v42')::bigint,'depositoId',current_setting('test.dep_cen')::bigint,'equipoId',null,'cantidad',1,'tipo','INICIAL','reiniciaPlazo',false)))).error,
  NULL, 'UC-49: la entrega se registra');
SELECT is((SELECT cantidad FROM public.existencias WHERE deposito_id = current_setting('test.dep_cen')::bigint AND variante_id = current_setting('test.v42')::bigint),
  0, 'Demo 1: Central queda en 0 del 42');
SELECT is((SELECT cantidad FROM public.existencias WHERE deposito_id = current_setting('test.dep_tal')::bigint AND variante_id = current_setting('test.v42')::bigint),
  3, 'Demo 1: Taller conserva sus 3 del 42');
SELECT is((SELECT cantidad FROM public.existencias WHERE deposito_id = current_setting('test.dep_cen')::bigint AND variante_id = current_setting('test.v41')::bigint),
  2, 'Demo 1: el talle 41 no se altera');
SELECT is((private.registrar_entrega(current_setting('test.emp')::bigint, '2026-03-10', 'k19-1', null, null,
  jsonb_build_array(jsonb_build_object('articuloId',current_setting('test.bot')::bigint,'varianteId',current_setting('test.v42')::bigint,'depositoId',current_setting('test.dep_cen')::bigint,'equipoId',null,'cantidad',1,'tipo','INICIAL','reiniciaPlazo',false)))).error,
  NULL, 'RN-EQU-02: el reintento con la misma clave no duplica');
SELECT is((SELECT count(*) FROM public.entregas WHERE empleado_id = current_setting('test.emp')::bigint), 1::bigint,
  'RN-EQU-02: sigue habiendo una sola entrega');

-- RN-EQU-02: stock insuficiente en la última unidad + reversión íntegra.
SELECT is((private.registrar_entrega(current_setting('test.emp')::bigint, '2026-03-11', 'k19-2', null, null,
  jsonb_build_array(jsonb_build_object('articuloId',current_setting('test.bot')::bigint,'varianteId',current_setting('test.v42')::bigint,'depositoId',current_setting('test.dep_cen')::bigint,'equipoId',null,'cantidad',1,'tipo','INICIAL','reiniciaPlazo',false)))).error,
  'EQU-STOCK-INSUFICIENTE', 'Demo 1: otra entrega desde Central se rechaza');

-- RN-EQU-08/09: renovación inicial, reemplazo que conserva y que reinicia (Demo 3).
SELECT is((SELECT l.proxima_renovacion_resultante::text FROM public.entrega_lineas l
    JOIN public.entregas e ON e.id = l.entrega_id WHERE e.empleado_id = current_setting('test.emp')::bigint),
  '2026-06-10', 'Demo 3: inicial 10/03/2026 con 3 meses vence el 10/06/2026');
SELECT is(private.mover_stock(jsonb_build_object('tipo','INGRESO','depositoId',current_setting('test.dep_tal')::bigint,'articuloId',current_setting('test.bot')::bigint,'varianteId',current_setting('test.v42')::bigint,'cantidad',2,'fecha','2026-04-01')),
  NULL, 'UC-48: reposición para el reemplazo');
SELECT is((private.registrar_entrega(current_setting('test.emp')::bigint, '2026-04-20', 'k19-3', 'rotura', null,
  jsonb_build_array(jsonb_build_object('articuloId',current_setting('test.bot')::bigint,'varianteId',current_setting('test.v42')::bigint,'depositoId',current_setting('test.dep_tal')::bigint,'equipoId',null,'cantidad',1,'tipo','REEMPLAZO_ANTICIPADO','motivo','rotura','reiniciaPlazo',false)))).error,
  NULL, 'RN-EQU-09: el reemplazo anticipado se registra');
SELECT is((SELECT l.proxima_renovacion_resultante::text FROM public.entrega_lineas l
    JOIN public.entregas e ON e.id = l.entrega_id WHERE e.clave_idempotencia = 'k19-3'),
  '2026-06-10', 'Demo 3: sin reiniciar conserva el 10/06/2026');
SELECT is((private.registrar_entrega(current_setting('test.emp')::bigint, '2026-04-20', 'k19-4', 'rotura', null,
  jsonb_build_array(jsonb_build_object('articuloId',current_setting('test.bot')::bigint,'varianteId',current_setting('test.v42')::bigint,'depositoId',current_setting('test.dep_tal')::bigint,'equipoId',null,'cantidad',1,'tipo','REEMPLAZO_ANTICIPADO','motivo','rotura','reiniciaPlazo',true)))).error,
  NULL, 'RN-EQU-09: el reemplazo con reinicio se registra');
SELECT is((SELECT l.proxima_renovacion_resultante::text FROM public.entrega_lineas l
    JOIN public.entregas e ON e.id = l.entrega_id WHERE e.clave_idempotencia = 'k19-4'),
  '2026-07-20', 'Demo 3: reiniciando da el 20/07/2026');
SELECT is(private.sumar_meses_equipos('2026-01-31', 1)::text, '2026-02-28',
  'RN-EQU-08: fin de mes válido al sumar meses');

-- UC-48/RN-EQU-12: traslado con salida y entrada vinculadas.
SELECT is(private.mover_stock(jsonb_build_object('tipo','TRASLADO','origenId',current_setting('test.dep_tal')::bigint,'destinoId',current_setting('test.dep_cen')::bigint,'articuloId',current_setting('test.bot')::bigint,'varianteId',current_setting('test.v42')::bigint,'cantidad',1,'fecha','2026-04-21')),
  NULL, 'RN-EQU-12: el traslado se confirma');

-- RN-EQU-04/05: equipo único, devolución dañada que no reingresa (Demo 2).
SELECT is(private.registrar_equipo(jsonb_build_object('articuloId',current_setting('test.nbk')::bigint,'depositoId',current_setting('test.dep_cen')::bigint,'codigoInterno','NB-19-1','marca','Test','modelo','X1')),
  NULL, 'RN-EQU-04: el equipo se registra por código interno');
SELECT set_config('test.eq', (SELECT id::text FROM public.equipos WHERE codigo_interno = 'NB-19-1'), true);
SELECT is(private.registrar_equipo(jsonb_build_object('articuloId',current_setting('test.nbk')::bigint,'depositoId',current_setting('test.dep_cen')::bigint,'codigoInterno','NB-19-1')),
  'EQU-CODIGO-DUPLICADO', 'RN-EQU-04: el código interno es único');
SELECT is((private.registrar_entrega(current_setting('test.emp')::bigint, '2026-04-22', 'k19-5', null, null,
  jsonb_build_array(jsonb_build_object('articuloId',current_setting('test.nbk')::bigint,'varianteId',null,'depositoId',current_setting('test.dep_cen')::bigint,'equipoId',current_setting('test.eq')::bigint,'cantidad',1,'tipo','INICIAL','reiniciaPlazo',false)))).error,
  NULL, 'UC-49: el equipo se entrega');
SELECT is((private.registrar_entrega(current_setting('test.emp')::bigint, '2026-04-23', 'k19-6', null, null,
  jsonb_build_array(jsonb_build_object('articuloId',current_setting('test.nbk')::bigint,'varianteId',null,'depositoId',current_setting('test.dep_cen')::bigint,'equipoId',current_setting('test.eq')::bigint,'cantidad',1,'tipo','INICIAL','reiniciaPlazo',false)))).error,
  'EQU-EQUIPO-NO-DISPONIBLE', 'Demo 2: no se asigna dos veces');
SELECT set_config('test.lin_eq', (SELECT l.id::text FROM public.entrega_lineas l JOIN public.entregas e ON e.id = l.entrega_id WHERE e.clave_idempotencia = 'k19-5'), true);
SELECT is(private.registrar_devolucion(current_setting('test.lin_eq')::bigint, '2026-05-01', 1, 'DANADA', current_setting('test.dep_cen')::bigint, null),
  NULL, 'Demo 2: se recibe el equipo dañado tras la entrega');
SELECT is((SELECT estado::text FROM public.equipos WHERE codigo_interno = 'NB-19-1'), 'NO_APTO',
  'Demo 2: lo dañado no queda disponible');

-- UC-47: la baja de un equipo no asignado lo retira; uno asignado no se baja.
SELECT is(private.baja_equipo(current_setting('test.eq')::bigint, 'obsoleto'), NULL,
  'UC-47: RRHH da de baja el equipo no apto');
SELECT is((SELECT estado::text || ':' || coalesce(motivo_baja, '') FROM public.equipos WHERE codigo_interno = 'NB-19-1'), 'BAJA:obsoleto',
  'UC-47: el equipo queda de baja con su motivo');
SELECT is(private.registrar_equipo(jsonb_build_object('articuloId',current_setting('test.nbk')::bigint,'depositoId',current_setting('test.dep_cen')::bigint,'codigoInterno','NB-19-2')),
  NULL, 'UC-47: se registra un segundo equipo para probar la baja');
SELECT set_config('test.eq2', (SELECT id::text FROM public.equipos WHERE codigo_interno = 'NB-19-2'), true);
SELECT is((private.registrar_entrega(current_setting('test.emp')::bigint, '2026-05-02', 'k19-7', null, null,
  jsonb_build_array(jsonb_build_object('articuloId',current_setting('test.nbk')::bigint,'varianteId',null,'depositoId',current_setting('test.dep_cen')::bigint,'equipoId',current_setting('test.eq2')::bigint,'cantidad',1,'tipo','INICIAL','reiniciaPlazo',false)))).error,
  NULL, 'UC-49: el segundo equipo se entrega');
SELECT is(private.baja_equipo(current_setting('test.eq2')::bigint, 'obsoleto'), 'EQU-EQUIPO-ASIGNADO',
  'UC-47: un equipo asignado no se puede dar de baja');

SELECT * FROM finish();
ROLLBACK;
