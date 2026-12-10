CREATE FUNCTION private.confirmar_pago_planilla(periodo bigint, fecha date)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actual public.planillas%ROWTYPE;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() a WHERE a.usuario_activo AND a.perfil_activo
      AND 'planilla:pagar' = ANY(a.permisos)
  ) THEN RETURN 'AUT-SIN-PERMISO'; END IF;
  IF fecha IS NULL OR NOT isfinite(fecha) THEN RETURN 'LIQ-FECHA-PAGO-INVALIDA'; END IF;
  SELECT p.* INTO actual FROM public.planillas p WHERE p.periodo_id = periodo FOR UPDATE;
  IF NOT FOUND THEN RETURN 'LIQ-PERIODO-INVALIDO'; END IF;
  IF actual.estado <> 'ENVIADA_A_FINANZAS' THEN RETURN 'LIQ-TRANSICION-INVALIDA'; END IF;

  UPDATE public.planillas SET estado = 'PAGADA', pagada_en = fecha WHERE id = actual.id;
  RETURN NULL;
END;
$$;

CREATE FUNCTION private.ultimo_dia_periodo_pagado(origen text, objetivo bigint)
RETURNS date
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  permiso text := CASE origen WHEN 'CATEGORIA' THEN 'categorias:administrar' WHEN 'CONCEPTO' THEN 'conceptos:administrar' END;
  empresa bigint;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() a WHERE a.usuario_activo AND a.perfil_activo AND permiso = ANY(a.permisos)
  ) THEN RAISE EXCEPTION USING ERRCODE = '42501', MESSAGE = 'AUT-SIN-PERMISO'; END IF;
  IF origen = 'CATEGORIA' THEN
    SELECT empresa_id INTO empresa FROM public.categorias WHERE id = objetivo;
  ELSE
    SELECT empresa_id INTO empresa FROM public.conceptos WHERE id = objetivo;
  END IF;
  RETURN (SELECT max(pe.fecha_hasta) FROM public.periodos_liquidacion pe
    JOIN public.planillas p ON p.periodo_id = pe.id
    WHERE pe.empresa_id = empresa AND p.estado = 'PAGADA');
END;
$$;

CREATE FUNCTION private.proteger_falta_periodo_pagado()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  periodo record;
  empleado_nuevo bigint;
  desde_nueva date;
  hasta_nueva date;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    empleado_nuevo := NEW.empleado_id;
    desde_nueva := NEW.fecha_desde;
    hasta_nueva := NEW.fecha_hasta;
  END IF;
  -- Incluye períodos aún sin planilla para serializar con su primera generación.
  PERFORM pe.id FROM public.periodos_liquidacion pe
  WHERE EXISTS (
    SELECT 1 FROM public.empleados e JOIN public.formas_pago fp ON fp.id = e.forma_pago_default_id
    WHERE fp.empresa_id = pe.empresa_id AND (
      (e.id = OLD.empleado_id AND pe.fecha_desde <= OLD.fecha_hasta AND pe.fecha_hasta >= OLD.fecha_desde)
      OR (e.id = empleado_nuevo AND pe.fecha_desde <= hasta_nueva AND pe.fecha_hasta >= desde_nueva)
    )
  )
  ORDER BY pe.id FOR NO KEY UPDATE OF pe;
  -- Serializa con el cierre y con el recálculo de otras faltas del mismo período.
  FOR periodo IN
    SELECT p.estado FROM public.planillas p
    JOIN public.periodos_liquidacion pe ON pe.id = p.periodo_id
    WHERE EXISTS (
      SELECT 1 FROM public.empleados e JOIN public.formas_pago fp ON fp.id = e.forma_pago_default_id
      WHERE fp.empresa_id = pe.empresa_id AND (
        (e.id = OLD.empleado_id AND pe.fecha_desde <= OLD.fecha_hasta AND pe.fecha_hasta >= OLD.fecha_desde)
        OR (e.id = empleado_nuevo AND pe.fecha_desde <= hasta_nueva AND pe.fecha_hasta >= desde_nueva)
      )
    )
    ORDER BY p.id FOR UPDATE OF p
  LOOP
    IF periodo.estado = 'PAGADA' THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'FAL-PERIODO-PAGADO';
    END IF;
  END LOOP;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER proteger_falta_periodo_pagado
BEFORE UPDATE OR DELETE ON public.faltas
FOR EACH ROW EXECUTE FUNCTION private.proteger_falta_periodo_pagado();

REVOKE ALL ON FUNCTION private.confirmar_pago_planilla(bigint, date),
  private.ultimo_dia_periodo_pagado(text, bigint), private.proteger_falta_periodo_pagado()
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.confirmar_pago_planilla(bigint, date), private.ultimo_dia_periodo_pagado(text, bigint)
  TO rrhh_app;
