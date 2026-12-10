-- RN-FAL-10: una autorización temporal solo habilita la línea afectada en la
-- transacción que borró la falta. Un jefe no obtiene el permiso de generar planillas.
CREATE TABLE private.regeneraciones_por_falta (
  transaccion xid8 NOT NULL,
  actor uuid NOT NULL,
  periodo_id bigint NOT NULL,
  empleado_id bigint NOT NULL,
  PRIMARY KEY (transaccion, actor, periodo_id, empleado_id)
);
REVOKE ALL ON private.regeneraciones_por_falta FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

CREATE FUNCTION private.verificar_regeneracion_por_falta()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM private.regeneraciones_por_falta r
    WHERE (r.transaccion, r.actor, r.periodo_id, r.empleado_id) =
      (NEW.transaccion, NEW.actor, NEW.periodo_id, NEW.empleado_id)
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'LIQ-REGENERACION-PENDIENTE';
  END IF;
  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER verificar_regeneracion_por_falta
AFTER INSERT ON private.regeneraciones_por_falta
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW
EXECUTE FUNCTION private.verificar_regeneracion_por_falta();

CREATE FUNCTION private.borrar_falta_y_preparar_regeneracion(objetivo bigint)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  falta public.faltas%ROWTYPE;
  resultado jsonb;
  periodos jsonb;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() a WHERE a.usuario_activo AND a.perfil_activo
      AND 'faltas:revisar' = ANY(a.permisos)
  ) THEN RETURN jsonb_build_object('error', 'AUT-SIN-PERMISO'); END IF;

  SELECT f.* INTO falta FROM public.faltas f WHERE f.id = objetivo FOR UPDATE;
  -- La operación existente comprueba el alcance y bloquea los períodos antes del borrado.
  resultado := private.borrar_falta(objetivo);
  IF resultado ? 'error' THEN RETURN resultado; END IF;

  WITH afectados AS (
    INSERT INTO private.regeneraciones_por_falta (transaccion, actor, periodo_id, empleado_id)
    SELECT pg_current_xact_id(), current_setting('app.usuario_id')::uuid, pe.id, falta.empleado_id
    FROM public.periodos_liquidacion pe JOIN public.planillas p ON p.periodo_id = pe.id
    JOIN public.lineas_planilla l ON l.planilla_id = p.id AND l.empleado_id = falta.empleado_id
    WHERE p.estado = 'BORRADOR' AND pe.fecha_desde <= falta.fecha_hasta AND pe.fecha_hasta >= falta.fecha_desde
    RETURNING periodo_id
  )
  SELECT coalesce(jsonb_agg(periodo_id ORDER BY periodo_id), '[]'::jsonb) INTO periodos FROM afectados;
  RETURN resultado || jsonb_build_object('periodos', periodos, 'empleadoId', falta.empleado_id);
END;
$$;

CREATE FUNCTION private.bloquear_planilla_para_regenerar(periodo bigint, empleado bigint)
RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  borrador bigint;
BEGIN
  IF empleado IS NOT NULL AND EXISTS (
    SELECT 1 FROM private.regeneraciones_por_falta r
    WHERE r.transaccion = pg_current_xact_id_if_assigned() AND r.actor = nullif(current_setting('app.usuario_id', true), '')::uuid
      AND r.periodo_id = periodo AND r.empleado_id = empleado
  ) THEN
    SELECT p.id INTO STRICT borrador FROM public.planillas p
    WHERE p.periodo_id = periodo AND p.estado = 'BORRADOR' FOR UPDATE;
    RETURN borrador;
  END IF;
  RETURN private.abrir_borrador_planilla(periodo);
END;
$$;

REVOKE ALL ON FUNCTION private.borrar_falta(bigint), private.verificar_regeneracion_por_falta(),
  private.bloquear_planilla_para_regenerar(bigint, bigint), private.borrar_falta_y_preparar_regeneracion(bigint)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.borrar_falta_y_preparar_regeneracion(bigint) TO rrhh_app;
