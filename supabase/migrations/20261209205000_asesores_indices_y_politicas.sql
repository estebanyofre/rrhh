-- T7.3 / TK-6 (asesores del proyecto publicado): índices para claves foráneas
-- y consolidación de políticas permisivas duplicadas (misma semántica OR).

CREATE INDEX IF NOT EXISTS idx_cargas_horarias_cargado_por ON public.cargas_horarias (cargado_por);
CREATE INDEX IF NOT EXISTS idx_cargas_horarias_periodo_id ON public.cargas_horarias (periodo_id);
CREATE INDEX IF NOT EXISTS idx_empleado_categorias_categoria_id ON public.empleado_categorias (categoria_id);
CREATE INDEX IF NOT EXISTS idx_empleado_documentos_empleado_id ON public.empleado_documentos (empleado_id);
CREATE INDEX IF NOT EXISTS idx_empleado_documentos_subido_por ON public.empleado_documentos (subido_por);
CREATE INDEX IF NOT EXISTS idx_empleado_unidad_negocio_unidad_id ON public.empleado_unidad_negocio (unidad_negocio_id);
CREATE INDEX IF NOT EXISTS idx_empleados_forma_pago_default_id ON public.empleados (forma_pago_default_id);
CREATE INDEX IF NOT EXISTS idx_falta_adjuntos_subido_por ON public.falta_adjuntos (subido_por);
CREATE INDEX IF NOT EXISTS idx_faltas_revisada_por ON public.faltas (revisada_por);
CREATE INDEX IF NOT EXISTS idx_faltas_tipo_falta_id ON public.faltas (tipo_falta_id);
CREATE INDEX IF NOT EXISTS idx_lineas_conceptos_concepto_id ON public.lineas_conceptos (concepto_id);
CREATE INDEX IF NOT EXISTS idx_lineas_conceptos_concepto_valor_id ON public.lineas_conceptos (concepto_valor_id);
CREATE INDEX IF NOT EXISTS idx_lineas_planilla_forma_pago_id ON public.lineas_planilla (forma_pago_id);
CREATE INDEX IF NOT EXISTS idx_planillas_enviado_por ON public.planillas (enviado_por);
CREATE INDEX IF NOT EXISTS idx_planillas_generado_por ON public.planillas (generado_por);
CREATE INDEX IF NOT EXISTS idx_sanciones_anulada_por ON public.sanciones (anulada_por);
CREATE INDEX IF NOT EXISTS idx_sanciones_impuesta_por ON public.sanciones (impuesta_por);
CREATE INDEX IF NOT EXISTS idx_solicitudes_vacaciones_cancelada_por ON public.solicitudes_vacaciones (cancelada_por);
CREATE INDEX IF NOT EXISTS idx_solicitudes_vacaciones_revisada_por ON public.solicitudes_vacaciones (revisada_por);
CREATE INDEX IF NOT EXISTS idx_vacaciones_saldos_calculado_por ON public.vacaciones_saldos (calculado_por);

DROP POLICY categoria_precios_cierre ON public.categoria_precios;
DROP POLICY categoria_precios_correccion ON public.categoria_precios;
CREATE POLICY categoria_precios_actualizacion ON public.categoria_precios FOR UPDATE TO rrhh_app
  USING (
    vigente_hasta IS NULL
    AND EXISTS (SELECT 1 FROM public.categorias c WHERE c.id = categoria_precios.categoria_id)
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.categorias c WHERE c.id = categoria_precios.categoria_id)
  );

DROP POLICY categorias_desactivacion ON public.categorias;
DROP POLICY categorias_edicion ON public.categorias;
CREATE POLICY categorias_actualizacion ON public.categorias FOR UPDATE TO rrhh_app
  USING (EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'categorias:administrar' = ANY(actor.permisos)
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'categorias:administrar' = ANY(actor.permisos)
  ));

DROP POLICY empleados_listado ON public.empleados;
DROP POLICY indicadores_empleados ON public.empleados;
CREATE POLICY empleados_lectura ON public.empleados FOR SELECT TO rrhh_app
  USING (
    private.puede_leer_empleado(id, usuario_id)
    OR private.empleado_en_indicador('reportes:disciplina', id, NULL)
  );

DROP POLICY indicadores_sueldos_lineas ON public.lineas_planilla;
DROP POLICY mis_lineas_pagadas_lectura ON public.lineas_planilla;
CREATE POLICY lineas_planilla_lectura_pagadas ON public.lineas_planilla FOR SELECT TO rrhh_app
  USING (
    private.planilla_pagada_para_indicadores(planilla_id)
    OR id IN (SELECT m.linea_id FROM private.mis_lineas_pagadas() AS m)
  );

DROP POLICY indicadores_sueldos_periodos ON public.periodos_liquidacion;
DROP POLICY mis_periodos_pagados_lectura ON public.periodos_liquidacion;
CREATE POLICY periodos_lectura_pagados ON public.periodos_liquidacion FOR SELECT TO rrhh_app
  USING (
    (
      private.puede_leer_indicador('reportes:sueldos', NULL)
      AND id IN (SELECT p.periodo_id FROM public.planillas p WHERE p.estado = 'PAGADA')
    )
    OR id IN (SELECT m.periodo_id FROM private.mis_lineas_pagadas() AS m)
  );

DROP POLICY indicadores_sueldos_planillas ON public.planillas;
DROP POLICY mis_planillas_pagadas_lectura ON public.planillas;
CREATE POLICY planillas_lectura_pagadas ON public.planillas FOR SELECT TO rrhh_app
  USING (
    (estado = 'PAGADA' AND private.puede_leer_indicador('reportes:sueldos', NULL))
    OR id IN (SELECT m.planilla_id FROM private.mis_lineas_pagadas() AS m)
  );

DROP POLICY indicadores_solicitudes ON public.solicitudes_vacaciones;
DROP POLICY indicadores_solicitudes_programadas ON public.solicitudes_vacaciones;
CREATE POLICY solicitudes_lectura_indicadores ON public.solicitudes_vacaciones FOR SELECT TO rrhh_app
  USING (
    private.empleado_en_indicador(
      'reportes:vacaciones', empleado_id,
      (statement_timestamp() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date
    )
    OR (
      estado = 'APROBADA'
      AND private.empleado_en_indicador('reportes:vacaciones', empleado_id, fecha_desde)
    )
  );
