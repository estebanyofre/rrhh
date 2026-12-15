BEGIN;
SELECT plan(31);

-- TK-68: empresa, empleados (activo, dado de baja antes del feriado y ajeno) y actores.
INSERT INTO public.empresas (nombre) VALUES ('TK68 feriados');
SELECT set_config('test.empresa_tk68', (SELECT id::text FROM public.empresas WHERE nombre = 'TK68 feriados'), true);
INSERT INTO public.empresas (nombre) VALUES ('TK68 otra empresa');
SELECT set_config('test.empresa_ajena_tk68', (SELECT id::text FROM public.empresas WHERE nombre = 'TK68 otra empresa'), true);

INSERT INTO public.empleados (empresa_id, dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT current_setting('test.empresa_tk68')::bigint, '99168001', 'Activo', 'Feriado TK68', '2026-01-01', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.empresa_tk68')::bigint LIMIT 1;
SELECT set_config('test.emp_tk68', (SELECT id::text FROM public.empleados WHERE dni = '99168001'), true);
INSERT INTO public.empleados (empresa_id, dni, nombres, apellido, fecha_ingreso, fecha_egreso, forma_pago_default_id)
SELECT current_setting('test.empresa_tk68')::bigint, '99168002', 'Egresado', 'Feriado TK68', '2026-01-01', '2026-11-30', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.empresa_tk68')::bigint LIMIT 1;
SELECT set_config('test.emp_egresado_tk68', (SELECT id::text FROM public.empleados WHERE dni = '99168002'), true);
INSERT INTO public.empleados (empresa_id, dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
SELECT current_setting('test.empresa_ajena_tk68')::bigint, '99168003', 'Ajena', 'Feriado TK68', '2026-01-01', id
FROM public.formas_pago WHERE empresa_id = current_setting('test.empresa_ajena_tk68')::bigint LIMIT 1;
SELECT set_config('test.emp_ajena_tk68', (SELECT id::text FROM public.empleados WHERE dni = '99168003'), true);

-- TK-39: los actores sembrados actúan en la empresa de la prueba.
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT current_setting('test.empresa_tk68')::bigint, u.id, p.id, true, 'ACTIVA'
FROM public.usuarios u
JOIN public.perfiles p ON p.codigo = CASE u.id
  WHEN '00000000-0000-4000-8000-000000000102' THEN 'RRHH'
  WHEN '00000000-0000-4000-8000-000000000104' THEN 'JEFE_UNIDAD'
  ELSE 'EMPLEADO' END
WHERE u.id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000104',
               '00000000-0000-4000-8000-000000000105')
ON CONFLICT (empresa_id, usuario_id) DO UPDATE
  SET perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'ACTIVA';
DELETE FROM public.empresa_usuarios
WHERE usuario_id IN ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000104',
                     '00000000-0000-4000-8000-000000000105')
  AND empresa_id <> current_setting('test.empresa_tk68')::bigint;

SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);
SELECT set_config('app.empresa_id', current_setting('test.empresa_tk68'), true);

-- TK-68 · RN-LIQ-47 (UC-75): RRHH carga el feriado nacional; una fecha no se duplica aunque cambie el tipo.
SELECT is(private.guardar_calendario_empresa('2026-12-25'::date, 'Navidad', 'FERIADO_NACIONAL'::public.calendario_tipo),
  NULL, 'TK-68 · RN-LIQ-47: RRHH guarda el feriado nacional en el calendario de su empresa');
SELECT set_config('test.cal_tk68', (SELECT id::text FROM public.calendario_empresa
  WHERE fecha = '2026-12-25' AND empresa_id = current_setting('test.empresa_tk68')::bigint), true);
SELECT is(private.guardar_calendario_empresa('2026-12-25'::date, 'Otro nombre', 'DIA_NO_LABORABLE'::public.calendario_tipo),
  'FER-CALENDARIO-DUPLICADO', 'TK-68 · RN-LIQ-47: la misma fecha no se carga dos veces en la empresa');
SELECT is(private.guardar_calendario_empresa('2026-12-24'::date, 'Nochebuena', 'DIA_NO_LABORABLE'::public.calendario_tipo),
  NULL, 'TK-68 · RN-LIQ-47: RRHH guarda el día no laborable');
SELECT set_config('test.cal_nolaborable_tk68', (SELECT id::text FROM public.calendario_empresa
  WHERE fecha = '2026-12-24' AND empresa_id = current_setting('test.empresa_tk68')::bigint), true);
SELECT is(private.guardar_calendario_empresa('2026-12-31'::date, '   ', 'FERIADO_NACIONAL'::public.calendario_tipo),
  'FER-CALENDARIO-NOMBRE-REQUERIDO', 'TK-68 · RN-LIQ-47: el nombre del día es obligatorio');

-- TK-68 · RN-AUT-03: sin feriados:administrar no se carga el calendario.
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000105', true);
SELECT is(private.guardar_calendario_empresa('2026-12-31'::date, 'Fin de año', 'FERIADO_NACIONAL'::public.calendario_tipo),
  'AUT-SIN-PERMISO', 'TK-68 · RN-AUT-03: un empleado sin el permiso no carga el calendario');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);

-- TK-68 · RN-LIQ-47: la consulta del rango trae ambos días; corregir cambia nombre y tipo.
SELECT results_eq(
  $$ SELECT count(*) FROM jsonb_array_elements(
      private.consultar_calendario_empresa('2026-12-01'::date, '2026-12-31'::date)) d
      WHERE d->>'tipo' = 'FERIADO_NACIONAL' AND d->>'nombre' = 'Navidad' $$,
  $$ VALUES (1::bigint) $$,
  'TK-68 · RN-LIQ-47: el rango consulta el feriado nacional cargado');
SELECT is(private.corregir_calendario_empresa(current_setting('test.cal_nolaborable_tk68')::bigint,
    'Nochebuena asueto', 'DIA_NO_LABORABLE'::public.calendario_tipo),
  NULL, 'TK-68 · RN-LIQ-47: se corrige el nombre del día no laborable');

-- TK-68 · RN-LIQ-48 (UC-76): solo Admin/RRHH confirman; el jefe con horas:cargar no alcanza.
SELECT is(private.guardar_confirmacion_feriado(current_setting('test.emp_tk68')::bigint,
    current_setting('test.cal_tk68')::bigint,
    '[{"desde":480,"hasta":720}]'::jsonb, 'Turno mañana confirmado'),
  NULL, 'TK-68 · RN-LIQ-48: RRHH confirma el tramo efectivamente trabajado');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000104', true);
SELECT is(private.guardar_confirmacion_feriado(current_setting('test.emp_tk68')::bigint,
    current_setting('test.cal_tk68')::bigint, '[]'::jsonb, 'Intento del jefe'),
  'AUT-SIN-PERMISO', 'TK-68 · RN-LIQ-48: el jefe de unidad no confirma feriados aunque cargue horas');
SELECT set_config('app.usuario_id', '00000000-0000-4000-8000-000000000102', true);

-- TK-68 · RN-LIQ-48: la corrección reemplaza los tramos en una sola operación (turno 22:00–04:00).
SELECT is(private.guardar_confirmacion_feriado(current_setting('test.emp_tk68')::bigint,
    current_setting('test.cal_tk68')::bigint,
    '[{"desde":1320,"hasta":240}]'::jsonb, 'Corrección: entró 22:00 y salió 04:00'),
  NULL, 'TK-68 · RN-LIQ-48: RRHH corrige la confirmación con un tramo que cruza medianoche');
SELECT results_eq(
  $$ SELECT desde::text || '-' || hasta::text FROM public.feriado_confirmacion_tramos t
      JOIN public.feriado_confirmaciones c ON c.id = t.confirmacion_id
      WHERE c.empleado_id = current_setting('test.emp_tk68')::bigint $$,
  $$ VALUES ('1320-240') $$,
  'TK-68 · RN-LIQ-48: la corrección reemplazó los tramos anteriores');

-- TK-68 · RN-LIQ-48: confirmar sin tramos («no trabajó») no es lo mismo que no confirmar ninguna.
SELECT is(private.guardar_confirmacion_feriado(current_setting('test.emp_tk68')::bigint,
    current_setting('test.cal_tk68')::bigint, '[]'::jsonb, 'No trabajó el feriado'),
  NULL, 'TK-68 · RN-LIQ-48: se confirma que no trabajó, sin tramos');
SELECT is(
  (private.consultar_confirmacion_feriado(current_setting('test.emp_tk68')::bigint,
    current_setting('test.cal_tk68')::bigint)->'tramos')::text,
  '[]', 'TK-68 · RN-LIQ-48: la consulta distingue la confirmación vacía de la inexistente');
SELECT is(private.consultar_confirmacion_feriado(current_setting('test.emp_egresado_tk68')::bigint,
    current_setting('test.cal_tk68')::bigint),
  NULL, 'TK-68 · RN-LIQ-48: sin confirmación guardada la consulta devuelve null');

-- TK-68 · RN-LIQ-48: motivo obligatorio, tramos válidos y sin solapes; solo feriados nacionales.
SELECT is(private.guardar_confirmacion_feriado(current_setting('test.emp_tk68')::bigint,
    current_setting('test.cal_tk68')::bigint, '[]'::jsonb, '   '),
  'FER-CONFIRMACION-MOTIVO-REQUERIDO', 'TK-68 · RN-LIQ-48: confirmar o corregir exige motivo');
SELECT is(private.guardar_confirmacion_feriado(current_setting('test.emp_tk68')::bigint,
    current_setting('test.cal_tk68')::bigint, '[{"desde":480,"hasta":480}]'::jsonb, 'Vacío'),
  'FER-CONFIRMACION-TRAMO-INVALIDO', 'TK-68 · RN-LIQ-48: un tramo vacío se rechaza');
SELECT is(private.guardar_confirmacion_feriado(current_setting('test.emp_tk68')::bigint,
    current_setting('test.cal_tk68')::bigint,
    '[{"desde":480,"hasta":720},{"desde":600,"hasta":900}]'::jsonb, 'Solapados'),
  'FER-CONFIRMACION-TRAMO-SOLAPADO', 'TK-68 · RN-LIQ-48: dos tramos solapados se rechazan');
-- TK-68: un tramo sin `desde`, con `desde` null, como texto o con un número
-- que desborda `integer` se rechaza con el mismo código, sin error de la base.
-- (El `IF` con NULL no entraba y el cast posterior explotaba afuera del contrato.)
SELECT is(private.guardar_confirmacion_feriado(current_setting('test.emp_tk68')::bigint,
    current_setting('test.cal_tk68')::bigint, '[{"hasta":720}]'::jsonb, 'Sin desde'),
  'FER-CONFIRMACION-TRAMO-INVALIDO', 'TK-68 · RN-LIQ-48: un tramo sin desde se rechaza');
SELECT is(private.guardar_confirmacion_feriado(current_setting('test.emp_tk68')::bigint,
    current_setting('test.cal_tk68')::bigint, '[{"desde":null,"hasta":720}]'::jsonb, 'Desde null'),
  'FER-CONFIRMACION-TRAMO-INVALIDO', 'TK-68 · RN-LIQ-48: un tramo con desde null se rechaza');
SELECT is(private.guardar_confirmacion_feriado(current_setting('test.emp_tk68')::bigint,
    current_setting('test.cal_tk68')::bigint, '[{"desde":"480","hasta":720}]'::jsonb, 'Desde texto'),
  'FER-CONFIRMACION-TRAMO-INVALIDO', 'TK-68 · RN-LIQ-48: un tramo con desde como texto se rechaza');
SELECT is(private.guardar_confirmacion_feriado(current_setting('test.emp_tk68')::bigint,
    current_setting('test.cal_tk68')::bigint, '[{"desde":99999999999999999999,"hasta":720}]'::jsonb, 'Desborda'),
  'FER-CONFIRMACION-TRAMO-INVALIDO', 'TK-68 · RN-LIQ-48: un tramo que desborda integer se rechaza sin romper la base');
-- TK-103 · RN-LIQ-48 extendido (UC-76): la confirmación de tramos también rige un día no laborable.
SELECT is(private.guardar_confirmacion_feriado(current_setting('test.emp_tk68')::bigint,
    current_setting('test.cal_nolaborable_tk68')::bigint, '[{"desde":480,"hasta":720}]'::jsonb, 'No laborable'),
  NULL, 'TK-103 · RN-LIQ-48: la confirmación de tramos también rige un día no laborable');

-- TK-68 · RN-LIQ-48: el empleado debe ser de la empresa activa y estar activo en la fecha del feriado.
SELECT is(private.guardar_confirmacion_feriado(current_setting('test.emp_ajena_tk68')::bigint,
    current_setting('test.cal_tk68')::bigint, '[]'::jsonb, 'Ajena'),
  'EMP-NO-ENCONTRADO', 'TK-68 · RN-LIQ-48: un empleado de otra empresa no se confirma');
SELECT is(private.guardar_confirmacion_feriado(current_setting('test.emp_egresado_tk68')::bigint,
    current_setting('test.cal_tk68')::bigint, '[]'::jsonb, 'Egresado antes'),
  'FER-CONFIRMACION-EMPLEADO-INACTIVO', 'TK-68 · RN-LIQ-48: quien no estaba activo en la fecha no se confirma');
SELECT is(private.guardar_confirmacion_feriado(current_setting('test.emp_tk68')::bigint,
    999999999::bigint, '[]'::jsonb, 'Inexistente'),
  'FER-CALENDARIO-NO-ENCONTRADO', 'TK-68 · RN-LIQ-47: un día inexistente no se confirma');

-- TK-68 · RN-LIQ-47: un día con confirmaciones no se elimina ni cambia de tipo; sin confirmaciones, sí.
SELECT is(private.eliminar_calendario_empresa(current_setting('test.cal_tk68')::bigint),
  'FER-CALENDARIO-CON-CONFIRMACIONES', 'TK-68 · RN-LIQ-47: el feriado con confirmaciones no se elimina');
SELECT is(private.corregir_calendario_empresa(current_setting('test.cal_tk68')::bigint,
    'Navidad', 'DIA_NO_LABORABLE'::public.calendario_tipo),
  'FER-CALENDARIO-CON-CONFIRMACIONES', 'TK-68 · RN-LIQ-47: el feriado confirmado no pasa a no laborable');
-- TK-103: el día no laborable ya tiene confirmación (arriba), así que queda bloqueado igual que el feriado.
SELECT is(private.eliminar_calendario_empresa(current_setting('test.cal_nolaborable_tk68')::bigint),
  'FER-CALENDARIO-CON-CONFIRMACIONES', 'TK-103 · RN-LIQ-47: el día no laborable confirmado tampoco se elimina');

-- TK-68 · contrato de consumo: el rango resuelve el calendario de la empresa activa para liquidar.
SELECT results_eq(
  $$ SELECT count(*) FROM jsonb_array_elements(
      private.calendario_empresa_en_rango('2026-12-01'::date, '2026-12-31'::date)) d
      WHERE d->>'fecha' = '2026-12-25' AND d->>'tipo' = 'FERIADO_NACIONAL' $$,
  $$ VALUES (1::bigint) $$,
  'TK-68 · RN-LIQ-47: el consumo por rango devuelve el feriado nacional de la empresa');

-- TK-68 · RN-AUT-04: aislamiento por empresa — un feriado de otra empresa no se ve.
INSERT INTO public.calendario_empresa (empresa_id, fecha, nombre, tipo)
VALUES (current_setting('test.empresa_ajena_tk68')::bigint, '2026-12-25'::date, 'Navidad ajena',
  'FERIADO_NACIONAL'::public.calendario_tipo);
SELECT results_eq(
  $$ SELECT count(*) FROM jsonb_array_elements(
      private.consultar_calendario_empresa('2026-12-01'::date, '2026-12-31'::date)) d
      WHERE d->>'nombre' = 'Navidad ajena' $$,
  $$ VALUES (0::bigint) $$,
  'TK-68 · RN-AUT-04: el calendario de otra empresa no se ve desde la empresa activa');

-- TK-68 · RN-AUD-02: calendario y confirmaciones quedan auditados.
SELECT ok(
  (SELECT count(*) >= 3 FROM public.auditoria_eventos
      WHERE entidad IN ('calendario_empresa', 'feriado_confirmaciones', 'feriado_confirmacion_tramos')
        AND usuario_id = '00000000-0000-4000-8000-000000000102'::uuid),
  'TK-68 · RN-AUD-02: altas, correcciones y confirmaciones quedan auditadas');

SELECT * FROM finish();
ROLLBACK;
