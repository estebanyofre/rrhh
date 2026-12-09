CREATE FUNCTION private.puede_administrar_disciplina()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'disciplina:administrar' = ANY(actor.permisos))
$$;

CREATE FUNCTION private.consultar_catalogos_disciplina(empresa bigint)
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT CASE WHEN private.puede_administrar_disciplina() THEN jsonb_build_object(
    'faltas', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', id::text, 'codigo', codigo,
      'nombre', nombre, 'descuenta', descuenta_sueldo, 'certificado', exige_certificado, 'activo', activo) ORDER BY codigo)
      FROM public.tipos_falta WHERE empresa_id = empresa), '[]'::jsonb),
    'niveles', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', id::text, 'codigo', codigo,
      'nombre', nombre, 'peso', peso_riesgo, 'meses', vigencia_meses, 'activo', activo) ORDER BY peso_riesgo, codigo)
      FROM public.niveles_sancion WHERE empresa_id = empresa), '[]'::jsonb)
  ) END
$$;

CREATE FUNCTION private.editar_catalogo_disciplina(tipo text, objetivo bigint, datos jsonb)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  nombre_limpio text := btrim(datos->>'nombre');
BEGIN
  IF NOT private.puede_administrar_disciplina() THEN RETURN 'AUT-SIN-PERMISO'; END IF;
  IF NULLIF(nombre_limpio, '') IS NULL THEN RETURN 'DIS-CATALOGO-INVALIDO'; END IF;
  IF tipo = 'falta' THEN
    UPDATE public.tipos_falta SET nombre = nombre_limpio,
      descuenta_sueldo = (datos->>'descuenta')::boolean, exige_certificado = (datos->>'certificado')::boolean,
      activo = (datos->>'activo')::boolean WHERE id = objetivo;
  ELSIF tipo = 'nivel' THEN
    UPDATE public.niveles_sancion SET nombre = nombre_limpio,
      peso_riesgo = (datos->>'peso')::smallint, vigencia_meses = (datos->>'meses')::smallint,
      activo = (datos->>'activo')::boolean WHERE id = objetivo;
  ELSE RETURN 'DIS-CATALOGO-INVALIDO';
  END IF;
  IF NOT FOUND THEN RETURN 'AUT-FUERA-DE-ALCANCE'; END IF;
  RETURN NULL;
EXCEPTION
  WHEN check_violation OR not_null_violation OR data_exception THEN RETURN 'DIS-CATALOGO-INVALIDO';
END;
$$;

REVOKE ALL ON FUNCTION private.puede_administrar_disciplina(), private.consultar_catalogos_disciplina(bigint),
  private.editar_catalogo_disciplina(text, bigint, jsonb) FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.consultar_catalogos_disciplina(bigint),
  private.editar_catalogo_disciplina(text, bigint, jsonb) TO rrhh_app;
