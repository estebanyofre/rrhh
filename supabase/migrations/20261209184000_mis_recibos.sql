-- UC-38 / RN-AUT-08: la pertenencia al legajo es independiente del alcance del jefe.
CREATE FUNCTION private.legajo_para_recibos()
RETURNS bigint
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT e.id
  FROM private.contexto_usuario() a
  JOIN public.empleados e ON e.usuario_id = a.id
  WHERE a.usuario_activo AND a.perfil_activo AND (
    'planilla:leer' = ANY(a.permisos) OR EXISTS (
      SELECT 1 FROM public.perfiles f
      JOIN public.perfil_permisos fp ON fp.perfil_id = f.id
      JOIN public.permisos permiso ON permiso.id = fp.permiso_id
      WHERE f.codigo = 'EMPLEADO' AND f.activo AND permiso.codigo = 'planilla:leer'
    )
  );
$$;

CREATE FUNCTION private.mis_lineas_pagadas()
RETURNS TABLE (linea_id bigint, planilla_id bigint, periodo_id bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT l.id, p.id, p.periodo_id
  FROM public.lineas_planilla l
  JOIN public.planillas p ON p.id = l.planilla_id AND p.estado = 'PAGADA'
  WHERE l.empleado_id = (SELECT private.legajo_para_recibos());
$$;

REVOKE ALL ON FUNCTION private.legajo_para_recibos(), private.mis_lineas_pagadas()
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.legajo_para_recibos(), private.mis_lineas_pagadas() TO rrhh_app;

GRANT SELECT (id, planilla_id, nombre_completo, legajo, categoria_nombre, remuneracion_bruta, descuento_faltas,
  total_aportes, total_ajustes, neto_relacion_dependencia, monto_monotributo, neto_pagar)
  ON public.lineas_planilla TO rrhh_app;
GRANT SELECT (id, linea_planilla_id, descripcion, tipo, importe, orden) ON public.lineas_conceptos TO rrhh_app;
GRANT SELECT (id, periodo_id, pagada_en) ON public.planillas TO rrhh_app;
GRANT SELECT (id, anio, mes) ON public.periodos_liquidacion TO rrhh_app;

CREATE POLICY mis_lineas_pagadas_lectura ON public.lineas_planilla FOR SELECT TO rrhh_app
  USING (id IN (SELECT m.linea_id FROM private.mis_lineas_pagadas() m));
CREATE POLICY mis_conceptos_pagados_lectura ON public.lineas_conceptos FOR SELECT TO rrhh_app
  USING (linea_planilla_id IN (SELECT m.linea_id FROM private.mis_lineas_pagadas() m));
CREATE POLICY mis_planillas_pagadas_lectura ON public.planillas FOR SELECT TO rrhh_app
  USING (id IN (SELECT m.planilla_id FROM private.mis_lineas_pagadas() m));
CREATE POLICY mis_periodos_pagados_lectura ON public.periodos_liquidacion FOR SELECT TO rrhh_app
  USING (id IN (SELECT m.periodo_id FROM private.mis_lineas_pagadas() m));
