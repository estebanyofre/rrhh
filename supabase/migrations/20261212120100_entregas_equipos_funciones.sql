-- TK-19 · Entregas y equipos: funciones transaccionales, lectura con alcance,
-- RLS y auditoría (UC-47 a UC-52, RN-EQU-01 a RN-EQU-12).

-- RN-EQU-08: meses calendario con fin de mes válido.
CREATE FUNCTION private.sumar_meses_equipos(fecha date, meses integer)
RETURNS date
LANGUAGE plpgsql IMMUTABLE PARALLEL SAFE
SET search_path = ''
AS $$
DECLARE
  destino date;
  ultimo_dia integer;
BEGIN
  destino := (date_trunc('month', fecha)::date + make_interval(months => meses));
  ultimo_dia := extract(day FROM (destino + interval '1 month - 1 day'))::integer;
  RETURN destino + (least(extract(day FROM fecha)::integer, ultimo_dia) - 1);
END;
$$;

CREATE FUNCTION private.empresa_unica_id()
RETURNS bigint
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$ SELECT id FROM public.empresas ORDER BY id LIMIT 1 $$;

-- RN-EQU-01: bloquea (creando si falta) la fila de saldo de una clave.
CREATE FUNCTION private.bloquear_saldo(p_deposito bigint, p_articulo bigint, p_variante bigint)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  LOOP
    PERFORM 1 FROM public.existencias
      WHERE deposito_id = p_deposito AND articulo_id = p_articulo
        AND variante_id IS NOT DISTINCT FROM p_variante
      FOR UPDATE;
    IF FOUND THEN RETURN; END IF;
    BEGIN
      INSERT INTO public.existencias (deposito_id, articulo_id, variante_id, cantidad)
        VALUES (p_deposito, p_articulo, p_variante, 0);
      RETURN;
    EXCEPTION WHEN unique_violation THEN
      -- Otra transacción creó la fila; el próximo SELECT la bloquea.
    END;
  END LOOP;
END;
$$;

-- Aplica un delta al saldo y deja el movimiento (RN-EQU-11). Devuelve error o null.
CREATE FUNCTION private.aplicar_saldo(
  p_deposito bigint, p_articulo bigint, p_variante bigint, p_delta integer,
  p_tipo public.stock_movimiento_tipo, p_fecha date, p_motivo text, p_referencia text,
  p_linea bigint, p_grupo uuid
)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  saldo integer;
BEGIN
  PERFORM private.bloquear_saldo(p_deposito, p_articulo, p_variante);
  SELECT cantidad INTO saldo FROM public.existencias
    WHERE deposito_id = p_deposito AND articulo_id = p_articulo
      AND variante_id IS NOT DISTINCT FROM p_variante FOR UPDATE;
  IF saldo + p_delta < 0 THEN RETURN 'EQU-STOCK-INSUFICIENTE'; END IF;
  UPDATE public.existencias SET cantidad = saldo + p_delta
    WHERE deposito_id = p_deposito AND articulo_id = p_articulo
      AND variante_id IS NOT DISTINCT FROM p_variante;
  INSERT INTO public.stock_movimientos
    (deposito_id, articulo_id, variante_id, tipo, cantidad_delta, fecha, motivo, referencia, entrega_linea_id, grupo_traslado)
    VALUES (p_deposito, p_articulo, p_variante, p_tipo, p_delta, p_fecha,
      NULLIF(btrim(coalesce(p_motivo, '')), ''), NULLIF(btrim(coalesce(p_referencia, '')), ''), p_linea, p_grupo);
  RETURN NULL;
END;
$$;

CREATE FUNCTION private.crear_deposito(p_codigo text, p_nombre text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE actor record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('equipos:administrar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF btrim(coalesce(p_codigo, '')) = '' OR btrim(coalesce(p_nombre, '')) = '' THEN
    RETURN 'EQU-DATOS-INCOMPLETOS';
  END IF;
  BEGIN
    INSERT INTO public.depositos (empresa_id, codigo, nombre)
      VALUES (private.empresa_unica_id(), btrim(p_codigo), btrim(p_nombre));
  EXCEPTION WHEN unique_violation THEN RETURN 'EQU-CODIGO-DUPLICADO';
  END;
  RETURN NULL;
END;
$$;

CREATE FUNCTION private.guardar_articulo(datos jsonb)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  articulo bigint;
  empresa bigint := private.empresa_unica_id();
  elemento jsonb;
  plazo integer := nullif(datos->>'renovacionMeses', '')::integer;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('equipos:administrar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF btrim(coalesce(datos->>'codigo', '')) = '' OR btrim(coalesce(datos->>'nombre', '')) = '' THEN
    RETURN 'EQU-DATOS-INCOMPLETOS';
  END IF;
  IF plazo IS NOT NULL AND (plazo < 1 OR plazo > 120) THEN RETURN 'EQU-PLAZO-INVALIDO'; END IF;

  INSERT INTO public.articulos (empresa_id, codigo, nombre, unidad_medida, seguimiento, requiere_devolucion, renovacion_meses)
    VALUES (empresa, btrim(datos->>'codigo'), btrim(datos->>'nombre'),
      (datos->>'unidadMedida')::public.articulo_unidad_medida,
      (datos->>'seguimiento')::public.articulo_seguimiento,
      coalesce((datos->>'requiereDevolucion')::boolean, false), plazo)
    ON CONFLICT (empresa_id, codigo) DO UPDATE SET
      nombre = EXCLUDED.nombre, unidad_medida = EXCLUDED.unidad_medida,
      seguimiento = EXCLUDED.seguimiento, requiere_devolucion = EXCLUDED.requiere_devolucion,
      renovacion_meses = EXCLUDED.renovacion_meses, activo = true
    RETURNING id INTO articulo;

  FOR elemento IN SELECT * FROM jsonb_array_elements(coalesce(datos->'variantes', '[]'::jsonb)) LOOP
    IF btrim(elemento#>>'{}') <> '' THEN
      INSERT INTO public.articulo_variantes (articulo_id, codigo) VALUES (articulo, btrim(elemento#>>'{}'))
        ON CONFLICT (articulo_id, codigo) DO UPDATE SET activo = true;
    END IF;
  END LOOP;
  RETURN NULL;
END;
$$;

CREATE FUNCTION private.editar_deposito(objetivo bigint, p_codigo text, p_nombre text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE actor record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('equipos:administrar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF btrim(coalesce(p_codigo, '')) = '' OR btrim(coalesce(p_nombre, '')) = '' THEN
    RETURN 'EQU-DATOS-INCOMPLETOS';
  END IF;
  BEGIN
    UPDATE public.depositos SET codigo = btrim(p_codigo), nombre = btrim(p_nombre)
      WHERE id = objetivo;
  EXCEPTION WHEN unique_violation THEN RETURN 'EQU-CODIGO-DUPLICADO';
  END;
  IF NOT FOUND THEN RETURN 'EQU-DEPOSITO-INEXISTENTE'; END IF;
  RETURN NULL;
END;
$$;

CREATE FUNCTION private.desactivar_articulo(objetivo bigint)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE actor record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('equipos:administrar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  UPDATE public.articulos SET activo = false WHERE id = objetivo;
  IF NOT FOUND THEN RETURN 'EQU-ARTICULO-INEXISTENTE'; END IF;
  RETURN NULL;
END;
$$;

CREATE FUNCTION private.desactivar_deposito(objetivo bigint)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE actor record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('equipos:administrar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  UPDATE public.depositos SET activo = false WHERE id = objetivo;
  IF NOT FOUND THEN RETURN 'EQU-DEPOSITO-INEXISTENTE'; END IF;
  RETURN NULL;
END;
$$;

CREATE FUNCTION private.registrar_equipo(datos jsonb)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  articulo record;
  deposito record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('equipos:administrar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF btrim(coalesce(datos->>'codigoInterno', '')) = '' THEN RETURN 'EQU-DATOS-INCOMPLETOS'; END IF;
  SELECT * INTO articulo FROM public.articulos WHERE id = nullif(datos->>'articuloId', '')::bigint;
  IF NOT FOUND OR NOT articulo.activo THEN RETURN 'EQU-ARTICULO-INEXISTENTE'; END IF;
  IF articulo.seguimiento <> 'UNIDAD' THEN RETURN 'EQU-SEGUIMIENTO-INVALIDO'; END IF;
  SELECT * INTO deposito FROM public.depositos WHERE id = nullif(datos->>'depositoId', '')::bigint;
  IF NOT FOUND OR NOT deposito.activo THEN RETURN 'EQU-DEPOSITO-INEXISTENTE'; END IF;
  BEGIN
    INSERT INTO public.equipos (empresa_id, articulo_id, deposito_id, codigo_interno, marca, modelo, serie, imei, patente, chasis)
      VALUES (private.empresa_unica_id(), articulo.id, deposito.id, btrim(datos->>'codigoInterno'),
        NULLIF(btrim(coalesce(datos->>'marca', '')), ''), NULLIF(btrim(coalesce(datos->>'modelo', '')), ''),
        NULLIF(btrim(coalesce(datos->>'serie', '')), ''), NULLIF(btrim(coalesce(datos->>'imei', '')), ''),
        NULLIF(btrim(coalesce(datos->>'patente', '')), ''), NULLIF(btrim(coalesce(datos->>'chasis', '')), ''));
  EXCEPTION WHEN unique_violation THEN RETURN 'EQU-CODIGO-DUPLICADO';
  END;
  RETURN NULL;
END;
$$;

-- UC-48: ingreso, ajuste con motivo o traslado (confirmación única, RN-EQU-12).
CREATE FUNCTION private.mover_stock(datos jsonb)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  articulo record;
  error text;
  grupo uuid := gen_random_uuid();
  cantidad integer := (datos->>'cantidad')::integer;
  fecha date := (datos->>'fecha')::date;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('equipos:operar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  SELECT * INTO articulo FROM public.articulos WHERE id = nullif(datos->>'articuloId', '')::bigint;
  IF NOT FOUND OR NOT articulo.activo THEN RETURN 'EQU-ARTICULO-INEXISTENTE'; END IF;
  IF articulo.seguimiento <> 'CANTIDAD' THEN RETURN 'EQU-SEGUIMIENTO-INVALIDO'; END IF;

  IF datos->>'tipo' = 'TRASLADO' THEN
    IF cantidad IS NULL OR cantidad <= 0 THEN RETURN 'EQU-CANTIDAD-INVALIDA'; END IF;
    IF nullif(datos->>'origenId', '')::bigint = nullif(datos->>'destinoId', '')::bigint THEN
      RETURN 'EQU-TRASLADO-MISMO-DEPOSITO';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.depositos WHERE id = nullif(datos->>'origenId', '')::bigint AND activo)
       OR NOT EXISTS (SELECT 1 FROM public.depositos WHERE id = nullif(datos->>'destinoId', '')::bigint AND activo) THEN
      RETURN 'EQU-DEPOSITO-INEXISTENTE';
    END IF;
    -- Orden estable de bloqueo para no interbloquear traslados cruzados.
    PERFORM private.bloquear_saldo(least(nullif(datos->>'origenId', '')::bigint, nullif(datos->>'destinoId', '')::bigint),
      articulo.id, nullif(datos->>'varianteId', '')::bigint);
    PERFORM private.bloquear_saldo(greatest(nullif(datos->>'origenId', '')::bigint, nullif(datos->>'destinoId', '')::bigint),
      articulo.id, nullif(datos->>'varianteId', '')::bigint);
    error := private.aplicar_saldo(nullif(datos->>'origenId', '')::bigint, articulo.id,
      nullif(datos->>'varianteId', '')::bigint, -cantidad, 'TRASLADO_SALIDA', fecha, datos->>'motivo', null, null, grupo);
    IF error IS NOT NULL THEN RETURN error; END IF;
    RETURN private.aplicar_saldo(nullif(datos->>'destinoId', '')::bigint, articulo.id,
      nullif(datos->>'varianteId', '')::bigint, cantidad, 'TRASLADO_ENTRADA', fecha, datos->>'motivo', null, null, grupo);
  END IF;

  IF datos->>'tipo' = 'AJUSTE' AND btrim(coalesce(datos->>'motivo', '')) = '' THEN
    RETURN 'EQU-MOTIVO-REQUERIDO';
  END IF;
  IF (datos->>'tipo' = 'INGRESO' AND (cantidad IS NULL OR cantidad <= 0))
     OR (datos->>'tipo' = 'AJUSTE' AND cantidad = 0) THEN
    RETURN 'EQU-CANTIDAD-INVALIDA';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.depositos WHERE id = nullif(datos->>'depositoId', '')::bigint AND activo) THEN
    RETURN 'EQU-DEPOSITO-INEXISTENTE';
  END IF;
  RETURN private.aplicar_saldo(nullif(datos->>'depositoId', '')::bigint, articulo.id,
    nullif(datos->>'varianteId', '')::bigint, cantidad,
    (datos->>'tipo')::public.stock_movimiento_tipo, fecha, datos->>'motivo', null, null, null);
END;
$$;

-- UC-49: entrega múltiple atómica e idempotente (RN-EQU-02 a RN-EQU-09).
CREATE FUNCTION private.registrar_entrega(
  objetivo bigint, p_fecha date, p_clave text, p_observacion text,
  p_constancia bigint, p_lineas jsonb
)
RETURNS TABLE(error text, entrega_id bigint)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  empleado record;
  linea jsonb;
  articulo record;
  deposito record;
  equipo record;
  existente bigint;
  cabecera bigint;
  linea_id bigint;
  error_linea text;
  anterior date;
  resultante date;
  saldo integer;
BEGIN
  error := NULL; entrega_id := NULL;
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('equipos:operar' = ANY(actor.permisos)) THEN
    error := 'AUT-SIN-PERMISO'; RETURN NEXT; RETURN;
  END IF;

  SELECT * INTO empleado FROM public.empleados WHERE id = objetivo;
  IF NOT FOUND THEN error := 'EMP-NO-ENCONTRADO'; RETURN NEXT; RETURN; END IF;
  IF p_fecha < empleado.fecha_ingreso THEN error := 'EQU-ENTREGA-PRE-INGRESO'; RETURN NEXT; RETURN; END IF;
  IF empleado.fecha_egreso IS NOT NULL AND p_fecha > empleado.fecha_egreso THEN
    error := 'EQU-ENTREGA-POST-EGRESO'; RETURN NEXT; RETURN;
  END IF;
  IF p_constancia IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.empleado_documentos d WHERE d.id = p_constancia AND d.empleado_id = objetivo
  ) THEN error := 'EQU-CONSTANCIA-INVALIDA'; RETURN NEXT; RETURN; END IF;

  -- RN-EQU-02: reintentar la confirmación devuelve la entrega ya creada.
  SELECT id INTO existente FROM public.entregas
    WHERE empleado_id = objetivo AND clave_idempotencia = btrim(p_clave);
  IF FOUND THEN entrega_id := existente; RETURN NEXT; RETURN; END IF;

  INSERT INTO public.entregas (empleado_id, fecha, observacion, clave_idempotencia, constancia_documento_id)
    VALUES (objetivo, p_fecha, NULLIF(btrim(coalesce(p_observacion, '')), ''), btrim(p_clave), p_constancia)
    RETURNING id INTO cabecera;

  FOR linea IN
    SELECT e.elem FROM jsonb_array_elements(coalesce(p_lineas, '[]'::jsonb)) WITH ORDINALITY AS e(elem, ord)
    ORDER BY nullif(e.elem->>'depositoId', '')::bigint, nullif(e.elem->>'articuloId', '')::bigint,
      nullif(e.elem->>'varianteId', '')::bigint NULLS FIRST, nullif(e.elem->>'equipoId', '')::bigint NULLS FIRST
  LOOP
    SELECT * INTO articulo FROM public.articulos WHERE id = nullif(linea->>'articuloId', '')::bigint;
    IF NOT FOUND OR NOT articulo.activo THEN error := 'EQU-ARTICULO-INEXISTENTE'; RETURN NEXT; RETURN; END IF;
    SELECT * INTO deposito FROM public.depositos WHERE id = nullif(linea->>'depositoId', '')::bigint;
    IF NOT FOUND OR NOT deposito.activo THEN error := 'EQU-DEPOSITO-INEXISTENTE'; RETURN NEXT; RETURN; END IF;
    IF coalesce((linea->>'cantidad')::integer, 0) <= 0 THEN
      error := 'EQU-CANTIDAD-INVALIDA'; RETURN NEXT; RETURN;
    END IF;
    IF linea->>'tipo' = 'REEMPLAZO_ANTICIPADO' AND btrim(coalesce(linea->>'motivo', '')) = '' THEN
      error := 'EQU-REEMPLAZO-SIN-MOTIVO'; RETURN NEXT; RETURN;
    END IF;
    IF nullif(linea->>'varianteId', '') IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.articulo_variantes v
      WHERE v.id = nullif(linea->>'varianteId', '')::bigint AND v.articulo_id = articulo.id AND v.activo
    ) THEN error := 'EQU-VARIANTE-INVALIDA'; RETURN NEXT; RETURN; END IF;
    IF articulo.seguimiento = 'UNIDAD' THEN
      IF coalesce((linea->>'cantidad')::integer, 0) <> 1 OR nullif(linea->>'equipoId', '') IS NULL THEN
        error := 'EQU-EQUIPO-INVALIDO'; RETURN NEXT; RETURN;
      END IF;
      SELECT * INTO equipo FROM public.equipos
        WHERE id = nullif(linea->>'equipoId', '')::bigint FOR UPDATE;
      IF NOT FOUND OR equipo.articulo_id <> articulo.id OR equipo.estado <> 'DISPONIBLE' OR NOT equipo.activo THEN
        error := 'EQU-EQUIPO-NO-DISPONIBLE'; RETURN NEXT; RETURN;
      END IF;
      IF equipo.deposito_id <> deposito.id THEN
        error := 'EQU-EQUIPO-EN-OTRO-DEPOSITO'; RETURN NEXT; RETURN;
      END IF;
    ELSE
      IF nullif(linea->>'equipoId', '') IS NOT NULL THEN
        error := 'EQU-EQUIPO-INVALIDO'; RETURN NEXT; RETURN;
      END IF;
      PERFORM private.bloquear_saldo(deposito.id, articulo.id, nullif(linea->>'varianteId', '')::bigint);
      SELECT cantidad INTO saldo FROM public.existencias
        WHERE deposito_id = deposito.id AND articulo_id = articulo.id
          AND variante_id IS NOT DISTINCT FROM nullif(linea->>'varianteId', '')::bigint FOR UPDATE;
      IF saldo < (linea->>'cantidad')::integer THEN
        error := 'EQU-STOCK-INSUFICIENTE'; RETURN NEXT; RETURN;
      END IF;
    END IF;

    SELECT l.proxima_renovacion_resultante INTO anterior
      FROM public.entrega_lineas l JOIN public.entregas en ON en.id = l.entrega_id
      WHERE en.empleado_id = objetivo AND l.articulo_id = articulo.id
        AND l.proxima_renovacion_resultante IS NOT NULL
      ORDER BY en.fecha DESC, l.id DESC LIMIT 1;

    resultante := CASE
      WHEN articulo.renovacion_meses IS NULL THEN NULL
      WHEN linea->>'tipo' = 'REEMPLAZO_ANTICIPADO'
        AND NOT coalesce((linea->>'reiniciaPlazo')::boolean, false) AND anterior IS NOT NULL THEN anterior
      ELSE private.sumar_meses_equipos(p_fecha, articulo.renovacion_meses)
    END;

    INSERT INTO public.entrega_lineas (
      entrega_id, articulo_id, variante_id, deposito_id, equipo_id, cantidad, tipo, motivo,
      reinicia_plazo, articulo_nombre, unidad_medida, seguimiento, requiere_devolucion,
      renovacion_meses, proxima_renovacion_anterior, proxima_renovacion_resultante)
    VALUES (cabecera, articulo.id, nullif(linea->>'varianteId', '')::bigint, deposito.id,
      nullif(linea->>'equipoId', '')::bigint, (linea->>'cantidad')::integer,
      coalesce(nullif(linea->>'tipo', ''), 'INICIAL')::public.entrega_tipo,
      NULLIF(btrim(coalesce(linea->>'motivo', '')), ''),
      coalesce((linea->>'reiniciaPlazo')::boolean, false),
      articulo.nombre, articulo.unidad_medida, articulo.seguimiento, articulo.requiere_devolucion,
      articulo.renovacion_meses, anterior, resultante)
    RETURNING id INTO linea_id;

    IF articulo.seguimiento = 'CANTIDAD' THEN
      error_linea := private.aplicar_saldo(deposito.id, articulo.id,
        nullif(linea->>'varianteId', '')::bigint, -(linea->>'cantidad')::integer,
        'ENTREGA', p_fecha, null, null, linea_id, null);
      IF error_linea IS NOT NULL THEN error := error_linea; RETURN NEXT; RETURN; END IF;
    ELSE
      UPDATE public.equipos SET estado = 'ASIGNADO' WHERE id = equipo.id;
    END IF;
  END LOOP;

  entrega_id := cabecera;
  RETURN NEXT;
END;
$$;

-- UC-47: baja definitiva de un equipo (no asignado): deja de estar disponible
-- y conserva su identificación y su historia de asignaciones.
CREATE FUNCTION private.baja_equipo(objetivo bigint, p_motivo text)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  equipo record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('equipos:administrar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  SELECT * INTO equipo FROM public.equipos WHERE id = objetivo FOR UPDATE;
  IF NOT FOUND THEN RETURN 'EQU-EQUIPO-INEXISTENTE'; END IF;
  IF equipo.estado = 'BAJA' THEN RETURN NULL; END IF;
  IF equipo.estado = 'ASIGNADO' THEN RETURN 'EQU-EQUIPO-ASIGNADO'; END IF;
  UPDATE public.equipos SET estado = 'BAJA', activo = false,
    motivo_baja = NULLIF(btrim(coalesce(p_motivo, '')), '') WHERE id = equipo.id;
  RETURN NULL;
END;
$$;

-- UC-50: devolución parcial o total (RN-EQU-05 y RN-EQU-06).
CREATE FUNCTION private.registrar_devolucion(
  p_linea bigint, p_fecha date, p_cantidad integer, p_estado text,
  p_deposito bigint, p_motivo text
)
RETURNS text
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  linea record;
  entrega record;
  pendiente integer;
  error_linea text;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario() LIMIT 1;
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('equipos:operar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF p_cantidad IS NULL OR p_cantidad <= 0 THEN RETURN 'EQU-CANTIDAD-INVALIDA'; END IF;

  SELECT * INTO linea FROM public.entrega_lineas WHERE id = p_linea FOR UPDATE;
  IF NOT FOUND THEN RETURN 'EQU-LINEA-INEXISTENTE'; END IF;
  SELECT * INTO entrega FROM public.entregas WHERE id = linea.entrega_id;
  IF p_fecha < entrega.fecha THEN RETURN 'EQU-FECHA-INVALIDA'; END IF;

  SELECT linea.cantidad - coalesce((SELECT sum(d.cantidad) FROM public.devoluciones d
    WHERE d.entrega_linea_id = linea.id), 0) INTO pendiente;
  IF p_cantidad > pendiente THEN RETURN 'EQU-DEVOLUCION-EXCEDIDA'; END IF;
  IF p_estado = 'APTA' AND p_deposito IS NULL THEN RETURN 'EQU-DEPOSITO-REQUERIDO'; END IF;
  IF p_deposito IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.depositos WHERE id = p_deposito AND activo) THEN
    RETURN 'EQU-DEPOSITO-INEXISTENTE';
  END IF;

  INSERT INTO public.devoluciones (entrega_linea_id, fecha, cantidad, estado, deposito_id, motivo)
    VALUES (linea.id, p_fecha, p_cantidad, p_estado::public.devolucion_estado, p_deposito,
      NULLIF(btrim(coalesce(p_motivo, '')), ''));

  IF linea.equipo_id IS NOT NULL THEN
    IF p_estado = 'APTA' THEN
      UPDATE public.equipos SET estado = 'DISPONIBLE', deposito_id = p_deposito WHERE id = linea.equipo_id;
    ELSIF p_estado = 'DANADA' THEN
      UPDATE public.equipos SET estado = 'NO_APTO',
        deposito_id = coalesce(p_deposito, deposito_id) WHERE id = linea.equipo_id;
    ELSE
      UPDATE public.equipos SET estado = 'BAJA' WHERE id = linea.equipo_id;
    END IF;
  ELSIF p_estado = 'APTA' THEN
    error_linea := private.aplicar_saldo(p_deposito, linea.articulo_id, linea.variante_id,
      p_cantidad, 'DEVOLUCION', p_fecha, p_motivo, null, linea.id, null);
    IF error_linea IS NOT NULL THEN RETURN error_linea; END IF;
  END IF;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION private.sumar_meses_equipos(date, integer), private.empresa_unica_id(),
  private.bloquear_saldo(bigint, bigint, bigint),
  private.aplicar_saldo(bigint, bigint, bigint, integer, public.stock_movimiento_tipo, date, text, text, bigint, uuid),
  private.crear_deposito(text, text), private.editar_deposito(bigint, text, text), private.guardar_articulo(jsonb),
  private.desactivar_articulo(bigint), private.desactivar_deposito(bigint),
  private.registrar_equipo(jsonb), private.baja_equipo(bigint, text), private.mover_stock(jsonb),
  private.registrar_entrega(bigint, date, text, text, bigint, jsonb),
  private.registrar_devolucion(bigint, date, integer, text, bigint, text)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.crear_deposito(text, text), private.editar_deposito(bigint, text, text), private.guardar_articulo(jsonb),
  private.desactivar_articulo(bigint), private.desactivar_deposito(bigint),
  private.registrar_equipo(jsonb), private.baja_equipo(bigint, text), private.mover_stock(jsonb),
  private.registrar_entrega(bigint, date, text, text, bigint, jsonb),
  private.registrar_devolucion(bigint, date, integer, text, bigint, text)
  TO rrhh_app;

-- Lectura con alcance (UC-51/52): `equipos:leer` + alcance del legajo.
CREATE FUNCTION private.puede_leer_equipos()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'equipos:leer' = ANY(actor.permisos)
  )
$$;

-- El catálogo (depósitos, artículos, variantes) se lee con equipos:leer: el
-- empleado lo necesita para ver sus propias líneas. Las existencias y los
-- movimientos son de operación (Admin, RRHH, Jefe) y no se aceptan acá.
CREATE FUNCTION private.equipos_catalogo_visible()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT private.puede_leer_equipos()
$$;

CREATE FUNCTION private.equipos_stock_visible()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'equipos:leer' = ANY(actor.permisos)
      AND actor.perfil IN ('ADMIN', 'RRHH', 'JEFE_UNIDAD')
  )
$$;

CREATE FUNCTION private.entrega_empleado_visible(objetivo bigint)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT private.puede_leer_equipos() AND EXISTS (
    SELECT 1 FROM public.empleados e
    WHERE e.id = objetivo AND private.puede_leer_empleado(e.id, e.usuario_id)
  )
$$;

CREATE FUNCTION private.equipo_visible(objetivo bigint)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'equipos:leer' = ANY(actor.permisos)
      AND CASE actor.perfil
        WHEN 'ADMIN' THEN true
        WHEN 'RRHH' THEN true
        WHEN 'EMPLEADO' THEN EXISTS (
          SELECT 1 FROM public.entregas en
          JOIN public.entrega_lineas l ON l.entrega_id = en.id
          JOIN public.empleados e ON e.id = en.empleado_id
          WHERE l.equipo_id = objetivo AND e.usuario_id = actor.id)
        WHEN 'JEFE_UNIDAD' THEN EXISTS (
          SELECT 1 FROM public.entregas en
          JOIN public.entrega_lineas l ON l.entrega_id = en.id
          JOIN public.empleado_unidad_negocio u ON u.empleado_id = en.empleado_id
          WHERE l.equipo_id = objetivo AND u.unidad_negocio_id::text = ANY(actor.unidades)
            AND u.vigente_desde <= (current_timestamp AT TIME ZONE 'America/Argentina/Buenos_Aires')::date
            AND (u.vigente_hasta IS NULL OR u.vigente_hasta >= (current_timestamp AT TIME ZONE 'America/Argentina/Buenos_Aires')::date))
        ELSE false
      END
  )
$$;

REVOKE ALL ON FUNCTION private.puede_leer_equipos(), private.equipos_catalogo_visible(),
  private.equipos_stock_visible(), private.entrega_empleado_visible(bigint), private.equipo_visible(bigint)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.puede_leer_equipos(), private.equipos_catalogo_visible(),
  private.equipos_stock_visible(), private.entrega_empleado_visible(bigint), private.equipo_visible(bigint) TO rrhh_app;

CREATE POLICY depositos_lectura ON public.depositos FOR SELECT TO rrhh_app
  USING (private.equipos_catalogo_visible());
CREATE POLICY articulos_lectura ON public.articulos FOR SELECT TO rrhh_app
  USING (private.equipos_catalogo_visible());
CREATE POLICY articulo_variantes_lectura ON public.articulo_variantes FOR SELECT TO rrhh_app
  USING (private.equipos_catalogo_visible());
CREATE POLICY existencias_lectura ON public.existencias FOR SELECT TO rrhh_app
  USING (private.equipos_stock_visible());
CREATE POLICY stock_movimientos_lectura ON public.stock_movimientos FOR SELECT TO rrhh_app
  USING (private.equipos_stock_visible());
CREATE POLICY equipos_lectura ON public.equipos FOR SELECT TO rrhh_app
  USING (private.equipo_visible(id));
CREATE POLICY entregas_lectura ON public.entregas FOR SELECT TO rrhh_app
  USING (private.entrega_empleado_visible(empleado_id));
CREATE POLICY entrega_lineas_lectura ON public.entrega_lineas FOR SELECT TO rrhh_app
  USING (EXISTS (SELECT 1 FROM public.entregas en
    WHERE en.id = entrega_lineas.entrega_id AND private.entrega_empleado_visible(en.empleado_id)));
CREATE POLICY devoluciones_lectura ON public.devoluciones FOR SELECT TO rrhh_app
  USING (EXISTS (SELECT 1 FROM public.entrega_lineas l
    JOIN public.entregas en ON en.id = l.entrega_id
    WHERE l.id = devoluciones.entrega_linea_id AND private.entrega_empleado_visible(en.empleado_id)));

-- RN-EQU-11: auditoría de cada cambio.
CREATE TRIGGER auditar_depositos AFTER INSERT OR UPDATE OR DELETE ON public.depositos
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();
CREATE TRIGGER auditar_articulos AFTER INSERT OR UPDATE OR DELETE ON public.articulos
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();
CREATE TRIGGER auditar_articulo_variantes AFTER INSERT OR UPDATE OR DELETE ON public.articulo_variantes
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();
CREATE TRIGGER auditar_existencias AFTER INSERT OR UPDATE OR DELETE ON public.existencias
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();
CREATE TRIGGER auditar_stock_movimientos AFTER INSERT OR UPDATE OR DELETE ON public.stock_movimientos
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();
CREATE TRIGGER auditar_equipos AFTER INSERT OR UPDATE OR DELETE ON public.equipos
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();
CREATE TRIGGER auditar_entregas AFTER INSERT OR UPDATE OR DELETE ON public.entregas
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();
CREATE TRIGGER auditar_entrega_lineas AFTER INSERT OR UPDATE OR DELETE ON public.entrega_lineas
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();
CREATE TRIGGER auditar_devoluciones AFTER INSERT OR UPDATE OR DELETE ON public.devoluciones
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();
