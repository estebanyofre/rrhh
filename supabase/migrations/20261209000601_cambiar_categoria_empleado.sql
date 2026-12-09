CREATE FUNCTION private.cambiar_categoria_empleado(objetivo bigint, destino bigint, inicio date, motivo_cambio text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  empresa bigint;
  anterior record;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'categorias:administrar' = ANY(actor.permisos)
  ) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;

  -- Comparte el bloqueo del legajo con el cambio de unidad.
  SELECT f.empresa_id INTO empresa
  FROM public.empleados e
  JOIN public.formas_pago f ON f.id = e.forma_pago_default_id
  WHERE e.id = objetivo AND e.fecha_egreso IS NULL AND private.puede_leer_empleado(e.id, e.usuario_id)
  FOR UPDATE OF e;
  IF NOT FOUND THEN RETURN 'EMP-NO-ENCONTRADO'; END IF;

  SELECT ec.id, ec.vigente_desde INTO anterior
  FROM public.empleado_categorias ec
  WHERE ec.empleado_id = objetivo AND ec.vigente_hasta IS NULL;
  IF NOT FOUND OR inicio IS NULL OR inicio <= anterior.vigente_desde THEN
    RETURN 'EMP-VIGENCIA-SOLAPADA';
  END IF;

  PERFORM 1 FROM public.categorias c WHERE c.id = destino AND c.empresa_id = empresa AND c.activa FOR SHARE;
  IF NOT FOUND THEN RETURN 'EMP-CATEGORIA-NO-DISPONIBLE'; END IF;

  UPDATE public.empleado_categorias SET vigente_hasta = inicio - 1 WHERE id = anterior.id;
  INSERT INTO public.empleado_categorias (empleado_id, categoria_id, vigente_desde, motivo)
  VALUES (objetivo, destino, inicio, motivo_cambio);
  RETURN NULL;
EXCEPTION
  WHEN exclusion_violation OR unique_violation THEN RETURN 'EMP-VIGENCIA-SOLAPADA';
END;
$$;

REVOKE ALL ON FUNCTION private.cambiar_categoria_empleado(bigint, bigint, date, text)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.cambiar_categoria_empleado(bigint, bigint, date, text) TO rrhh_app;
