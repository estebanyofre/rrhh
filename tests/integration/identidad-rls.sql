-- Ejecutar únicamente contra una base local de pruebas como administrador.
-- Las filas y los cambios de rol se revierten al terminar.
BEGIN;
INSERT INTO auth.users (id, email) VALUES
 ('44444444-4444-4444-8444-444444444444', 'contexto-a@example.invalid'),
 ('55555555-5555-4555-8555-555555555555', 'contexto-b@example.invalid');
INSERT INTO public.perfiles (codigo, nombre) VALUES
 ('CONTEXTO_A', 'Contexto A'),
 ('CONTEXTO_B', 'Contexto B');
INSERT INTO public.permisos (codigo, modulo, nombre) VALUES
 ('organizacion:administrar', 'organizacion', 'Administrar organización'),
 ('personal:leer', 'personal', 'Leer personal')
ON CONFLICT (codigo) DO NOTHING;
INSERT INTO public.perfil_permisos (perfil_id, permiso_id)
SELECT p.id, perm.id
FROM public.perfiles p
JOIN public.permisos perm ON perm.codigo = 'organizacion:administrar'
WHERE p.codigo = 'CONTEXTO_A';
INSERT INTO public.usuarios (id, email) VALUES
 ('44444444-4444-4444-8444-444444444444', 'contexto-a@example.invalid'),
 ('55555555-5555-4555-8555-555555555555', 'contexto-b@example.invalid');
INSERT INTO public.empresas (nombre) VALUES ('Empresa contexto');
-- TK-39: el perfil vive en la membresia de esa empresa.
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT e.id, u.id, p.id, true, 'ACTIVA'
FROM public.empresas e
JOIN public.usuarios u ON u.id IN ('44444444-4444-4444-8444-444444444444', '55555555-5555-4555-8555-555555555555')
JOIN public.perfiles p ON p.codigo = CASE u.id::text
  WHEN '44444444-4444-4444-8444-444444444444' THEN 'CONTEXTO_A'
  ELSE 'CONTEXTO_B' END
WHERE e.nombre = 'Empresa contexto';
INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre)
SELECT id, unido.codigo, unido.nombre
FROM public.empresas
CROSS JOIN (VALUES ('CTX_A', 'Unidad A'), ('CTX_B', 'Unidad B')) AS unido(codigo, nombre)
WHERE empresas.nombre = 'Empresa contexto';
INSERT INTO public.usuario_unidad_negocio (empresa_id, usuario_id, unidad_negocio_id)
SELECT e.id, '44444444-4444-4444-8444-444444444444', u.id
FROM public.unidades_negocio u
JOIN public.empresas e ON e.id = u.empresa_id AND e.nombre = 'Empresa contexto'
WHERE u.codigo IN ('CTX_A', 'CTX_B');

SET LOCAL ROLE rrhh_app;
DO $$
BEGIN
  IF (SELECT count(*) FROM private.contexto_usuario()) <> 0 THEN
    RAISE EXCEPTION 'Sin contexto no debe devolverse ningún usuario';
  END IF;
END $$;

SELECT set_config('app.usuario_id', '44444444-4444-4444-8444-444444444444', true);
DO $$
DECLARE
  fila record;
BEGIN
  SELECT * INTO fila FROM private.contexto_usuario();
  IF fila IS NULL THEN
    RAISE EXCEPTION 'El usuario activo debe tener contexto';
  END IF;
  IF fila.email <> 'contexto-a@example.invalid' OR fila.perfil <> 'CONTEXTO_A' THEN
    RAISE EXCEPTION 'El contexto no corresponde al usuario fijado';
  END IF;
  IF NOT fila.usuario_activo OR NOT fila.perfil_activo THEN
    RAISE EXCEPTION 'El contexto debe informar usuario y perfil activos';
  END IF;
  IF fila.permisos <> ARRAY['organizacion:administrar']::text[] THEN
    RAISE EXCEPTION 'Los permisos no son los del perfil: %', fila.permisos;
  END IF;
  IF cardinality(fila.unidades) <> 2 THEN
    RAISE EXCEPTION 'El alcance debe incluir las dos unidades asignadas: %', fila.unidades;
  END IF;
  IF has_table_privilege(current_user, 'public.usuarios', 'SELECT') THEN
    RAISE EXCEPTION 'El rol no debe leer directamente usuarios';
  END IF;
  IF has_table_privilege(current_user, 'public.permisos', 'SELECT') THEN
    RAISE EXCEPTION 'El rol no debe leer directamente permisos';
  END IF;
  IF has_table_privilege(current_user, 'public.usuarios', 'UPDATE') THEN
    RAISE EXCEPTION 'El rol no debe modificar usuarios';
  END IF;
END $$;

SELECT set_config('app.usuario_id', '55555555-5555-4555-8555-555555555555', true);
DO $$
DECLARE
  fila record;
BEGIN
  SELECT * INTO fila FROM private.contexto_usuario();
  IF fila.email <> 'contexto-b@example.invalid' OR fila.perfil <> 'CONTEXTO_B' THEN
    RAISE EXCEPTION 'No debe verse el contexto de otro usuario';
  END IF;
  IF cardinality(fila.permisos) <> 0 OR cardinality(fila.unidades) <> 0 THEN
    RAISE EXCEPTION 'Otro usuario no debe heredar permisos ni unidades';
  END IF;
END $$;

SELECT set_config('app.usuario_id', 'no-es-un-uuid', true);
DO $$
BEGIN
  IF (SELECT count(*) FROM private.contexto_usuario()) <> 0 THEN
    RAISE EXCEPTION 'Una identidad inválida no debe devolver contexto';
  END IF;
END $$;

RESET ROLE;
UPDATE public.usuarios SET activo = false WHERE id = '44444444-4444-4444-8444-444444444444';
SET LOCAL ROLE rrhh_app;
SELECT set_config('app.usuario_id', '44444444-4444-4444-8444-444444444444', true);
DO $$
DECLARE
  fila record;
BEGIN
  SELECT * INTO fila FROM private.contexto_usuario();
  IF fila.usuario_activo THEN
    RAISE EXCEPTION 'Un usuario inactivo debe informarse como inactivo';
  END IF;
END $$;
ROLLBACK;
