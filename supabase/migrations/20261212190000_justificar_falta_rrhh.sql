-- TK-47 · UC-18 (ADR 0018): RRHH y ADMIN pueden presentar la justificación
-- de cualquier falta de la empresa activa; el empleado, solo la propia.
-- La matriz de docs/04-uml.md ya daba `faltas:justificar` a ADMIN, RRHH y
-- EMPLEADO, pero `private.falta_propia_para_justificar` y
-- `private.justificar_falta` solo aceptaban al titular del legajo.
-- Mismo patrón que UC-24 (solicitar vacaciones para otro) y TK-45
-- (detalle de revisión): permiso + perfil con alcance de empresa + legajo
-- de la empresa activa (RN-AUT-04). JEFE_UNIDAD y FINANZAS no tienen el
-- permiso en la matriz y quedan fuera en el primer control.
-- RN-FAL-05 (texto y certificado según la condición guardada en la falta) y
-- RN-FAL-07 (solo desde SIN_JUSTIFICAR o RECHAZADA) se mantienen para
-- ambas vías; el adjunto sigue auditando a quien lo subió (`subido_por`).

DROP FUNCTION IF EXISTS private.falta_propia_para_justificar(bigint);
--> statement-breakpoint

CREATE FUNCTION private.falta_para_justificar(objetivo bigint)
RETURNS TABLE ("exigeCertificado" boolean, estado text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT f.exige_certificado, f.estado_justificacion::text
  FROM public.faltas f JOIN public.empleados e ON e.id = f.empleado_id
  CROSS JOIN private.contexto_usuario() actor
  WHERE f.id = objetivo AND actor.usuario_activo AND actor.perfil_activo
    AND 'faltas:justificar' = ANY(actor.permisos)
    AND e.empresa_id = private.empresa_activa_id()
    AND (e.usuario_id = actor.id OR actor.perfil IN ('ADMIN', 'RRHH'))
$$;
--> statement-breakpoint

CREATE OR REPLACE FUNCTION private.justificar_falta(objetivo bigint, texto text, ruta text DEFAULT NULL,
  nombre text DEFAULT NULL, mime text DEFAULT NULL, bytes integer DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor record;
  falta record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario();
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
    OR NOT ('faltas:justificar' = ANY(actor.permisos)) THEN RETURN 'AUT-SIN-PERMISO'; END IF;

  SELECT f.estado_justificacion, f.exige_certificado INTO falta
  FROM public.faltas f JOIN public.empleados e ON e.id = f.empleado_id
  WHERE f.id = objetivo AND e.empresa_id = private.empresa_activa_id()
    AND (e.usuario_id = actor.id OR actor.perfil IN ('ADMIN', 'RRHH'))
  FOR UPDATE OF f FOR SHARE OF e;
  IF NOT FOUND THEN RETURN 'AUT-FUERA-DE-ALCANCE'; END IF;
  IF falta.estado_justificacion NOT IN ('SIN_JUSTIFICAR', 'RECHAZADA') THEN RETURN 'FAL-TRANSICION-INVALIDA'; END IF;
  IF NULLIF(btrim(texto), '') IS NULL OR (falta.exige_certificado AND ruta IS NULL) THEN
    RETURN 'FAL-JUSTIFICACION-INCOMPLETA';
  END IF;
  IF ruta IS NOT NULL THEN
    IF ruta !~ ('^' || objetivo::text || '/[a-f0-9-]{36}$') OR NULLIF(btrim(nombre), '') IS NULL
      OR mime IS NULL OR mime NOT IN ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')
      OR bytes IS NULL OR bytes NOT BETWEEN 1 AND 10485760
      OR NOT EXISTS (SELECT 1 FROM storage.objects o WHERE o.bucket_id = 'certificados-faltas' AND o.name = ruta)
    THEN RETURN 'FAL-JUSTIFICACION-INCOMPLETA'; END IF;
    INSERT INTO public.falta_adjuntos (falta_id, storage_path, nombre_archivo, mime_type, tamano_bytes, subido_por)
    VALUES (objetivo, ruta, nombre, mime, bytes, actor.id);
  END IF;
  UPDATE public.faltas SET estado_justificacion = 'PENDIENTE_REVISION', justificacion = btrim(texto),
    motivo_rechazo = NULL, revisada_por = NULL, revisada_en = NULL WHERE id = objetivo;
  RETURN NULL;
END;
$$;
--> statement-breakpoint

REVOKE ALL ON FUNCTION private.falta_para_justificar(bigint)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.falta_para_justificar(bigint) TO rrhh_app;
