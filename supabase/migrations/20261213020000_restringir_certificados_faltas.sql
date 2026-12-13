-- TK-72: la misma autorización protege el listado y la emisión de enlaces.
CREATE OR REPLACE FUNCTION private.puede_leer_certificados_falta(objetivo bigint)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.faltas f
    JOIN public.empleados e ON e.id = f.empleado_id
    CROSS JOIN private.contexto_usuario() actor
    WHERE f.id = objetivo
      AND e.empresa_id = private.empresa_activa_id()
      AND actor.usuario_activo
      AND actor.perfil_activo
      AND actor.perfil IN ('ADMIN', 'RRHH')
      AND 'disciplina:leer' = ANY(actor.permisos)
  )
$$;
