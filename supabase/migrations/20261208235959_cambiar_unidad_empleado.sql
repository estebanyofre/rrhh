CREATE FUNCTION private.cambiar_unidad_empleado(objetivo bigint, destino bigint, inicio date, motivo_cambio text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  empresa bigint;
  anterior record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario();
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('personal:escribir' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF actor.perfil = 'JEFE_UNIDAD' AND NOT (destino::text = ANY(actor.unidades)) THEN
    RETURN 'AUT-FUERA-DE-ALCANCE';
  END IF;

  -- Todos los cambios de asignación del legajo se serializan sobre esta fila.
  SELECT f.empresa_id INTO empresa
  FROM public.empleados e
  JOIN public.formas_pago f ON f.id = e.forma_pago_default_id
  WHERE e.id = objetivo AND e.fecha_egreso IS NULL AND private.puede_leer_empleado(e.id, e.usuario_id)
  FOR UPDATE OF e;
  IF NOT FOUND THEN RETURN 'EMP-NO-ENCONTRADO'; END IF;

  SELECT u.id, u.vigente_desde INTO anterior
  FROM public.empleado_unidad_negocio u
  WHERE u.empleado_id = objetivo AND u.vigente_hasta IS NULL;
  IF NOT FOUND OR inicio IS NULL OR inicio <= anterior.vigente_desde THEN
    RETURN 'EMP-VIGENCIA-SOLAPADA';
  END IF;

  PERFORM 1 FROM public.unidades_negocio u WHERE u.id = destino AND u.empresa_id = empresa AND u.activa FOR SHARE;
  IF NOT FOUND THEN RETURN 'EMP-UNIDAD-NO-DISPONIBLE'; END IF;

  UPDATE public.empleado_unidad_negocio SET vigente_hasta = inicio - 1 WHERE id = anterior.id;
  INSERT INTO public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde, motivo)
  VALUES (objetivo, destino, inicio, motivo_cambio);
  RETURN NULL;
EXCEPTION
  WHEN exclusion_violation OR unique_violation THEN RETURN 'EMP-VIGENCIA-SOLAPADA';
END;
$$;

REVOKE ALL ON FUNCTION private.cambiar_unidad_empleado(bigint, bigint, date, text)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.cambiar_unidad_empleado(bigint, bigint, date, text) TO rrhh_app;
