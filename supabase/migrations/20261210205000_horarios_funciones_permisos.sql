-- M2.1 · Horarios por empleado: funciones de escritura, lectura con alcance,
-- políticas RLS y auditoría (UC-41, RN-HOR-01 a RN-HOR-10).

CREATE FUNCTION private.guardar_horario_empleado(objetivo bigint, datos jsonb)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  empleado bigint;
  previo record;
  horario bigint;
  regla_id bigint;
  excepcion_id bigint;
  elemento jsonb;
  tramo jsonb;
  desde date;
  ciclo smallint;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('personal:escribir' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF actor.perfil NOT IN ('ADMIN', 'RRHH') THEN RETURN 'AUT-FUERA-DE-ALCANCE'; END IF;

  BEGIN
    desde := (datos->>'vigenteDesde')::date;
  EXCEPTION WHEN others THEN RETURN 'HOR-FECHA-INVALIDA';
  END;
  ciclo := (datos->>'semanasCiclo')::smallint;
  IF ciclo IS NULL OR ciclo < 1 OR ciclo > 26 THEN RETURN 'HOR-CICLO-INVALIDO'; END IF;

  SELECT e.id INTO empleado FROM public.empleados e WHERE e.id = objetivo;
  IF NOT FOUND THEN RETURN 'EMP-NO-ENCONTRADO'; END IF;

  -- RN-HOR-01: bloquea la vigencia abierta y la cierra el día previo; si la
  -- nueva empieza antes o el mismo día, se solapa. Si el insert de la nueva
  -- falla, la transacción revierte también el cierre.
  SELECT id, vigente_desde INTO previo FROM public.empleado_horarios
    WHERE empleado_id = empleado AND vigente_hasta IS NULL FOR UPDATE;
  IF FOUND THEN
    IF desde <= previo.vigente_desde THEN RETURN 'HOR-VIGENCIA-SOLAPADA'; END IF;
    UPDATE public.empleado_horarios SET vigente_hasta = desde - 1 WHERE id = previo.id;
  END IF;

  INSERT INTO public.empleado_horarios (empleado_id, vigente_desde, semanas_ciclo, motivo)
    VALUES (empleado, desde, ciclo, NULLIF(btrim(coalesce(datos->>'motivo', '')), ''))
    RETURNING id INTO horario;

  FOR elemento IN SELECT * FROM jsonb_array_elements(coalesce(datos->'reglasSemanales', '[]'::jsonb)) LOOP
    INSERT INTO public.empleado_horario_reglas (horario_id, tipo, dia_semana, semana_ciclo)
      VALUES (horario, 'SEMANAL', (elemento->>'diaSemana')::smallint, (elemento->>'semanaCiclo')::smallint)
      RETURNING id INTO regla_id;
    FOR tramo IN SELECT * FROM jsonb_array_elements(coalesce(elemento->'tramos', '[]'::jsonb)) LOOP
      INSERT INTO public.empleado_horario_tramos (regla_id, minuto_desde, minuto_hasta)
        VALUES (regla_id, (tramo->>'desde')::smallint, (tramo->>'hasta')::smallint);
    END LOOP;
  END LOOP;

  FOR elemento IN SELECT * FROM jsonb_array_elements(coalesce(datos->'reglasMensuales', '[]'::jsonb)) LOOP
    INSERT INTO public.empleado_horario_reglas (horario_id, tipo, dia_semana, ocurrencia)
      VALUES (horario, 'MENSUAL', (elemento->>'diaSemana')::smallint, (elemento->>'ocurrencia')::smallint)
      RETURNING id INTO regla_id;
    FOR tramo IN SELECT * FROM jsonb_array_elements(coalesce(elemento->'tramos', '[]'::jsonb)) LOOP
      INSERT INTO public.empleado_horario_tramos (regla_id, minuto_desde, minuto_hasta)
        VALUES (regla_id, (tramo->>'desde')::smallint, (tramo->>'hasta')::smallint);
    END LOOP;
  END LOOP;

  FOR elemento IN SELECT * FROM jsonb_array_elements(coalesce(datos->'excepciones', '[]'::jsonb)) LOOP
    IF (elemento->>'fecha')::date < desde THEN RETURN 'HOR-EXCEPCION-INVALIDA'; END IF;
    INSERT INTO public.empleado_horario_excepciones (horario_id, fecha, sin_jornada)
      VALUES (horario, (elemento->>'fecha')::date, (elemento->>'sinJornada')::boolean)
      RETURNING id INTO excepcion_id;
    FOR tramo IN SELECT * FROM jsonb_array_elements(coalesce(elemento->'tramos', '[]'::jsonb)) LOOP
      INSERT INTO public.empleado_horario_tramos (excepcion_id, minuto_desde, minuto_hasta)
        VALUES (excepcion_id, (tramo->>'desde')::smallint, (tramo->>'hasta')::smallint);
    END LOOP;
  END LOOP;

  RETURN NULL;
END;
$$;

CREATE FUNCTION private.excepcion_horario(objetivo bigint, fecha date, sin_jornada boolean, tramos jsonb)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  horario record;
  excepcion_nueva bigint;
  tramo jsonb;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('personal:escribir' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF actor.perfil NOT IN ('ADMIN', 'RRHH') THEN RETURN 'AUT-FUERA-DE-ALCANCE'; END IF;

  -- RN-HOR-08: la excepción vive en la vigencia abierta, dentro de sus fechas.
  SELECT id, vigente_desde INTO horario FROM public.empleado_horarios
    WHERE empleado_id = objetivo AND vigente_hasta IS NULL FOR UPDATE;
  IF NOT FOUND THEN RETURN 'HOR-SIN-HORARIO'; END IF;
  IF fecha < horario.vigente_desde THEN RETURN 'HOR-EXCEPCION-INVALIDA'; END IF;

  -- Agregar sobre una fecha con excepción la reemplaza (cambiar).
  DELETE FROM public.empleado_horario_excepciones
    WHERE horario_id = horario.id
      AND empleado_horario_excepciones.fecha = excepcion_horario.fecha;

  INSERT INTO public.empleado_horario_excepciones (horario_id, fecha, sin_jornada)
    VALUES (horario.id, fecha, sin_jornada)
    RETURNING id INTO excepcion_nueva;

  IF NOT sin_jornada THEN
    FOR tramo IN SELECT * FROM jsonb_array_elements(coalesce(tramos, '[]'::jsonb)) LOOP
      INSERT INTO public.empleado_horario_tramos (excepcion_id, minuto_desde, minuto_hasta)
        VALUES (excepcion_nueva, (tramo->>'desde')::smallint, (tramo->>'hasta')::smallint);
    END LOOP;
    IF NOT EXISTS (SELECT 1 FROM public.empleado_horario_tramos
      WHERE empleado_horario_tramos.excepcion_id = excepcion_nueva) THEN
      RETURN 'HOR-EXCEPCION-INVALIDA';
    END IF;
  END IF;

  RETURN NULL;
END;
$$;

CREATE FUNCTION private.quitar_excepcion_horario(objetivo bigint, fecha date)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  horario bigint;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('personal:escribir' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF actor.perfil NOT IN ('ADMIN', 'RRHH') THEN RETURN 'AUT-FUERA-DE-ALCANCE'; END IF;

  SELECT id INTO horario FROM public.empleado_horarios
    WHERE empleado_id = objetivo AND vigente_hasta IS NULL FOR UPDATE;
  IF NOT FOUND THEN RETURN 'HOR-SIN-HORARIO'; END IF;

  DELETE FROM public.empleado_horario_excepciones
    WHERE horario_id = horario
      AND empleado_horario_excepciones.fecha = quitar_excepcion_horario.fecha;
  IF NOT FOUND THEN RETURN 'HOR-EXCEPCION-INEXISTENTE'; END IF;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION private.guardar_horario_empleado(bigint, jsonb),
  private.excepcion_horario(bigint, date, boolean, jsonb),
  private.quitar_excepcion_horario(bigint, date)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.guardar_horario_empleado(bigint, jsonb),
  private.excepcion_horario(bigint, date, boolean, jsonb),
  private.quitar_excepcion_horario(bigint, date) TO rrhh_app;

-- Lectura con alcance: quien puede leer el legajo puede ver su horario.
-- La verificación vive en una función SECURITY DEFINER para que las políticas
-- no requieran conceder columnas de `empleados` a `rrhh_app`.
CREATE FUNCTION private.horario_empleado_visible(objetivo bigint)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT private.puede_leer_empleado(objetivo,
    (SELECT e.usuario_id FROM public.empleados e WHERE e.id = objetivo))
$$;

REVOKE ALL ON FUNCTION private.horario_empleado_visible(bigint)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.horario_empleado_visible(bigint) TO rrhh_app;

GRANT SELECT ON TABLE public.empleado_horarios, public.empleado_horario_reglas,
  public.empleado_horario_excepciones, public.empleado_horario_tramos TO rrhh_app;

CREATE POLICY empleado_horarios_lectura ON public.empleado_horarios FOR SELECT TO rrhh_app
  USING (private.horario_empleado_visible(empleado_id));
CREATE POLICY empleado_horario_reglas_lectura ON public.empleado_horario_reglas FOR SELECT TO rrhh_app
  USING (EXISTS (SELECT 1 FROM public.empleado_horarios h
    WHERE h.id = empleado_horario_reglas.horario_id
      AND private.horario_empleado_visible(h.empleado_id)));
CREATE POLICY empleado_horario_excepciones_lectura ON public.empleado_horario_excepciones FOR SELECT TO rrhh_app
  USING (EXISTS (SELECT 1 FROM public.empleado_horarios h
    WHERE h.id = empleado_horario_excepciones.horario_id
      AND private.horario_empleado_visible(h.empleado_id)));
CREATE POLICY empleado_horario_tramos_lectura ON public.empleado_horario_tramos FOR SELECT TO rrhh_app
  USING (EXISTS (
    SELECT 1 FROM public.empleado_horario_reglas r
      JOIN public.empleado_horarios h ON h.id = r.horario_id
    WHERE r.id = empleado_horario_tramos.regla_id
      AND private.horario_empleado_visible(h.empleado_id))
  OR EXISTS (
    SELECT 1 FROM public.empleado_horario_excepciones x
      JOIN public.empleado_horarios h ON h.id = x.horario_id
    WHERE x.id = empleado_horario_tramos.excepcion_id
      AND private.horario_empleado_visible(h.empleado_id)));

-- RN-HOR-10 · RN-AUD-02: cada cambio de horario queda auditado.
CREATE TRIGGER auditar_empleado_horarios
  AFTER INSERT OR UPDATE OR DELETE ON public.empleado_horarios
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();
CREATE TRIGGER auditar_empleado_horario_reglas
  AFTER INSERT OR UPDATE OR DELETE ON public.empleado_horario_reglas
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();
CREATE TRIGGER auditar_empleado_horario_excepciones
  AFTER INSERT OR UPDATE OR DELETE ON public.empleado_horario_excepciones
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();
CREATE TRIGGER auditar_empleado_horario_tramos
  AFTER INSERT OR UPDATE OR DELETE ON public.empleado_horario_tramos
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();
