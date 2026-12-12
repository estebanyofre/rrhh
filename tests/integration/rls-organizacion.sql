-- Ejecutar únicamente contra una base local de pruebas como administrador.
-- Las filas y los cambios de rol se revierten al terminar.
BEGIN;
INSERT INTO auth.users (id, email) VALUES
  ('11111111-1111-4111-8111-111111111111', 'rls-activo@example.invalid'),
  ('22222222-2222-4222-8222-222222222222', 'rls-inactivo@example.invalid');
INSERT INTO public.perfiles (codigo, nombre) VALUES ('RLS_TEST', 'Prueba');
INSERT INTO public.usuarios (id, email, activo)
VALUES
  ('11111111-1111-4111-8111-111111111111', 'rls-activo@example.invalid', true),
  ('22222222-2222-4222-8222-222222222222', 'rls-inactivo@example.invalid', false);
INSERT INTO public.empresas (nombre) VALUES ('Empresa prueba RLS');
-- TK-39: el perfil vive en la membresia de esa empresa.
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT e.id, u.id, p.id, true, 'ACTIVA'
FROM public.empresas e
JOIN public.usuarios u ON u.id IN ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222')
JOIN public.perfiles p ON p.codigo = 'RLS_TEST'
WHERE e.nombre = 'Empresa prueba RLS';
INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre)
SELECT id, 'RLS_TEST', 'Unidad prueba RLS'
FROM public.empresas WHERE nombre = 'Empresa prueba RLS';

SET LOCAL ROLE rrhh_app;
DO $$
BEGIN
  IF (SELECT count(*) FROM public.unidades_negocio WHERE codigo = 'RLS_TEST') <> 0 THEN
    RAISE EXCEPTION 'Sin contexto no debe haber lectura';
  END IF;
END $$;
SELECT set_config('app.usuario_id', '11111111-1111-4111-8111-111111111111', true);
DO $$
BEGIN
  IF (SELECT count(*) FROM public.unidades_negocio WHERE codigo = 'RLS_TEST') <> 1 THEN
    RAISE EXCEPTION 'Usuario activo debe poder leer la unidad';
  END IF;
  IF (SELECT count(*) FROM public.empresas WHERE nombre = 'Empresa prueba RLS') <> 1 THEN
    RAISE EXCEPTION 'Usuario activo debe poder leer la empresa';
  END IF;
  IF has_table_privilege(current_user, 'public.unidades_negocio', 'INSERT') THEN
    RAISE EXCEPTION 'El rol no debe poder escribir unidades todavía';
  END IF;
END $$;
SELECT set_config('app.usuario_id', '22222222-2222-4222-8222-222222222222', true);
DO $$
BEGIN
  IF (SELECT count(*) FROM public.unidades_negocio WHERE codigo = 'RLS_TEST') <> 0 THEN
    RAISE EXCEPTION 'Usuario inactivo no debe leer unidades';
  END IF;
END $$;
SELECT set_config('app.usuario_id', '33333333-3333-4333-8333-333333333333', true);
DO $$
BEGIN
  IF (SELECT count(*) FROM public.empresas WHERE nombre = 'Empresa prueba RLS') <> 0 THEN
    RAISE EXCEPTION 'Usuario inexistente no debe leer empresas';
  END IF;
END $$;
SELECT set_config('app.usuario_id', 'no-es-un-uuid', true);
DO $$
BEGIN
  IF (SELECT count(*) FROM public.empresas WHERE nombre = 'Empresa prueba RLS') <> 0 THEN
    RAISE EXCEPTION 'Identidad inválida no debe leer empresas';
  END IF;
END $$;
RESET ROLE;
UPDATE public.perfiles SET activo = false WHERE codigo = 'RLS_TEST';

-- UC-40: la edición de la empresa exige organizacion:administrar (política empresas_edicion).
INSERT INTO public.perfiles (codigo, nombre) VALUES ('RLS_ORG', 'Prueba organización');
INSERT INTO public.perfil_permisos (perfil_id, permiso_id)
SELECT p.id, perm.id FROM public.perfiles p
JOIN public.permisos perm ON perm.codigo = 'organizacion:administrar'
WHERE p.codigo = 'RLS_ORG'
ON CONFLICT DO NOTHING;
UPDATE public.empresa_usuarios
SET perfil_id = (SELECT id FROM public.perfiles WHERE codigo = 'RLS_ORG')
WHERE usuario_id = '11111111-1111-4111-8111-111111111111';
SET LOCAL ROLE rrhh_app;
SELECT set_config('app.usuario_id', '11111111-1111-4111-8111-111111111111', true);
DO $$
BEGIN
  UPDATE public.empresas SET nombre_fantasia = 'Fantasía editada'
  WHERE nombre = 'Empresa prueba RLS';
  IF NOT FOUND THEN RAISE EXCEPTION 'Con organizacion:administrar debe editar la empresa'; END IF;
END $$;
RESET ROLE;
-- El mismo usuario, ahora activo y con perfil EMPLEADO: activo no basta sin el permiso.
UPDATE public.usuarios SET activo = true
WHERE id::text = '22222222-2222-4222-8222-222222222222';
UPDATE public.empresa_usuarios
SET perfil_id = (SELECT id FROM public.perfiles WHERE codigo = 'EMPLEADO')
WHERE usuario_id::text = '22222222-2222-4222-8222-222222222222';
SET LOCAL ROLE rrhh_app;
SELECT set_config('app.usuario_id', '22222222-2222-4222-8222-222222222222', true);
DO $$
BEGIN
  UPDATE public.empresas SET nombre = 'Cambiada sin permiso' WHERE nombre = 'Empresa prueba RLS';
  IF FOUND THEN RAISE EXCEPTION 'Sin organizacion:administrar no debe editar la empresa'; END IF;
END $$;
DO $$
BEGIN
  IF (SELECT nombre_fantasia FROM public.empresas WHERE nombre = 'Empresa prueba RLS')
     IS DISTINCT FROM 'Fantasía editada' THEN
    RAISE EXCEPTION 'La edición con permiso debe haber quedado guardada';
  END IF;
  IF has_table_privilege(current_user, 'public.empresas', 'INSERT') THEN
    RAISE EXCEPTION 'El rol no debe insertar empresas directo: va por private.registrar_empresa';
  END IF;
END $$;
RESET ROLE;
ROLLBACK;
