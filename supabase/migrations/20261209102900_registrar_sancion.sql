CREATE FUNCTION private.registrar_sancion(objetivo bigint, nivel bigint, hecho date, aplicacion date,
  titulo_sancion text, descripcion_sancion text DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor record;
  empleado record;
  meses integer;
  hoy date := (statement_timestamp() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario();
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
    OR NOT ('sanciones:registrar' = ANY(actor.permisos)) THEN RETURN 'AUT-SIN-PERMISO'; END IF;
  IF hecho IS NULL OR aplicacion IS NULL OR NOT isfinite(hecho) OR NOT isfinite(aplicacion)
    OR hecho > aplicacion OR aplicacion > hoy THEN RETURN 'SAN-FECHAS-INVALIDAS'; END IF;
  IF NULLIF(btrim(titulo_sancion), '') IS NULL THEN RETURN 'SAN-TITULO-REQUERIDO'; END IF;

  SELECT e.fecha_ingreso, e.fecha_egreso, f.empresa_id INTO empleado
  FROM public.empleados e JOIN public.formas_pago f ON f.id = e.forma_pago_default_id
  WHERE e.id = objetivo FOR SHARE OF e;
  IF NOT FOUND OR (actor.perfil = 'JEFE_UNIDAD' AND NOT EXISTS (
    SELECT 1 FROM public.empleado_unidad_negocio u
    WHERE u.empleado_id = objetivo AND u.unidad_negocio_id::text = ANY(actor.unidades)
      AND u.vigente_desde <= hoy AND (u.vigente_hasta IS NULL OR u.vigente_hasta >= hoy)
  )) THEN RETURN 'AUT-FUERA-DE-ALCANCE'; END IF;
  IF hecho < empleado.fecha_ingreso OR aplicacion > empleado.fecha_egreso THEN RETURN 'SAN-EMPLEADO-INACTIVO'; END IF;

  SELECT n.vigencia_meses INTO meses FROM public.niveles_sancion n
  WHERE n.id = nivel AND n.empresa_id = empleado.empresa_id AND n.activo FOR SHARE;
  IF NOT FOUND THEN RETURN 'AUT-FUERA-DE-ALCANCE'; END IF;

  INSERT INTO public.sanciones (empleado_id, nivel_sancion_id, fecha_hecho, fecha_aplicacion,
    titulo, descripcion, vencimiento_en, impuesta_por)
  VALUES (objetivo, nivel, hecho, aplicacion, btrim(titulo_sancion), NULLIF(btrim(descripcion_sancion), ''),
    (aplicacion + make_interval(months => meses))::date, actor.id);
  RETURN NULL;
END;
$$;

CREATE FUNCTION private.proteger_vencimiento_sancion()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION USING ERRCODE = '23514', CONSTRAINT = 'sanciones_vencimiento_inmutable',
    MESSAGE = 'El vencimiento de una sanción registrada no se puede modificar';
END;
$$;

CREATE TRIGGER sanciones_vencimiento_inmutable BEFORE UPDATE ON public.sanciones
FOR EACH ROW WHEN (OLD.vencimiento_en IS DISTINCT FROM NEW.vencimiento_en)
EXECUTE FUNCTION private.proteger_vencimiento_sancion();

REVOKE ALL ON FUNCTION private.registrar_sancion(bigint, bigint, date, date, text, text),
  private.proteger_vencimiento_sancion() FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.registrar_sancion(bigint, bigint, date, date, text, text) TO rrhh_app;
