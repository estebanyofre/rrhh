CREATE FUNCTION private.formas_pago_planilla(periodo bigint)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() a WHERE a.usuario_activo AND a.perfil_activo
      AND 'planilla:generar' = ANY(a.permisos)
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'AUT-SIN-PERMISO';
  END IF;
  RETURN (
    SELECT jsonb_build_object(
      'activas', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'id', f.id, 'nombre', f.nombre, 'porcentajeRd', (f.porcentaje_rd * 100)::integer,
        'porcentajeMt', (f.porcentaje_mt * 100)::integer
      ) ORDER BY f.id) FROM public.formas_pago f WHERE f.empresa_id = pe.empresa_id AND f.activo), '[]'::jsonb),
      'lineas', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'empleadoId', l.empleado_id, 'elegida', CASE WHEN l.forma_pago_elegida THEN jsonb_build_object(
          'id', l.forma_pago_id, 'porcentajeRd', (l.porcentaje_rd * 100)::integer,
          'porcentajeMt', (l.porcentaje_mt * 100)::integer
        ) END
      )) FROM public.planillas p JOIN public.lineas_planilla l ON l.planilla_id = p.id
      WHERE p.periodo_id = pe.id), '[]'::jsonb)
    ) FROM public.periodos_liquidacion pe WHERE pe.id = periodo
  );
END;
$$;

REVOKE ALL ON FUNCTION private.formas_pago_planilla(bigint)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.formas_pago_planilla(bigint)
  TO rrhh_app;
