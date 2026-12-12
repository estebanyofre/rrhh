-- TK-43 (ADR 0016, UC-61 a UC-64, RN-AUT-11/RN-AUT-15): el super admin
-- administra los usuarios y las membresias de todas las empresas sin abrirle
-- datos de negocio. Todas las funciones exigen private.es_super_admin(),
-- no dependen de app.empresa_id y se otorgan solo a rrhh_app. Ninguna opera
-- sobre otra cuenta de super admin.

CREATE OR REPLACE FUNCTION private.listar_usuarios_plataforma(empresa bigint DEFAULT NULL)
RETURNS TABLE (
  id uuid, nombre text, nombres text, apellido text, email text,
  empresa_id bigint, empresa_nombre text, perfil text, unidades text[], unidades_ids bigint[],
  activo boolean, estado text, ultimo_acceso_en text
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT u.id,
    coalesce(nullif(trim(u.nombres || ' ' || u.apellido), ''), u.email),
    u.nombres, u.apellido, u.email,
    e.id, e.nombre, p.codigo,
    ARRAY(
      SELECT un.nombre
      FROM public.usuario_unidad_negocio AS asignacion
      JOIN public.unidades_negocio AS un ON un.id = asignacion.unidad_negocio_id
      WHERE asignacion.usuario_id = u.id AND asignacion.empresa_id = m.empresa_id
      ORDER BY un.codigo, un.id
    ),
    ARRAY(
      SELECT asignacion.unidad_negocio_id
      FROM public.usuario_unidad_negocio AS asignacion
      WHERE asignacion.usuario_id = u.id AND asignacion.empresa_id = m.empresa_id
      ORDER BY asignacion.unidad_negocio_id
    ),
    m.activo, m.estado::text, coalesce(a.last_sign_in_at, m.ultimo_acceso_en)::text
  FROM public.usuarios AS u
  JOIN public.empresa_usuarios AS m ON m.usuario_id = u.id
  JOIN public.empresas AS e ON e.id = m.empresa_id
  JOIN public.perfiles AS p ON p.id = m.perfil_id
  LEFT JOIN auth.users AS a ON a.id = u.id
  WHERE private.es_super_admin()
    AND (empresa IS NULL OR m.empresa_id = empresa)
  ORDER BY e.nombre, u.apellido, u.nombres, u.id
$$;
REVOKE ALL ON FUNCTION private.listar_usuarios_plataforma(bigint)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.listar_usuarios_plataforma(bigint) TO rrhh_app;

CREATE OR REPLACE FUNCTION private.listar_unidades_empresa(empresa bigint)
RETURNS TABLE (id bigint, codigo text, nombre text, activa boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT un.id, un.codigo, un.nombre, un.activa
  FROM public.unidades_negocio AS un
  WHERE private.es_super_admin() AND un.empresa_id = empresa
  ORDER BY un.codigo, un.id
$$;
REVOKE ALL ON FUNCTION private.listar_unidades_empresa(bigint)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.listar_unidades_empresa(bigint) TO rrhh_app;

CREATE OR REPLACE FUNCTION private.cambiar_estado_membresia(empresa bigint, objetivo uuid, nuevo_activo boolean)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT private.es_super_admin() THEN RETURN 'AUT-SIN-PERMISO'; END IF;
  IF EXISTS (SELECT 1 FROM public.usuarios u WHERE u.id = objetivo AND u.es_super_admin) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  UPDATE public.empresa_usuarios AS m
    SET activo = nuevo_activo, actualizado_en = statement_timestamp()
    WHERE m.empresa_id = empresa AND m.usuario_id = objetivo
      AND m.activo IS DISTINCT FROM nuevo_activo;
  IF NOT FOUND AND NOT EXISTS (
    SELECT 1 FROM public.empresa_usuarios m
    WHERE m.empresa_id = empresa AND m.usuario_id = objetivo
  ) THEN
    RETURN 'USR-NO-MIEMBRO';
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION private.cambiar_estado_membresia(bigint, uuid, boolean)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.cambiar_estado_membresia(bigint, uuid, boolean) TO rrhh_app;

CREATE OR REPLACE FUNCTION private.modificar_perfil_y_alcance_plataforma(
  empresa bigint, objetivo uuid, nuevo_perfil text, unidades bigint[]
)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  destino bigint;
BEGIN
  IF NOT private.es_super_admin() THEN RETURN 'AUT-SIN-PERMISO'; END IF;
  IF EXISTS (SELECT 1 FROM public.usuarios u WHERE u.id = objetivo AND u.es_super_admin) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF nuevo_perfil = 'JEFE_UNIDAD' AND coalesce(cardinality(unidades), 0) = 0 THEN
    RETURN 'USR-JEFE-SIN-UNIDAD';
  END IF;
  SELECT p.id INTO destino FROM public.perfiles p WHERE p.codigo = nuevo_perfil AND p.activo;
  IF NOT FOUND THEN RETURN 'AUT-PERMISO-INSUFICIENTE'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.empresa_usuarios m
    WHERE m.empresa_id = empresa AND m.usuario_id = objetivo
  ) THEN
    RETURN 'USR-NO-MIEMBRO';
  END IF;
  IF nuevo_perfil = 'JEFE_UNIDAD' AND EXISTS (
    SELECT 1 FROM unnest(unidades) AS u(unidad)
    WHERE NOT EXISTS (
      SELECT 1 FROM public.unidades_negocio un
      WHERE un.id = u.unidad AND un.empresa_id = empresa
    )
  ) THEN
    RETURN 'AUT-FUERA-DE-ALCANCE';
  END IF;

  UPDATE public.empresa_usuarios
    SET perfil_id = destino, actualizado_en = statement_timestamp()
    WHERE empresa_id = empresa AND usuario_id = objetivo;
  DELETE FROM public.usuario_unidad_negocio
    WHERE empresa_id = empresa AND usuario_id = objetivo;
  IF nuevo_perfil = 'JEFE_UNIDAD' THEN
    INSERT INTO public.usuario_unidad_negocio (empresa_id, usuario_id, unidad_negocio_id)
    SELECT DISTINCT empresa, objetivo, unidad FROM unnest(unidades) AS u(unidad);
  END IF;
  RETURN NULL;
EXCEPTION
  WHEN foreign_key_violation OR not_null_violation THEN RETURN 'AUT-FUERA-DE-ALCANCE';
END;
$$;
REVOKE ALL ON FUNCTION private.modificar_perfil_y_alcance_plataforma(bigint, uuid, text, bigint[])
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.modificar_perfil_y_alcance_plataforma(bigint, uuid, text, bigint[]) TO rrhh_app;

CREATE OR REPLACE FUNCTION private.editar_nombre_usuario(objetivo uuid, nuevos_nombres text, nuevo_apellido text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT private.es_super_admin() THEN RETURN 'AUT-SIN-PERMISO'; END IF;
  IF coalesce(btrim(nuevos_nombres), '') = '' OR coalesce(btrim(nuevo_apellido), '') = '' THEN
    RETURN 'USR-NOMBRE-VACIO';
  END IF;
  IF EXISTS (SELECT 1 FROM public.usuarios u WHERE u.id = objetivo AND u.es_super_admin) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.empresa_usuarios m WHERE m.usuario_id = objetivo
  ) THEN
    RETURN 'USR-NO-MIEMBRO';
  END IF;
  UPDATE public.usuarios
    SET nombres = btrim(nuevos_nombres), apellido = btrim(nuevo_apellido),
        actualizado_en = statement_timestamp()
    WHERE id = objetivo;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION private.editar_nombre_usuario(uuid, text, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.editar_nombre_usuario(uuid, text, text) TO rrhh_app;

CREATE OR REPLACE FUNCTION private.correo_para_recuperacion_plataforma(objetivo uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT u.email
  FROM public.usuarios AS u
  WHERE u.id = objetivo AND private.es_super_admin() AND NOT u.es_super_admin
    AND EXISTS (
      SELECT 1 FROM public.empresa_usuarios AS m WHERE m.usuario_id = u.id
    )
$$;
REVOKE ALL ON FUNCTION private.correo_para_recuperacion_plataforma(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.correo_para_recuperacion_plataforma(uuid) TO rrhh_app;
