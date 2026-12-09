BEGIN;
SELECT plan(7);
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000102';
SELECT is(private.modificar_perfil_y_alcance(
  '00000000-0000-4000-8000-000000000104', 'EMPLEADO', ARRAY[]::bigint[]
), 'AUT-PERMISO-INSUFICIENTE', 'UC-03: RRHH no puede modificar el perfil');
SET LOCAL app.usuario_id = '00000000-0000-4000-8000-000000000101';
SELECT is(private.modificar_perfil_y_alcance(
  '00000000-0000-4000-8000-000000000104', 'JEFE_UNIDAD', ARRAY[]::bigint[]
), 'USR-JEFE-SIN-UNIDAD', 'RN-AUT-05: rechaza dejar a un jefe sin unidades');
SELECT is(private.modificar_perfil_y_alcance(
  '00000000-0000-4000-8000-000000000104', 'JEFE_UNIDAD', ARRAY[-1]::bigint[]
), 'AUT-FUERA-DE-ALCANCE', 'UC-03: rechaza una unidad inexistente');
SELECT is((SELECT array_agg(un.codigo) FROM public.usuario_unidad_negocio a
  JOIN public.unidades_negocio un ON un.id = a.unidad_negocio_id
  WHERE a.usuario_id = '00000000-0000-4000-8000-000000000104'),
  ARRAY['DEP'], 'El rechazo conserva la unidad anterior');
SELECT is(private.modificar_perfil_y_alcance(
  '00000000-0000-4000-8000-000000000104', 'JEFE_UNIDAD',
  ARRAY(SELECT id FROM public.unidades_negocio WHERE codigo = 'VEN')
), NULL::text, 'UC-03: ADMIN puede reemplazar las unidades');
SELECT is(private.modificar_perfil_y_alcance(
  '00000000-0000-4000-8000-000000000104', 'EMPLEADO', ARRAY[]::bigint[]
), NULL::text, 'UC-03: ADMIN puede cambiar el perfil');
SELECT ok(EXISTS (
  SELECT 1 FROM private.listar_usuarios()
  WHERE id = '00000000-0000-4000-8000-000000000104'
    AND perfil = 'EMPLEADO' AND unidades = ARRAY[]::text[]
), 'El cambio de perfil elimina el alcance anterior en la misma operación');
SELECT * FROM finish();
ROLLBACK;
