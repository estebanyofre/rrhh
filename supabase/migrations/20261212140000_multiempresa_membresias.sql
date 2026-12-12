-- TK-39 (ADR 0015): multiempresa con membresias, empresa activa y super admin de plataforma.
-- RN-AUT-01 pasa a correo unico global con perfil por membresia; RN-ORG-08 queda reemplazada.
-- contexto_usuario() conserva su firma: adentro resuelve la membresia de la empresa activa
-- (app.empresa_id, o la unica membresia activa si hay exactamente una). Los datos nuevos se
-- exponen con private.empresa_activa_id() y private.es_super_admin().

-- ============================================================
-- 1. Esquema: empresas mutiples, membresias, empresa en legajos
-- ============================================================
ALTER TABLE public.empresas ADD COLUMN activa boolean NOT NULL DEFAULT true;
ALTER TABLE public.usuarios ADD COLUMN es_super_admin boolean NOT NULL DEFAULT false;

DO $$ BEGIN
  CREATE TYPE public.estado_membresia AS ENUM ('PENDIENTE', 'ACTIVA', 'RECHAZADA');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE public.empresa_usuarios (
  empresa_id bigint NOT NULL REFERENCES public.empresas(id) ON DELETE restrict,
  usuario_id uuid NOT NULL REFERENCES public.usuarios(id) ON DELETE cascade,
  perfil_id bigint NOT NULL REFERENCES public.perfiles(id) ON DELETE restrict,
  activo boolean NOT NULL DEFAULT true,
  estado public.estado_membresia NOT NULL DEFAULT 'ACTIVA',
  ultimo_acceso_en timestamptz,
  creado_en timestamptz NOT NULL DEFAULT now(),
  actualizado_en timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (empresa_id, usuario_id)
);
CREATE INDEX empresa_usuarios_usuario_idx ON public.empresa_usuarios (usuario_id);
CREATE INDEX empresa_usuarios_perfil_idx ON public.empresa_usuarios (perfil_id);

-- Backfill: cada usuario actual queda como miembro (ACTIVA) de la empresa unica
-- con su perfil global actual. Sin empresa cargada no hay filas que migrar.
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT COALESCE(
    (SELECT un.empresa_id
     FROM public.empleados e
     JOIN public.empleado_unidad_negocio eu ON eu.empleado_id = e.id
     JOIN public.unidades_negocio un ON un.id = eu.unidad_negocio_id
     WHERE e.usuario_id = u.id
     ORDER BY eu.vigente_hasta NULLS FIRST, eu.id
     LIMIT 1),
    (SELECT emp.id FROM public.empresas emp ORDER BY emp.id LIMIT 1)
  ), u.id, u.perfil_id, true, 'ACTIVA'
FROM public.usuarios u
WHERE EXISTS (SELECT 1 FROM public.empresas emp ORDER BY emp.id LIMIT 1);

-- usuario_unidad_negocio: suma empresa_id y FK compuesta a la membresia.
ALTER TABLE public.usuario_unidad_negocio ADD COLUMN empresa_id bigint;
UPDATE public.usuario_unidad_negocio uun
SET empresa_id = un.empresa_id
FROM public.unidades_negocio un
WHERE un.id = uun.unidad_negocio_id;
ALTER TABLE public.usuario_unidad_negocio ALTER COLUMN empresa_id SET NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS unidades_negocio_empresa_id_unico
  ON public.unidades_negocio (empresa_id, id);
ALTER TABLE public.usuario_unidad_negocio
  ADD CONSTRAINT usuario_unidad_negocio_membresia_fk
  FOREIGN KEY (empresa_id, usuario_id) REFERENCES public.empresa_usuarios(empresa_id, usuario_id)
  ON DELETE cascade;
ALTER TABLE public.usuario_unidad_negocio
  ADD CONSTRAINT usuario_unidad_negocio_empresa_unidad_fk
  FOREIGN KEY (empresa_id, unidad_negocio_id) REFERENCES public.unidades_negocio(empresa_id, id)
  ON DELETE cascade;
ALTER TABLE public.usuario_unidad_negocio DROP CONSTRAINT usuario_unidad_negocio_pk;
ALTER TABLE public.usuario_unidad_negocio
  ADD PRIMARY KEY (empresa_id, usuario_id, unidad_negocio_id);

-- empleados: empresa_id obligatorio y unicidades por empresa.
ALTER TABLE public.empleados ADD COLUMN empresa_id bigint;
UPDATE public.empleados e SET empresa_id = COALESCE(
  (SELECT un.empresa_id FROM public.empleado_unidad_negocio eu
   JOIN public.unidades_negocio un ON un.id = eu.unidad_negocio_id
   WHERE eu.empleado_id = e.id ORDER BY eu.vigente_hasta NULLS FIRST, eu.id LIMIT 1),
  (SELECT c.empresa_id FROM public.empleado_categorias ec
   JOIN public.categorias c ON c.id = ec.categoria_id
   WHERE ec.empleado_id = e.id ORDER BY ec.vigente_hasta NULLS FIRST, ec.id LIMIT 1),
  (SELECT fp.empresa_id FROM public.formas_pago fp WHERE fp.id = e.forma_pago_default_id),
  (SELECT emp.id FROM public.empresas emp ORDER BY emp.id LIMIT 1)
);
ALTER TABLE public.empleados ALTER COLUMN empresa_id SET NOT NULL;
ALTER TABLE public.empleados
  ADD CONSTRAINT empleados_empresa_fk FOREIGN KEY (empresa_id) REFERENCES public.empresas(id) ON DELETE restrict;
DROP INDEX IF EXISTS public.empleados_legajo_unico;
DROP INDEX IF EXISTS public.empleados_dni_unico;
DROP INDEX IF EXISTS public.empleados_cuil_unico;
DROP INDEX IF EXISTS public.empleados_cuitunico;
DROP INDEX IF EXISTS public.empleados_cuit_unico;
DROP INDEX IF EXISTS public.empleados_cuit_cuil_unico;
DROP INDEX IF EXISTS public.empleados_usuario_unico;
CREATE UNIQUE INDEX empleados_empresa_legajo_unico ON public.empleados (empresa_id, legajo);
CREATE UNIQUE INDEX empleados_empresa_dni_unico ON public.empleados (empresa_id, dni);
CREATE UNIQUE INDEX empleados_empresa_cuit_cuil_unico ON public.empleados (empresa_id, cuit_cuil);
CREATE UNIQUE INDEX empleados_empresa_usuario_unico ON public.empleados (empresa_id, usuario_id);

-- El perfil sale de usuarios: vive en la membresia.
ALTER TABLE public.usuarios DROP COLUMN perfil_id;

ALTER TABLE public.empresa_usuarios ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.empresa_usuarios FROM PUBLIC, anon, authenticated, service_role;

-- RN-AUT-11: un super admin no puede tener membresias.
CREATE FUNCTION private.proteger_super_admin_sin_membresias()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.usuarios u WHERE u.id = NEW.usuario_id AND u.es_super_admin) THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'PLT-SUPERADMIN-SIN-MEMBRESIA';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER proteger_super_admin_sin_membresias
  BEFORE INSERT OR UPDATE ON public.empresa_usuarios
  FOR EACH ROW EXECUTE FUNCTION private.proteger_super_admin_sin_membresias();
REVOKE ALL ON FUNCTION private.proteger_super_admin_sin_membresias() FROM PUBLIC, anon, authenticated, service_role;

-- ============================================================
-- 2. Contexto por membresia y empresa activa
-- ============================================================
CREATE OR REPLACE FUNCTION private.empresa_activa_id()
RETURNS bigint LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  WITH solicitado AS (
    SELECT coalesce(pg_catalog.current_setting('app.empresa_id', true), '') AS valor
  )
  SELECT m.empresa_id
  FROM solicitado s
  JOIN public.usuarios u
    ON u.id::text = pg_catalog.current_setting('app.usuario_id', true)
  JOIN public.empresa_usuarios m ON m.usuario_id = u.id AND m.activo AND m.estado = 'ACTIVA'
  JOIN public.empresas e ON e.id = m.empresa_id AND e.activa
  WHERE u.activo
    AND (
      (CASE WHEN s.valor ~ '^[0-9]+$' THEN m.empresa_id = s.valor::bigint ELSE false END)
      -- Sin empresa valida pedida (ausente, revocada o suspendida): la unica
      -- membresia activa, si hay exactamente una. Con varias, ninguna: el
      -- usuario elige en la pagina intermedia (TK-39).
      OR (
        NOT EXISTS (
          SELECT 1 FROM public.empresa_usuarios mx
          JOIN public.empresas ex ON ex.id = mx.empresa_id AND ex.activa
          WHERE mx.usuario_id = u.id AND mx.activo AND mx.estado = 'ACTIVA'
            AND mx.empresa_id = (CASE WHEN s.valor ~ '^[0-9]+$' THEN s.valor::bigint END)
        )
        AND (SELECT count(*) FROM public.empresa_usuarios m2
             JOIN public.empresas e2 ON e2.id = m2.empresa_id AND e2.activa
             WHERE m2.usuario_id = u.id AND m2.activo AND m2.estado = 'ACTIVA') = 1
      )
    )
$$;
REVOKE ALL ON FUNCTION private.empresa_activa_id() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.empresa_activa_id() TO rrhh_app;

CREATE OR REPLACE FUNCTION private.es_super_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.usuarios u
    WHERE u.id::text = pg_catalog.current_setting('app.usuario_id', true)
      AND u.activo AND u.es_super_admin
  )
$$;
REVOKE ALL ON FUNCTION private.es_super_admin() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.es_super_admin() TO rrhh_app;

-- Existia solo en el diseno propuesto (03-der §11.1); se crea ahora porque
-- las funciones de membresia la necesitan.
CREATE OR REPLACE FUNCTION private.usuario_actual()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT CASE
    WHEN pg_catalog.current_setting('app.usuario_id', true) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      THEN pg_catalog.current_setting('app.usuario_id', true)::uuid
    ELSE auth.uid()
  END
$$;
REVOKE ALL ON FUNCTION private.usuario_actual() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.usuario_actual() TO rrhh_app;

-- Misma firma que la version de una empresa; el perfil sale de la membresia
-- de la empresa activa. Para el super admin: perfil '', perfil_activo true
-- (plataforma activa sin perfil) y sin permisos de empresa.
CREATE OR REPLACE FUNCTION private.contexto_usuario()
RETURNS TABLE (
  id uuid, email text, nombres text, apellido text, perfil text,
  perfil_activo boolean, usuario_activo boolean, permisos text[], unidades text[]
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT u.id, u.email, u.nombres, u.apellido,
    COALESCE(p.codigo, ''),
    (u.es_super_admin OR COALESCE(p.activo, false)),
    u.activo,
    COALESCE((
      SELECT array_agg(perm.codigo ORDER BY perm.codigo)
      FROM public.empresa_usuarios m
      JOIN public.perfil_permisos pp ON pp.perfil_id = m.perfil_id
      JOIN public.permisos perm ON perm.id = pp.permiso_id
      WHERE m.usuario_id = u.id AND m.empresa_id = private.empresa_activa_id()
    ), ARRAY[]::text[]),
    COALESCE((
      SELECT array_agg(uun.unidad_negocio_id::text ORDER BY uun.unidad_negocio_id)
      FROM public.usuario_unidad_negocio uun
      WHERE uun.usuario_id = u.id AND uun.empresa_id = private.empresa_activa_id()
    ), ARRAY[]::text[])
  FROM public.usuarios u
  LEFT JOIN public.empresa_usuarios m
    ON m.usuario_id = u.id AND m.empresa_id = private.empresa_activa_id()
  LEFT JOIN public.perfiles p ON p.id = m.perfil_id
  WHERE u.id::text = pg_catalog.current_setting('app.usuario_id', true)
$$;
REVOKE ALL ON FUNCTION private.contexto_usuario() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.contexto_usuario() TO rrhh_app;

CREATE OR REPLACE FUNCTION private.usuario_activo()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.usuarios u
    WHERE u.id::text = pg_catalog.current_setting('app.usuario_id', true)
      AND u.activo
      AND (
        u.es_super_admin
        OR EXISTS (
          SELECT 1 FROM public.empresa_usuarios m
          JOIN public.perfiles p ON p.id = m.perfil_id AND p.activo
          WHERE m.usuario_id = u.id AND m.empresa_id = private.empresa_activa_id()
        )
      )
  )
$$;
REVOKE ALL ON FUNCTION private.usuario_activo() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.usuario_activo() TO rrhh_app;

-- RN-AUT-04 + TK-39: ademas del alcance, el legajo debe ser de la empresa activa.
CREATE OR REPLACE FUNCTION private.puede_leer_empleado(objetivo bigint, usuario_vinculado uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    CROSS JOIN (SELECT (current_timestamp AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS hoy) fecha
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'personal:leer' = ANY(actor.permisos)
      AND EXISTS (
        SELECT 1 FROM public.empleados e
        WHERE e.id = objetivo AND e.empresa_id = private.empresa_activa_id()
      )
      AND CASE actor.perfil
        WHEN 'EMPLEADO' THEN usuario_vinculado = actor.id
        WHEN 'JEFE_UNIDAD' THEN usuario_vinculado = actor.id OR EXISTS (
          SELECT 1 FROM public.empleado_unidad_negocio u
          WHERE u.empleado_id = objetivo AND u.unidad_negocio_id::text = ANY(actor.unidades)
            AND u.vigente_desde <= fecha.hoy AND (u.vigente_hasta IS NULL OR u.vigente_hasta >= fecha.hoy)
        )
        ELSE actor.perfil IN ('ADMIN', 'RRHH', 'FINANZAS')
      END
  )
$$;
REVOKE ALL ON FUNCTION private.puede_leer_empleado(bigint, uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.puede_leer_empleado(bigint, uuid) TO rrhh_app;

CREATE OR REPLACE FUNCTION private.legajo_para_recibos()
RETURNS bigint LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT e.id
  FROM private.contexto_usuario() a
  JOIN public.empleados e ON e.usuario_id = a.id AND e.empresa_id = private.empresa_activa_id()
  WHERE a.usuario_activo AND a.perfil_activo AND (
    'planilla:leer' = ANY(a.permisos) OR EXISTS (
      SELECT 1 FROM public.perfiles f
      JOIN public.perfil_permisos fp ON fp.perfil_id = f.id
      JOIN public.permisos permiso ON permiso.id = fp.permiso_id
      WHERE f.codigo = 'EMPLEADO' AND f.activo AND permiso.codigo = 'planilla:leer'
    )
  )
$$;
REVOKE ALL ON FUNCTION private.legajo_para_recibos() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.legajo_para_recibos() TO rrhh_app;

-- Indicadores: la unidad del hecho debe ser de la empresa activa.
CREATE OR REPLACE FUNCTION private.puede_leer_indicador(permiso text, unidad bigint)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM private.contexto_usuario() a
    WHERE a.usuario_activo AND a.perfil_activo AND permiso = ANY(a.permisos)
      AND private.empresa_activa_id() IS NOT NULL
      AND (a.perfil <> 'JEFE_UNIDAD' OR unidad::text = ANY(a.unidades))
      AND (
        unidad IS NULL
        OR EXISTS (SELECT 1 FROM public.unidades_negocio un
                   WHERE un.id = unidad AND un.empresa_id = private.empresa_activa_id())
      )
  )
$$;
REVOKE ALL ON FUNCTION private.puede_leer_indicador(text, bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.puede_leer_indicador(text, bigint) TO rrhh_app;

CREATE OR REPLACE FUNCTION private.planilla_pagada_para_indicadores(planilla bigint)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT private.puede_leer_indicador('reportes:sueldos', NULL) AND EXISTS (
    SELECT 1 FROM public.planillas p
    JOIN public.periodos_liquidacion pe ON pe.id = p.periodo_id
    WHERE p.id = planilla AND p.estado = 'PAGADA' AND pe.empresa_id = private.empresa_activa_id()
  )
$$;
REVOKE ALL ON FUNCTION private.planilla_pagada_para_indicadores(bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.planilla_pagada_para_indicadores(bigint) TO rrhh_app;

-- ============================================================
-- 3. Triggers de coherencia de empresa (red sobre escritores existentes)
--    Con contexto de aplicacion (app.usuario_id) y sin ser super admin,
--    toda fila nueva debe ser de la empresa activa. Sin contexto (owner,
--    migraciones, seed) no se aplica.
-- ============================================================
CREATE FUNCTION private.exigir_empresa_activa_directa()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor_text text := pg_catalog.current_setting('app.usuario_id', true);
BEGIN
  IF actor_text IS NULL OR actor_text = '' OR private.es_super_admin() THEN
    RETURN NEW;
  END IF;
  -- Sin empresa activa resuelta (inactivo o sin membresia) no se anticipa el
  -- rechazo: la RLS de rrhh_app niega con su error propio.
  IF private.empresa_activa_id() IS NOT NULL
     AND NEW.empresa_id IS DISTINCT FROM private.empresa_activa_id() THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'AUT-FUERA-DE-ALCANCE';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.exigir_empresa_activa_directa() FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION private.empleado_empresa_coherente()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor_text text := pg_catalog.current_setting('app.usuario_id', true);
  forma_empresa bigint;
BEGIN
  IF NEW.empresa_id IS NULL THEN
    SELECT fp.empresa_id INTO forma_empresa FROM public.formas_pago fp WHERE fp.id = NEW.forma_pago_default_id;
    NEW.empresa_id := forma_empresa;
  ELSE
    SELECT fp.empresa_id INTO forma_empresa FROM public.formas_pago fp WHERE fp.id = NEW.forma_pago_default_id;
    IF forma_empresa IS DISTINCT FROM NEW.empresa_id THEN
      RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'AUT-FUERA-DE-ALCANCE';
    END IF;
  END IF;
  IF actor_text IS NULL OR actor_text = '' OR private.es_super_admin() THEN
    RETURN NEW;
  END IF;
  IF private.empresa_activa_id() IS NOT NULL
     AND NEW.empresa_id IS DISTINCT FROM private.empresa_activa_id() THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'AUT-FUERA-DE-ALCANCE';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.empleado_empresa_coherente() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER empleado_empresa_coherente
  BEFORE INSERT OR UPDATE OF empresa_id, forma_pago_default_id ON public.empleados
  FOR EACH ROW EXECUTE FUNCTION private.empleado_empresa_coherente();

CREATE FUNCTION private.asignacion_empresa_coherente()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  empleado_empresa bigint;
  recurso_empresa bigint;
BEGIN
  SELECT e.empresa_id INTO empleado_empresa FROM public.empleados e WHERE e.id = NEW.empleado_id;
  IF TG_TABLE_NAME = 'empleado_unidad_negocio' THEN
    SELECT un.empresa_id INTO recurso_empresa FROM public.unidades_negocio un WHERE un.id = NEW.unidad_negocio_id;
  ELSE
    SELECT c.empresa_id INTO recurso_empresa FROM public.categorias c WHERE c.id = NEW.categoria_id;
  END IF;
  IF recurso_empresa IS DISTINCT FROM empleado_empresa THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'AUT-FUERA-DE-ALCANCE';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.asignacion_empresa_coherente() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER asignacion_unidad_empresa_coherente
  BEFORE INSERT OR UPDATE OF empleado_id, unidad_negocio_id ON public.empleado_unidad_negocio
  FOR EACH ROW EXECUTE FUNCTION private.asignacion_empresa_coherente();
CREATE TRIGGER asignacion_categoria_empresa_coherente
  BEFORE INSERT OR UPDATE OF empleado_id, categoria_id ON public.empleado_categorias
  FOR EACH ROW EXECUTE FUNCTION private.asignacion_empresa_coherente();

CREATE FUNCTION private.recurso_padre_empresa_coherente()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  padre_empresa bigint;
  actor_text text := pg_catalog.current_setting('app.usuario_id', true);
  fila jsonb := to_jsonb(NEW);
BEGIN
  IF fila ? 'categoria_id' AND (fila ->> 'categoria_id') IS NOT NULL THEN
    SELECT p.empresa_id INTO padre_empresa FROM public.categorias p
    WHERE p.id = (fila ->> 'categoria_id')::bigint;
  ELSIF fila ? 'concepto_id' AND (fila ->> 'concepto_id') IS NOT NULL THEN
    SELECT p.empresa_id INTO padre_empresa FROM public.conceptos p
    WHERE p.id = (fila ->> 'concepto_id')::bigint;
  ELSIF fila ? 'articulo_id' AND (fila ->> 'articulo_id') IS NOT NULL THEN
    SELECT p.empresa_id INTO padre_empresa FROM public.articulos p
    WHERE p.id = (fila ->> 'articulo_id')::bigint;
  END IF;
  IF actor_text IS NULL OR actor_text = '' OR private.es_super_admin() THEN
    RETURN NEW;
  END IF;
  IF private.empresa_activa_id() IS NOT NULL
     AND padre_empresa IS DISTINCT FROM private.empresa_activa_id() THEN
    RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'AUT-FUERA-DE-ALCANCE';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.recurso_padre_empresa_coherente() FROM PUBLIC, anon, authenticated, service_role;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'unidades_negocio','categorias','formas_pago','tipos_falta','niveles_sancion',
    'escalas_antiguedad','conceptos','periodos_liquidacion','recargos_horas',
    'grupos_vacacionales','depositos','articulos','equipos','empresa_usuarios'
  ] LOOP
    EXECUTE format(
      'CREATE TRIGGER empresa_activa_directa BEFORE INSERT OR UPDATE OF empresa_id ON public.%I
       FOR EACH ROW EXECUTE FUNCTION private.exigir_empresa_activa_directa()', t);
  END LOOP;
END $$;

CREATE TRIGGER empresa_activa_categoria_precios
  BEFORE INSERT OR UPDATE OF categoria_id ON public.categoria_precios
  FOR EACH ROW EXECUTE FUNCTION private.recurso_padre_empresa_coherente();
CREATE TRIGGER empresa_activa_presentismos
  BEFORE INSERT OR UPDATE OF categoria_id ON public.presentismos
  FOR EACH ROW EXECUTE FUNCTION private.recurso_padre_empresa_coherente();
CREATE TRIGGER empresa_activa_conceptos_valores
  BEFORE INSERT OR UPDATE OF concepto_id ON public.conceptos_valores
  FOR EACH ROW EXECUTE FUNCTION private.recurso_padre_empresa_coherente();
CREATE TRIGGER empresa_activa_articulo_variantes
  BEFORE INSERT OR UPDATE OF articulo_id ON public.articulo_variantes
  FOR EACH ROW EXECUTE FUNCTION private.recurso_padre_empresa_coherente();

-- usuario_unidad_negocio sin empresa (cargas viejas): se deriva de la unidad.
CREATE FUNCTION private.usuario_unidad_empresa()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NEW.empresa_id IS NULL THEN
    SELECT un.empresa_id INTO NEW.empresa_id FROM public.unidades_negocio un WHERE un.id = NEW.unidad_negocio_id;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.usuario_unidad_empresa() FROM PUBLIC, anon, authenticated, service_role;
CREATE TRIGGER usuario_unidad_empresa
  BEFORE INSERT OR UPDATE OF empresa_id, unidad_negocio_id ON public.usuario_unidad_negocio
  FOR EACH ROW EXECUTE FUNCTION private.usuario_unidad_empresa();

-- ============================================================
-- 4. Identidad por membresia (UC-02/03/04 redefinidos)
-- ============================================================
CREATE OR REPLACE FUNCTION private.registrar_invitacion(
  nuevo_id uuid, correo text, nombres text, apellido text, perfil text, unidades bigint[]
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  operador record;
  destino bigint;
BEGIN
  SELECT * INTO operador FROM private.contexto_usuario();
  IF NOT FOUND OR NOT operador.usuario_activo OR NOT operador.perfil_activo
     OR NOT ('usuarios:administrar' = ANY(operador.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF operador.perfil <> 'ADMIN' AND
     (operador.perfil <> 'RRHH' OR perfil NOT IN ('EMPLEADO', 'JEFE_UNIDAD')) THEN
    RETURN 'AUT-PERMISO-INSUFICIENTE';
  END IF;
  SELECT p.id INTO destino FROM public.perfiles p WHERE p.codigo = perfil AND p.activo;
  IF NOT FOUND THEN RETURN 'AUT-PERMISO-INSUFICIENTE'; END IF;
  IF perfil = 'JEFE_UNIDAD' AND coalesce(cardinality(unidades), 0) = 0 THEN
    RETURN 'USR-JEFE-SIN-UNIDAD';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM auth.users a
    WHERE a.id = nuevo_id AND a.email = correo
      AND (a.invited_at IS NOT NULL OR a.email_confirmed_at IS NOT NULL)
  ) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;

  INSERT INTO public.usuarios (id, email, nombres, apellido)
  VALUES (nuevo_id, correo, nombres, apellido);
  INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
  VALUES (private.empresa_activa_id(), nuevo_id, destino, true, 'ACTIVA');
  IF perfil = 'JEFE_UNIDAD' THEN
    INSERT INTO public.usuario_unidad_negocio (empresa_id, usuario_id, unidad_negocio_id)
    SELECT private.empresa_activa_id(), nuevo_id, unidad FROM unnest(unidades) AS u(unidad);
  END IF;
  RETURN NULL;
EXCEPTION
  WHEN unique_violation THEN RETURN 'USR-EMAIL-DUPLICADO';
  WHEN foreign_key_violation THEN RETURN 'AUT-FUERA-DE-ALCANCE';
END;
$$;
REVOKE ALL ON FUNCTION private.registrar_invitacion(uuid, text, text, text, text, bigint[])
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.registrar_invitacion(uuid, text, text, text, text, bigint[]) TO rrhh_app;

-- UC-54: invitar a quien ya existe, sin recrear la cuenta; queda PENDIENTE.
-- El legajo opcional (UC-15) se vincula ya: sin membresia ACTIVA el contexto
-- no lo expone, y recien al aceptar accede a sus propios datos.
DROP FUNCTION IF EXISTS private.registrar_invitacion_existente(text, text, bigint[]);
CREATE FUNCTION private.registrar_invitacion_existente(
  correo text, perfil text, unidades bigint[], legajo_id bigint DEFAULT NULL
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  operador record;
  destino bigint;
  invitado record;
  destino_perfil bigint;
BEGIN
  SELECT * INTO operador FROM private.contexto_usuario();
  IF NOT FOUND OR NOT operador.usuario_activo OR NOT operador.perfil_activo
     OR NOT ('usuarios:administrar' = ANY(operador.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF operador.perfil <> 'ADMIN' AND
     (operador.perfil <> 'RRHH' OR perfil NOT IN ('EMPLEADO', 'JEFE_UNIDAD')) THEN
    RETURN 'AUT-PERMISO-INSUFICIENTE';
  END IF;
  SELECT p.id INTO destino_perfil FROM public.perfiles p WHERE p.codigo = perfil AND p.activo;
  IF NOT FOUND THEN RETURN 'AUT-PERMISO-INSUFICIENTE'; END IF;
  IF perfil = 'JEFE_UNIDAD' AND coalesce(cardinality(unidades), 0) = 0 THEN
    RETURN 'USR-JEFE-SIN-UNIDAD';
  END IF;
  SELECT u.id, u.es_super_admin INTO invitado
  FROM public.usuarios u WHERE lower(u.email) = lower(btrim(correo));
  IF NOT FOUND THEN RETURN 'USR-USUARIO-INEXISTENTE'; END IF;
  IF invitado.es_super_admin THEN RETURN 'USR-SUPERADMIN-NO-INVITABLE'; END IF;
  IF legajo_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.empleados e
    WHERE e.id = legajo_id AND e.empresa_id = private.empresa_activa_id()
      AND (e.usuario_id IS NULL OR e.usuario_id = invitado.id)
  ) THEN
    RETURN 'USR-LEGAJO-YA-VINCULADO';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.empresa_usuarios m
    WHERE m.empresa_id = private.empresa_activa_id() AND m.usuario_id = invitado.id
      AND m.estado IN ('ACTIVA', 'PENDIENTE')
  ) THEN
    RETURN 'USR-YA-ES-MIEMBRO';
  END IF;

  INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
  VALUES (private.empresa_activa_id(), invitado.id, destino_perfil, true, 'PENDIENTE')
  ON CONFLICT (empresa_id, usuario_id) DO UPDATE
    SET perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'PENDIENTE',
        actualizado_en = statement_timestamp();
  DELETE FROM public.usuario_unidad_negocio
    WHERE empresa_id = private.empresa_activa_id() AND usuario_id = invitado.id;
  IF perfil = 'JEFE_UNIDAD' THEN
    INSERT INTO public.usuario_unidad_negocio (empresa_id, usuario_id, unidad_negocio_id)
    SELECT DISTINCT private.empresa_activa_id(), invitado.id, unidad
    FROM unnest(unidades) AS u(unidad);
  END IF;
  IF legajo_id IS NOT NULL THEN
    UPDATE public.empleados SET usuario_id = invitado.id
    WHERE id = legajo_id AND empresa_id = private.empresa_activa_id();
  END IF;
  RETURN NULL;
EXCEPTION
  WHEN foreign_key_violation THEN RETURN 'AUT-FUERA-DE-ALCANCE';
END;
$$;
REVOKE ALL ON FUNCTION private.registrar_invitacion_existente(text, text, bigint[], bigint)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.registrar_invitacion_existente(text, text, bigint[], bigint) TO rrhh_app;

-- Busca un usuario global por correo exacto para invitarlo a una empresa.
--rrhh_app no lee usuarios directo: solo quien administra usuarios en la
-- empresa activa, o el super admin preparando un primer administrador.
CREATE FUNCTION private.id_usuario_por_email(correo text)
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT u.id FROM public.usuarios u
  WHERE lower(u.email) = lower(btrim(correo))
    AND (
      private.es_super_admin()
      OR EXISTS (
        SELECT 1 FROM private.contexto_usuario() actor
        WHERE actor.usuario_activo AND actor.perfil_activo
          AND 'usuarios:administrar' = ANY(actor.permisos)
      )
    )
$$;
REVOKE ALL ON FUNCTION private.id_usuario_por_email(text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.id_usuario_por_email(text) TO rrhh_app;

-- UC-58: aceptar o rechazar la invitacion propia.
CREATE FUNCTION private.aceptar_membresia(empresa bigint)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF private.es_super_admin() THEN RETURN 'AUT-SIN-PERMISO'; END IF;
  UPDATE public.empresa_usuarios m
    SET estado = 'ACTIVA', actualizado_en = statement_timestamp()
    FROM public.empresas e
    WHERE m.empresa_id = empresa AND e.id = m.empresa_id AND e.activa
      AND m.usuario_id = private.usuario_actual() AND m.estado = 'PENDIENTE'
      AND (m.perfil_id NOT IN (SELECT id FROM public.perfiles WHERE codigo = 'JEFE_UNIDAD')
           OR EXISTS (SELECT 1 FROM public.usuario_unidad_negocio uun
                      WHERE uun.empresa_id = m.empresa_id AND uun.usuario_id = m.usuario_id));
  IF NOT FOUND THEN
    IF EXISTS (SELECT 1 FROM public.empresa_usuarios m
               WHERE m.empresa_id = empresa AND m.usuario_id = private.usuario_actual()
                 AND m.estado = 'PENDIENTE') THEN
      RETURN 'USR-JEFE-SIN-UNIDAD';
    END IF;
    RETURN 'USR-SIN-INVITACION';
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION private.aceptar_membresia(bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.aceptar_membresia(bigint) TO rrhh_app;

CREATE FUNCTION private.rechazar_membresia(empresa bigint)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  UPDATE public.empresa_usuarios
    SET estado = 'RECHAZADA', actualizado_en = statement_timestamp()
    WHERE empresa_id = empresa AND usuario_id = private.usuario_actual() AND estado = 'PENDIENTE';
  IF NOT FOUND THEN RETURN 'USR-SIN-INVITACION'; END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION private.rechazar_membresia(bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.rechazar_membresia(bigint) TO rrhh_app;

CREATE FUNCTION private.cancelar_membresia_pendiente(empresa bigint, objetivo uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  operador record;
BEGIN
  IF NOT private.es_super_admin() THEN
    SELECT * INTO operador FROM private.contexto_usuario();
    IF NOT FOUND OR private.empresa_activa_id() IS DISTINCT FROM empresa
       OR NOT operador.usuario_activo OR NOT operador.perfil_activo
       OR operador.perfil <> 'ADMIN'
       OR NOT ('usuarios:administrar' = ANY(operador.permisos)) THEN
      RETURN 'AUT-SIN-PERMISO';
    END IF;
  END IF;
  DELETE FROM public.empresa_usuarios
    WHERE empresa_id = empresa AND usuario_id = objetivo AND estado = 'PENDIENTE';
  IF NOT FOUND THEN RETURN 'USR-SIN-INVITACION'; END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION private.cancelar_membresia_pendiente(bigint, uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.cancelar_membresia_pendiente(bigint, uuid) TO rrhh_app;

CREATE FUNCTION private.registrar_ultimo_acceso(empresa bigint)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = ''
AS $$
  UPDATE public.empresa_usuarios
  SET ultimo_acceso_en = statement_timestamp(), actualizado_en = statement_timestamp()
  WHERE empresa_id = empresa AND usuario_id = private.usuario_actual();
$$;
REVOKE ALL ON FUNCTION private.registrar_ultimo_acceso(bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.registrar_ultimo_acceso(bigint) TO rrhh_app;

DROP FUNCTION IF EXISTS private.listar_usuarios();
CREATE FUNCTION private.listar_usuarios()
RETURNS TABLE (
  id uuid, nombre text, email text, perfil text, unidades text[],
  activo boolean, ultimo_acceso_en text, estado text
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT u.id, coalesce(nullif(trim(u.nombres || ' ' || u.apellido), ''), u.email),
    u.email, p.codigo, ARRAY(
      SELECT un.nombre
      FROM public.usuario_unidad_negocio AS asignacion
      JOIN public.unidades_negocio AS un ON un.id = asignacion.unidad_negocio_id
      WHERE asignacion.usuario_id = u.id AND asignacion.empresa_id = private.empresa_activa_id()
      ORDER BY un.codigo, un.id
    ), m.activo, coalesce(a.last_sign_in_at, m.ultimo_acceso_en)::text, m.estado::text
  FROM public.usuarios AS u
  JOIN public.empresa_usuarios AS m
    ON m.usuario_id = u.id AND m.empresa_id = private.empresa_activa_id()
  JOIN public.perfiles AS p ON p.id = m.perfil_id
  LEFT JOIN auth.users AS a ON a.id = u.id
  WHERE EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS operador
    WHERE operador.usuario_activo AND operador.perfil_activo
      AND operador.perfil IN ('ADMIN', 'RRHH')
      AND 'usuarios:administrar' = ANY(operador.permisos)
  )
  ORDER BY u.apellido, u.nombres, u.id
$$;
REVOKE ALL ON FUNCTION private.listar_usuarios() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.listar_usuarios() TO rrhh_app;

CREATE OR REPLACE FUNCTION private.alcance_para_editar(objetivo uuid)
RETURNS bigint[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT ARRAY(
    SELECT u.unidad_negocio_id
    FROM public.usuario_unidad_negocio AS u
    WHERE u.usuario_id = objetivo AND u.empresa_id = private.empresa_activa_id()
  )
  FROM private.contexto_usuario() AS actor
  WHERE actor.usuario_activo AND actor.perfil_activo AND actor.perfil = 'ADMIN'
    AND 'usuarios:administrar' = ANY(actor.permisos)
$$;
REVOKE ALL ON FUNCTION private.alcance_para_editar(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.alcance_para_editar(uuid) TO rrhh_app;

CREATE OR REPLACE FUNCTION private.modificar_perfil_y_alcance(objetivo uuid, nuevo_perfil text, unidades bigint[])
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor record;
  destino bigint;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario();
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('usuarios:administrar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF actor.perfil <> 'ADMIN' THEN RETURN 'AUT-PERMISO-INSUFICIENTE'; END IF;
  IF nuevo_perfil = 'JEFE_UNIDAD' AND coalesce(cardinality(unidades), 0) = 0 THEN
    RETURN 'USR-JEFE-SIN-UNIDAD';
  END IF;
  SELECT p.id INTO destino FROM public.perfiles p WHERE p.codigo = nuevo_perfil AND p.activo;
  IF NOT FOUND THEN RETURN 'AUT-PERMISO-INSUFICIENTE'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM public.empresa_usuarios m
    WHERE m.empresa_id = private.empresa_activa_id() AND m.usuario_id = objetivo
  ) THEN
    RETURN 'USR-NO-MIEMBRO';
  END IF;

  UPDATE public.empresa_usuarios
    SET perfil_id = destino, actualizado_en = statement_timestamp()
    WHERE empresa_id = private.empresa_activa_id() AND usuario_id = objetivo;
  DELETE FROM public.usuario_unidad_negocio
    WHERE empresa_id = private.empresa_activa_id() AND usuario_id = objetivo;
  IF nuevo_perfil = 'JEFE_UNIDAD' THEN
    INSERT INTO public.usuario_unidad_negocio (empresa_id, usuario_id, unidad_negocio_id)
    SELECT DISTINCT private.empresa_activa_id(), objetivo, unidad FROM unnest(unidades) AS u(unidad);
  END IF;
  RETURN NULL;
EXCEPTION
  WHEN foreign_key_violation OR not_null_violation THEN RETURN 'AUT-FUERA-DE-ALCANCE';
END;
$$;
REVOKE ALL ON FUNCTION private.modificar_perfil_y_alcance(uuid, text, bigint[])
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.modificar_perfil_y_alcance(uuid, text, bigint[]) TO rrhh_app;

CREATE OR REPLACE FUNCTION private.cambiar_estado_usuario(objetivo uuid, nuevo_estado boolean)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actor record;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario();
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('usuarios:administrar' = ANY(actor.permisos)) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  IF actor.perfil <> 'ADMIN' THEN RETURN 'AUT-PERMISO-INSUFICIENTE'; END IF;

  UPDATE public.empresa_usuarios
    SET activo = nuevo_estado, actualizado_en = statement_timestamp()
    WHERE empresa_id = private.empresa_activa_id() AND usuario_id = objetivo
      AND activo IS DISTINCT FROM nuevo_estado;
  IF NOT FOUND AND NOT EXISTS (
    SELECT 1 FROM public.empresa_usuarios m
    WHERE m.empresa_id = private.empresa_activa_id() AND m.usuario_id = objetivo
  ) THEN
    RETURN 'USR-NO-MIEMBRO';
  END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION private.cambiar_estado_usuario(uuid, boolean) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.cambiar_estado_usuario(uuid, boolean) TO rrhh_app;

-- ============================================================
-- 5. Plataforma: empresas, primer administrador, suspension, estadisticas
-- ============================================================
CREATE FUNCTION private.registrar_empresa_de_plataforma(
  nombre_empresa text, razon_social_empresa text, cuit_empresa text, nombre_fantasia_empresa text
) RETURNS TABLE (id bigint, error text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  nueva_id bigint;
BEGIN
  IF NOT private.es_super_admin() THEN
    RETURN QUERY SELECT NULL::bigint, 'AUT-SIN-PERMISO'::text;
    RETURN;
  END IF;
  IF coalesce(btrim(nombre_empresa), '') = '' THEN
    RETURN QUERY SELECT NULL::bigint, 'PLT-NOMBRE-VACIO'::text;
    RETURN;
  END IF;
  IF NULLIF(btrim(cuit_empresa), '') IS NOT NULL AND btrim(cuit_empresa) !~ '^[0-9]{11}$' THEN
    RETURN QUERY SELECT NULL::bigint, 'ORG-EMPRESA-CUIT-INVALIDO'::text;
    RETURN;
  END IF;
  INSERT INTO public.empresas (nombre, razon_social, cuit, nombre_fantasia)
  VALUES (
    btrim(nombre_empresa), NULLIF(btrim(razon_social_empresa), ''),
    NULLIF(btrim(cuit_empresa), ''), NULLIF(btrim(nombre_fantasia_empresa), '')
  )
  RETURNING empresas.id INTO nueva_id;
  RETURN QUERY SELECT nueva_id, NULL::text;
END;
$$;
REVOKE ALL ON FUNCTION private.registrar_empresa_de_plataforma(text, text, text, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.registrar_empresa_de_plataforma(text, text, text, text) TO rrhh_app;

-- registrar_empresa (UC-40, firma historica) pasa a ser solo de plataforma:
-- el alta de empresas ya no es del ADMIN de empresa sino del super admin.
CREATE OR REPLACE FUNCTION private.registrar_empresa(
  nombre_empresa text, razon_social_empresa text, cuit_empresa text, nombre_fantasia_empresa text
) RETURNS TABLE (id bigint, error text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  resultado record;
BEGIN
  SELECT * INTO resultado FROM private.registrar_empresa_de_plataforma(
    nombre_empresa, razon_social_empresa, cuit_empresa, nombre_fantasia_empresa);
  RETURN QUERY SELECT resultado.id, resultado.error;
END;
$$;
REVOKE ALL ON FUNCTION private.registrar_empresa(text, text, text, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.registrar_empresa(text, text, text, text) TO rrhh_app;

CREATE FUNCTION private.registrar_primer_admin(
  empresa bigint, nuevo_id uuid, correo text, nombres text, apellido text
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  destino bigint;
BEGIN
  IF NOT private.es_super_admin() THEN RETURN 'AUT-SIN-PERMISO'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.empresas e WHERE e.id = empresa) THEN
    RETURN 'AUT-FUERA-DE-ALCANCE';
  END IF;
  SELECT p.id INTO destino FROM public.perfiles p WHERE p.codigo = 'ADMIN' AND p.activo;
  IF NOT FOUND THEN RETURN 'AUT-PERMISO-INSUFICIENTE'; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM auth.users a
    WHERE a.id = nuevo_id AND a.email = correo
      AND (a.invited_at IS NOT NULL OR a.email_confirmed_at IS NOT NULL)
  ) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  INSERT INTO public.usuarios (id, email, nombres, apellido)
  VALUES (nuevo_id, correo, nombres, apellido);
  INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
  VALUES (empresa, nuevo_id, destino, true, 'ACTIVA');
  RETURN NULL;
EXCEPTION
  WHEN unique_violation THEN RETURN 'USR-EMAIL-DUPLICADO';
  WHEN foreign_key_violation THEN RETURN 'AUT-FUERA-DE-ALCANCE';
END;
$$;
REVOKE ALL ON FUNCTION private.registrar_primer_admin(bigint, uuid, text, text, text)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.registrar_primer_admin(bigint, uuid, text, text, text) TO rrhh_app;

CREATE FUNCTION private.invitar_primer_admin_existente(empresa bigint, correo text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  destino bigint;
  invitado record;
BEGIN
  IF NOT private.es_super_admin() THEN RETURN 'AUT-SIN-PERMISO'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.empresas e WHERE e.id = empresa) THEN
    RETURN 'AUT-FUERA-DE-ALCANCE';
  END IF;
  SELECT u.id, u.es_super_admin INTO invitado
  FROM public.usuarios u WHERE lower(u.email) = lower(btrim(correo));
  IF NOT FOUND THEN RETURN 'USR-USUARIO-INEXISTENTE'; END IF;
  IF invitado.es_super_admin THEN RETURN 'USR-SUPERADMIN-NO-INVITABLE'; END IF;
  SELECT p.id INTO destino FROM public.perfiles p WHERE p.codigo = 'ADMIN' AND p.activo;
  IF NOT FOUND THEN RETURN 'AUT-PERMISO-INSUFICIENTE'; END IF;
  IF EXISTS (
    SELECT 1 FROM public.empresa_usuarios m
    WHERE m.empresa_id = empresa AND m.usuario_id = invitado.id AND m.estado IN ('ACTIVA', 'PENDIENTE')
  ) THEN
    RETURN 'USR-YA-ES-MIEMBRO';
  END IF;
  INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
  VALUES (empresa, invitado.id, destino, true, 'PENDIENTE')
  ON CONFLICT (empresa_id, usuario_id) DO UPDATE
    SET perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'PENDIENTE',
        actualizado_en = statement_timestamp();
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION private.invitar_primer_admin_existente(bigint, text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.invitar_primer_admin_existente(bigint, text) TO rrhh_app;

DROP FUNCTION IF EXISTS private.cambiar_activa_empresa(bigint, boolean);
CREATE FUNCTION private.cambiar_activa_empresa(empresa bigint, p_activa boolean)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF NOT private.es_super_admin() THEN RETURN 'AUT-SIN-PERMISO'; END IF;
  UPDATE public.empresas SET activa = p_activa, actualizado_en = statement_timestamp()
  WHERE id = empresa;
  IF NOT FOUND THEN RETURN 'PLT-EMPRESA-NO-ENCONTRADA'; END IF;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION private.cambiar_activa_empresa(bigint, boolean) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.cambiar_activa_empresa(bigint, boolean) TO rrhh_app;

CREATE FUNCTION private.mis_empresas()
RETURNS TABLE (
  empresa_id bigint, nombre text, nombre_fantasia text, perfil text, estado text, empresa_activa boolean
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT e.id, e.nombre, e.nombre_fantasia, p.codigo, m.estado::text, e.activa
  FROM public.empresa_usuarios m
  JOIN public.empresas e ON e.id = m.empresa_id
  JOIN public.perfiles p ON p.id = m.perfil_id
  WHERE m.usuario_id = private.usuario_actual()
    AND m.estado IN ('ACTIVA', 'PENDIENTE')
  ORDER BY e.nombre, e.id
$$;
REVOKE ALL ON FUNCTION private.mis_empresas() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.mis_empresas() TO rrhh_app;

CREATE FUNCTION private.listar_empresas_plataforma()
RETURNS TABLE (
  id bigint, nombre text, activa boolean, usuarios_activos bigint,
  empleados bigint, ultimo_acceso timestamptz, primer_admin text,
  primer_admin_usuario uuid, primer_admin_email text
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT e.id, e.nombre, e.activa,
    (SELECT count(*) FROM public.empresa_usuarios m
     WHERE m.empresa_id = e.id AND m.activo AND m.estado = 'ACTIVA'),
    (SELECT count(*) FROM public.empleados emp WHERE emp.empresa_id = e.id),
    (SELECT max(m.ultimo_acceso_en) FROM public.empresa_usuarios m WHERE m.empresa_id = e.id),
    COALESCE((
      SELECT m.estado::text FROM public.empresa_usuarios m
      JOIN public.perfiles p ON p.id = m.perfil_id AND p.codigo = 'ADMIN'
      WHERE m.empresa_id = e.id
      ORDER BY CASE m.estado WHEN 'ACTIVA' THEN 0 WHEN 'PENDIENTE' THEN 1 ELSE 2 END, m.creado_en
      LIMIT 1
    ), 'SIN-ADMIN'),
    (
      SELECT m.usuario_id FROM public.empresa_usuarios m
      JOIN public.perfiles p ON p.id = m.perfil_id AND p.codigo = 'ADMIN'
      WHERE m.empresa_id = e.id AND m.estado IN ('ACTIVA', 'PENDIENTE')
      ORDER BY CASE m.estado WHEN 'ACTIVA' THEN 0 ELSE 1 END, m.creado_en
      LIMIT 1
    ),
    (
      SELECT u.email FROM public.empresa_usuarios m
      JOIN public.perfiles p ON p.id = m.perfil_id AND p.codigo = 'ADMIN'
      JOIN public.usuarios u ON u.id = m.usuario_id
      WHERE m.empresa_id = e.id AND m.estado IN ('ACTIVA', 'PENDIENTE')
      ORDER BY CASE m.estado WHEN 'ACTIVA' THEN 0 ELSE 1 END, m.creado_en
      LIMIT 1
    )
  FROM public.empresas e
  WHERE private.es_super_admin()
  ORDER BY e.nombre, e.id
$$;
REVOKE ALL ON FUNCTION private.listar_empresas_plataforma() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.listar_empresas_plataforma() TO rrhh_app;

CREATE FUNCTION private.estadisticas_plataforma()
RETURNS TABLE (
  empresa_id bigint, nombre text, activa boolean, usuarios_activos bigint,
  empleados bigint, ultimo_acceso timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT l.id, l.nombre, l.activa, l.usuarios_activos, l.empleados, l.ultimo_acceso
  FROM private.listar_empresas_plataforma() AS l
$$;
REVOKE ALL ON FUNCTION private.estadisticas_plataforma() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.estadisticas_plataforma() TO rrhh_app;

-- ============================================================
-- 6. Politicas con predicado de empresa activa (tablas directas)
-- ============================================================
DROP POLICY IF EXISTS empresas_lectura ON public.empresas;
CREATE POLICY empresas_lectura ON public.empresas FOR SELECT TO rrhh_app
  USING ((SELECT private.usuario_activo())
    AND (id = (SELECT private.empresa_activa_id()) OR (SELECT private.es_super_admin())));

DROP POLICY IF EXISTS empresas_edicion ON public.empresas;
CREATE POLICY empresas_edicion ON public.empresas FOR UPDATE TO rrhh_app
  USING (EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.usuario_activo AND actor.perfil_activo
      AND 'organizacion:administrar' = ANY(actor.permisos)
  ) AND id = (SELECT private.empresa_activa_id()))
  WITH CHECK (EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.usuario_activo AND actor.perfil_activo
      AND 'organizacion:administrar' = ANY(actor.permisos)
  ) AND id = (SELECT private.empresa_activa_id()));

DROP POLICY IF EXISTS unidades_negocio_lectura ON public.unidades_negocio;
CREATE POLICY unidades_negocio_lectura ON public.unidades_negocio FOR SELECT TO rrhh_app
  USING ((SELECT private.usuario_activo()) AND empresa_id = (SELECT private.empresa_activa_id()));
DROP POLICY IF EXISTS unidades_negocio_alta ON public.unidades_negocio;
CREATE POLICY unidades_negocio_alta ON public.unidades_negocio FOR INSERT TO rrhh_app
  WITH CHECK (empresa_id = (SELECT private.empresa_activa_id()) AND (
    SELECT EXISTS (
      SELECT 1 FROM private.contexto_usuario() AS actor
      WHERE actor.usuario_activo AND actor.perfil_activo
        AND 'organizacion:administrar' = ANY(actor.permisos)
    )
  ));
DROP POLICY IF EXISTS unidades_negocio_edicion ON public.unidades_negocio;
CREATE POLICY unidades_negocio_edicion ON public.unidades_negocio FOR UPDATE TO rrhh_app
  USING (empresa_id = (SELECT private.empresa_activa_id()) AND EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.usuario_activo AND actor.perfil_activo
      AND 'organizacion:administrar' = ANY(actor.permisos)
      AND (actor.perfil <> 'JEFE_UNIDAD' OR unidades_negocio.id::text = ANY(actor.unidades))
  ))
  WITH CHECK (empresa_id = (SELECT private.empresa_activa_id()) AND EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.usuario_activo AND actor.perfil_activo
      AND 'organizacion:administrar' = ANY(actor.permisos)
      AND (actor.perfil <> 'JEFE_UNIDAD' OR unidades_negocio.id::text = ANY(actor.unidades))
  ));

DROP POLICY IF EXISTS categorias_consulta ON public.categorias;
CREATE POLICY categorias_consulta ON public.categorias FOR SELECT TO rrhh_app
  USING (empresa_id = (SELECT private.empresa_activa_id()) AND (SELECT EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'categorias:administrar' = ANY(actor.permisos)
  )));
DROP POLICY IF EXISTS categorias_alta ON public.categorias;
CREATE POLICY categorias_alta ON public.categorias FOR INSERT TO rrhh_app
  WITH CHECK (empresa_id = (SELECT private.empresa_activa_id()) AND (SELECT EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'categorias:administrar' = ANY(actor.permisos)
  )));
DROP POLICY IF EXISTS categorias_actualizacion ON public.categorias;
CREATE POLICY categorias_actualizacion ON public.categorias FOR UPDATE TO rrhh_app
  USING (empresa_id = (SELECT private.empresa_activa_id()) AND EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'categorias:administrar' = ANY(actor.permisos)
  ))
  WITH CHECK (empresa_id = (SELECT private.empresa_activa_id()) AND EXISTS (
    SELECT 1 FROM private.contexto_usuario() AS actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'categorias:administrar' = ANY(actor.permisos)
  ));

DROP POLICY IF EXISTS categoria_precios_consulta ON public.categoria_precios;
CREATE POLICY categoria_precios_consulta ON public.categoria_precios FOR SELECT TO rrhh_app
  USING (EXISTS (SELECT 1 FROM public.categorias AS c
    WHERE c.id = categoria_precios.categoria_id AND c.empresa_id = (SELECT private.empresa_activa_id())));
DROP POLICY IF EXISTS categoria_precios_alta ON public.categoria_precios;
CREATE POLICY categoria_precios_alta ON public.categoria_precios FOR INSERT TO rrhh_app
  WITH CHECK (EXISTS (SELECT 1 FROM public.categorias AS c
    WHERE c.id = categoria_precios.categoria_id AND c.empresa_id = (SELECT private.empresa_activa_id())));
DROP POLICY IF EXISTS categoria_precios_actualizacion ON public.categoria_precios;
CREATE POLICY categoria_precios_actualizacion ON public.categoria_precios FOR UPDATE TO rrhh_app
  USING (
    vigente_hasta IS NULL
    AND EXISTS (SELECT 1 FROM public.categorias c
      WHERE c.id = categoria_precios.categoria_id AND c.empresa_id = (SELECT private.empresa_activa_id()))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM public.categorias c
      WHERE c.id = categoria_precios.categoria_id AND c.empresa_id = (SELECT private.empresa_activa_id()))
  );

DROP POLICY IF EXISTS formas_pago_lectura ON public.formas_pago;
CREATE POLICY formas_pago_lectura ON public.formas_pago FOR SELECT TO rrhh_app
  USING ((SELECT private.usuario_activo()) AND empresa_id = (SELECT private.empresa_activa_id()));

DROP POLICY IF EXISTS indicadores_tipos_falta ON public.tipos_falta;
CREATE POLICY indicadores_tipos_falta ON public.tipos_falta FOR SELECT TO rrhh_app
  USING (empresa_id = (SELECT private.empresa_activa_id()) AND (SELECT EXISTS (
    SELECT 1 FROM private.contexto_usuario() a
    WHERE a.usuario_activo AND a.perfil_activo AND 'reportes:disciplina' = ANY(a.permisos))));
DROP POLICY IF EXISTS indicadores_niveles_sancion ON public.niveles_sancion;
CREATE POLICY indicadores_niveles_sancion ON public.niveles_sancion FOR SELECT TO rrhh_app
  USING (empresa_id = (SELECT private.empresa_activa_id()) AND (SELECT EXISTS (
    SELECT 1 FROM private.contexto_usuario() a
    WHERE a.usuario_activo AND a.perfil_activo AND 'reportes:disciplina' = ANY(a.permisos))));

DROP POLICY IF EXISTS periodos_lectura_pagados ON public.periodos_liquidacion;
CREATE POLICY periodos_lectura_pagados ON public.periodos_liquidacion FOR SELECT TO rrhh_app
  USING (empresa_id = (SELECT private.empresa_activa_id()) AND (
    (
      private.puede_leer_indicador('reportes:sueldos', NULL)
      AND id IN (SELECT p.periodo_id FROM public.planillas p WHERE p.estado = 'PAGADA')
    )
    OR id IN (SELECT m.periodo_id FROM private.mis_lineas_pagadas() AS m)
  ));
-- La empresa de la planilla se resuelve por funcion definer: referenciar
-- periodos_liquidacion desde la politica creaba recursion entre politicas.
CREATE FUNCTION private.planilla_en_empresa_activa(planilla bigint)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.planillas p
    JOIN public.periodos_liquidacion pe ON pe.id = p.periodo_id
    WHERE p.id = planilla AND pe.empresa_id = private.empresa_activa_id()
  )
$$;
REVOKE ALL ON FUNCTION private.planilla_en_empresa_activa(bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.planilla_en_empresa_activa(bigint) TO rrhh_app;

DROP POLICY IF EXISTS planillas_lectura_pagadas ON public.planillas;
CREATE POLICY planillas_lectura_pagadas ON public.planillas FOR SELECT TO rrhh_app
  USING (
    (
      estado = 'PAGADA'
      AND private.puede_leer_indicador('reportes:sueldos', NULL)
      AND private.planilla_en_empresa_activa(id)
    )
    OR id IN (SELECT m.planilla_id FROM private.mis_lineas_pagadas() AS m)
  );

DROP POLICY IF EXISTS recargos_horas_lectura ON public.recargos_horas;
CREATE POLICY recargos_horas_lectura ON public.recargos_horas FOR SELECT TO rrhh_app
  USING (empresa_id = (SELECT private.empresa_activa_id()) AND private.recargos_visibles());

DROP POLICY IF EXISTS grupos_vacacionales_lectura ON public.grupos_vacacionales;
CREATE POLICY grupos_vacacionales_lectura ON public.grupos_vacacionales FOR SELECT TO rrhh_app
  USING (empresa_id = (SELECT private.empresa_activa_id()) AND private.grupos_vacacionales_visibles());
DROP POLICY IF EXISTS miembros_grupo_vacacionales_lectura ON public.miembros_grupo_vacacionales;
CREATE POLICY miembros_grupo_vacacionales_lectura ON public.miembros_grupo_vacacionales FOR SELECT TO rrhh_app
  USING (EXISTS (SELECT 1 FROM public.grupos_vacacionales g
    WHERE g.id = miembros_grupo_vacacionales.grupo_id
      AND g.empresa_id = (SELECT private.empresa_activa_id()))
    AND private.grupos_vacacionales_visibles());

DROP POLICY IF EXISTS depositos_lectura ON public.depositos;
CREATE POLICY depositos_lectura ON public.depositos FOR SELECT TO rrhh_app
  USING (empresa_id = (SELECT private.empresa_activa_id()) AND private.equipos_catalogo_visible());
DROP POLICY IF EXISTS articulos_lectura ON public.articulos;
CREATE POLICY articulos_lectura ON public.articulos FOR SELECT TO rrhh_app
  USING (empresa_id = (SELECT private.empresa_activa_id()) AND private.equipos_catalogo_visible());
DROP POLICY IF EXISTS articulo_variantes_lectura ON public.articulo_variantes;
CREATE POLICY articulo_variantes_lectura ON public.articulo_variantes FOR SELECT TO rrhh_app
  USING (EXISTS (SELECT 1 FROM public.articulos a
    WHERE a.id = articulo_variantes.articulo_id
      AND a.empresa_id = (SELECT private.empresa_activa_id()))
    AND private.equipos_catalogo_visible());
DROP POLICY IF EXISTS existencias_lectura ON public.existencias;
CREATE POLICY existencias_lectura ON public.existencias FOR SELECT TO rrhh_app
  USING (EXISTS (SELECT 1 FROM public.depositos d
    WHERE d.id = existencias.deposito_id AND d.empresa_id = (SELECT private.empresa_activa_id()))
    AND private.equipos_stock_visible());
DROP POLICY IF EXISTS stock_movimientos_lectura ON public.stock_movimientos;
CREATE POLICY stock_movimientos_lectura ON public.stock_movimientos FOR SELECT TO rrhh_app
  USING (EXISTS (SELECT 1 FROM public.depositos d
    WHERE d.id = stock_movimientos.deposito_id AND d.empresa_id = (SELECT private.empresa_activa_id()))
    AND private.equipos_stock_visible());

CREATE OR REPLACE FUNCTION private.equipo_visible(objetivo bigint)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.equipos eq
    WHERE eq.id = objetivo AND eq.empresa_id = private.empresa_activa_id()
  ) AND EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'equipos:leer' = ANY(actor.permisos)
      AND CASE actor.perfil
        WHEN 'ADMIN' THEN true
        WHEN 'RRHH' THEN true
        WHEN 'EMPLEADO' THEN EXISTS (
          SELECT 1 FROM public.entregas en
          JOIN public.entrega_lineas l ON l.entrega_id = en.id
          JOIN public.empleados e ON e.id = en.empleado_id
          WHERE l.equipo_id = objetivo AND e.usuario_id = actor.id
            AND e.empresa_id = private.empresa_activa_id())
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
REVOKE ALL ON FUNCTION private.equipo_visible(bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.equipo_visible(bigint) TO rrhh_app;

-- ============================================================
-- 7. Funciones existentes con supuesto de empresa unica
-- ============================================================
CREATE OR REPLACE FUNCTION private.opciones_alta_empleado()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT jsonb_build_object(
    'empresaId', e.id::text,
    'unidades', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', u.id::text, 'nombre', u.nombre) ORDER BY u.codigo, u.id)
      FROM public.unidades_negocio u WHERE u.empresa_id = e.id AND u.activa
        AND (actor.perfil <> 'JEFE_UNIDAD' OR u.id::text = ANY(actor.unidades))
    ), '[]'::jsonb),
    'categorias', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', c.id::text, 'nombre', c.nombre) ORDER BY c.codigo, c.id)
      FROM public.categorias c WHERE c.empresa_id = e.id AND c.activa
    ), '[]'::jsonb),
    'formasPago', coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', f.id::text, 'nombre', f.nombre) ORDER BY f.codigo, f.id)
      FROM public.formas_pago f WHERE f.empresa_id = e.id AND f.activo
    ), '[]'::jsonb)
  )
  FROM private.contexto_usuario() AS actor
  JOIN public.empresas e ON e.id = private.empresa_activa_id()
  WHERE actor.usuario_activo AND actor.perfil_activo AND 'personal:escribir' = ANY(actor.permisos)
$$;
REVOKE ALL ON FUNCTION private.opciones_alta_empleado() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.opciones_alta_empleado() TO rrhh_app;

CREATE OR REPLACE FUNCTION private.empresa_unica_id()
RETURNS bigint LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$ SELECT private.empresa_activa_id() $$;
REVOKE ALL ON FUNCTION private.empresa_unica_id() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.empresa_unica_id() TO rrhh_app;

CREATE OR REPLACE FUNCTION private.calcular_saldo_vacaciones(objetivo bigint, periodo integer)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  empleado record;
  empresa bigint;
  inicio date := make_date(periodo, 1, 1);
  fin date := make_date(periodo, 12, 31);
  desde date;
  hasta date;
  trabajados integer;
  antiguedad integer;
  corresponden integer;
  actor uuid := NULLIF(pg_catalog.current_setting('app.usuario_id', true), '')::uuid;
BEGIN
  IF periodo IS NULL OR periodo < 1900 THEN RETURN 'VAC-PERIODO-INVALIDO'; END IF;

  SELECT e.id, e.fecha_ingreso, e.fecha_egreso, e.empresa_id INTO empleado
  FROM public.empleados e WHERE e.id = objetivo;
  IF NOT FOUND THEN RETURN NULL; END IF;

  IF empleado.fecha_ingreso > fin
     OR (empleado.fecha_egreso IS NOT NULL AND empleado.fecha_egreso < inicio) THEN
    RETURN NULL;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.solicitudes_vacaciones s
    WHERE s.empleado_id = objetivo AND s.anio_periodo = periodo AND s.estado = 'APROBADA'
  ) THEN
    RETURN NULL;
  END IF;

  -- TK-39: la empresa es la del legajo, no "la unica empresa".
  empresa := empleado.empresa_id;
  IF empresa IS NULL THEN RETURN 'VAC-EMPRESA-INVALIDA'; END IF;

  desde := GREATEST(empleado.fecha_ingreso, inicio);
  hasta := LEAST(COALESCE(empleado.fecha_egreso, fin), fin);
  trabajados := (hasta - desde) + 1;
  antiguedad := periodo - EXTRACT(YEAR FROM empleado.fecha_ingreso)::int;

  IF empleado.fecha_ingreso <= inicio
     AND (empleado.fecha_egreso IS NULL OR empleado.fecha_egreso >= fin) THEN
    SELECT x.dias INTO corresponden
    FROM public.escalas_antiguedad x
    WHERE x.empresa_id = empresa AND antiguedad >= x.anios_desde
      AND (x.anios_hasta IS NULL OR antiguedad <= x.anios_hasta)
    LIMIT 1;
    IF NOT FOUND THEN RETURN 'VAC-ESCALA-INCOMPLETA'; END IF;
  ELSE
    corresponden := trabajados / 20;
  END IF;

  INSERT INTO public.vacaciones_saldos (
    empleado_id, anio_periodo, dias_corresponden, anios_antiguedad, dias_trabajados, calculado_por
  ) VALUES (
    objetivo, periodo, corresponden::smallint, antiguedad::smallint, trabajados::smallint, actor
  )
  ON CONFLICT (empleado_id, anio_periodo) DO UPDATE
  SET dias_corresponden = EXCLUDED.dias_corresponden,
      anios_antiguedad = EXCLUDED.anios_antiguedad,
      dias_trabajados = EXCLUDED.dias_trabajados,
      calculado_por = EXCLUDED.calculado_por,
      calculado_en = now();
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION private.calcular_saldo_vacaciones(bigint, integer)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;

CREATE OR REPLACE FUNCTION private.calcular_saldos_vacaciones(periodo integer)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  objetivo bigint;
  resultado text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo
      AND 'vacaciones:administrar' = ANY(actor.permisos)
  ) THEN RETURN 'AUT-SIN-PERMISO'; END IF;
  IF periodo IS NULL OR periodo < 1900 THEN RETURN 'VAC-PERIODO-INVALIDO'; END IF;

  FOR objetivo IN
    SELECT e.id FROM public.empleados e
    WHERE e.empresa_id = private.empresa_activa_id()
      AND e.fecha_ingreso <= make_date(periodo, 12, 31)
      AND (e.fecha_egreso IS NULL OR e.fecha_egreso >= make_date(periodo, 1, 1))
    ORDER BY e.id
  LOOP
    resultado := private.calcular_saldo_vacaciones(objetivo, periodo);
    IF resultado IS NOT NULL THEN RETURN resultado; END IF;
  END LOOP;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION private.calcular_saldos_vacaciones(integer)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.calcular_saldos_vacaciones(integer) TO rrhh_app;

CREATE OR REPLACE FUNCTION private.consultar_saldos_vacaciones(periodo integer)
RETURNS TABLE (
  empleado_id bigint, legajo text, apellido text, nombres text, anio_periodo smallint,
  dias_corresponden smallint, anios_antiguedad smallint, dias_trabajados smallint,
  dias_usados integer, dias_pendientes integer, calculado_en timestamptz
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT s.empleado_id, e.legajo, e.apellido, e.nombres, s.anio_periodo,
    s.dias_corresponden, s.anios_antiguedad, s.dias_trabajados,
    COALESCE(a.usados, 0)::integer AS dias_usados,
    GREATEST(s.dias_corresponden::integer - COALESCE(a.usados, 0), 0) AS dias_pendientes,
    s.calculado_en
  FROM public.vacaciones_saldos s
  JOIN public.empleados e ON e.id = s.empleado_id
  LEFT JOIN LATERAL (
    SELECT COALESCE(sum(v.dias), 0)::integer AS usados
    FROM public.solicitudes_vacaciones v
    WHERE v.empleado_id = s.empleado_id AND v.anio_periodo = s.anio_periodo
      AND v.estado = 'APROBADA'
  ) a ON true
  WHERE s.anio_periodo = periodo AND e.empresa_id = private.empresa_activa_id() AND EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo
      AND 'vacaciones:administrar' = ANY(actor.permisos)
  )
  ORDER BY e.apellido, e.nombres, e.id
$$;
REVOKE ALL ON FUNCTION private.consultar_saldos_vacaciones(integer)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.consultar_saldos_vacaciones(integer) TO rrhh_app;

-- ============================================================
-- 8. Alta y edicion de legajos: empresa explicita y conflictos por empresa
-- ============================================================
CREATE OR REPLACE FUNCTION private.registrar_empleado(
  empresa bigint, unidad bigint, categoria bigint, forma_pago bigint,
  documento text, nombres_legajo text, apellido_legajo text, ingreso date
) RETURNS TABLE (id bigint, error text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor record;
  legajo_id bigint;
BEGIN
  SELECT * INTO actor FROM private.contexto_usuario();
  IF NOT FOUND OR NOT actor.usuario_activo OR NOT actor.perfil_activo
     OR NOT ('personal:escribir' = ANY(actor.permisos)) THEN
    RETURN QUERY SELECT NULL::bigint, 'AUT-SIN-PERMISO'::text;
    RETURN;
  END IF;
  IF private.empresa_activa_id() IS DISTINCT FROM empresa THEN
    RETURN QUERY SELECT NULL::bigint, 'AUT-FUERA-DE-ALCANCE'::text;
    RETURN;
  END IF;
  IF actor.perfil = 'JEFE_UNIDAD' AND NOT (unidad::text = ANY(actor.unidades)) THEN
    RETURN QUERY SELECT NULL::bigint, 'AUT-FUERA-DE-ALCANCE'::text;
    RETURN;
  END IF;

  PERFORM 1 FROM public.unidades_negocio u WHERE u.id = unidad AND u.empresa_id = empresa AND u.activa FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'Unidad de negocio no disponible'; END IF;
  PERFORM 1 FROM public.formas_pago f WHERE f.id = forma_pago AND f.empresa_id = empresa AND f.activo FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'Forma de pago no disponible'; END IF;

  INSERT INTO public.empleados AS e (empresa_id, dni, nombres, apellido, fecha_ingreso, forma_pago_default_id)
  VALUES (empresa, documento, nombres_legajo, apellido_legajo, ingreso, forma_pago)
  ON CONFLICT (empresa_id, dni) DO NOTHING
  RETURNING e.id INTO legajo_id;
  IF NOT FOUND THEN
    RETURN QUERY SELECT NULL::bigint, 'EMP-DNI-DUPLICADO'::text;
    RETURN;
  END IF;

  INSERT INTO public.empleado_unidad_negocio (empleado_id, unidad_negocio_id, vigente_desde)
  VALUES (legajo_id, unidad, ingreso);
  PERFORM 1 FROM public.categorias c WHERE c.id = categoria AND c.empresa_id = empresa AND c.activa FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION USING ERRCODE = '23503', MESSAGE = 'Categoría no disponible'; END IF;
  INSERT INTO public.empleado_categorias (empleado_id, categoria_id, vigente_desde)
  VALUES (legajo_id, categoria, ingreso);
  RETURN QUERY SELECT legajo_id, NULL::text;
END;
$$;
REVOKE ALL ON FUNCTION private.registrar_empleado(bigint, bigint, bigint, bigint, text, text, text, date)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.registrar_empleado(bigint, bigint, bigint, bigint, text, text, text, date)
  TO rrhh_app;

CREATE OR REPLACE FUNCTION private.registrar_empleado(
  empresa bigint, unidad bigint, categoria bigint, forma_pago bigint,
  documento text, nombres_legajo text, apellido_legajo text, ingreso date, opcionales jsonb
) RETURNS TABLE (id bigint, error text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  alta record;
  restriccion text;
BEGIN
  SELECT * INTO alta FROM private.registrar_empleado(
    empresa, unidad, categoria, forma_pago, documento, nombres_legajo, apellido_legajo, ingreso
  );
  IF alta.error IS NOT NULL THEN
    RETURN QUERY SELECT NULL::bigint, alta.error;
    RETURN;
  END IF;

  IF opcionales <> '{}'::jsonb THEN
    UPDATE public.empleados e
    SET cuit_cuil = opcionales->>'cuitCuil',
        fecha_nacimiento = (opcionales->>'fechaNacimiento')::date,
        calle = opcionales->>'calle',
        numero = opcionales->>'numero',
        piso_departamento = opcionales->>'pisoDepartamento',
        localidad = opcionales->>'localidad',
        provincia = opcionales->>'provincia',
        codigo_postal = opcionales->>'codigoPostal',
        telefono = opcionales->>'telefono',
        email = opcionales->>'email',
        banco = opcionales->>'banco',
        cbu = opcionales->>'cbu',
        alias_bancario = opcionales->>'aliasBancario',
        observaciones = opcionales->>'observaciones'
    WHERE e.id = alta.id;
  END IF;
  RETURN QUERY SELECT alta.id, NULL::text;
EXCEPTION
  WHEN unique_violation THEN
    GET STACKED DIAGNOSTICS restriccion = CONSTRAINT_NAME;
    IF restriccion = 'empleados_empresa_cuit_cuil_unico' THEN
      RETURN QUERY SELECT NULL::bigint, 'EMP-CUIT-CUIL-DUPLICADO'::text;
    ELSE
      RAISE;
    END IF;
END;
$$;
REVOKE ALL ON FUNCTION private.registrar_empleado(bigint, bigint, bigint, bigint, text, text, text, date, jsonb)
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.registrar_empleado(bigint, bigint, bigint, bigint, text, text, text, date, jsonb)
  TO rrhh_app;

CREATE OR REPLACE FUNCTION private.editar_datos_empleado(objetivo bigint, cambios jsonb)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  actual public.empleados%ROWTYPE;
  nuevo public.empleados%ROWTYPE;
  restriccion text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM private.contexto_usuario() actor
    WHERE actor.usuario_activo AND actor.perfil_activo AND 'personal:escribir' = ANY(actor.permisos)
  ) THEN
    RETURN 'AUT-SIN-PERMISO';
  END IF;
  SELECT e.* INTO actual FROM public.empleados e
  WHERE e.id = objetivo AND private.puede_leer_empleado(e.id, e.usuario_id)
  FOR UPDATE;
  IF NOT FOUND THEN RETURN 'EMP-NO-ENCONTRADO'; END IF;

  nuevo := jsonb_populate_record(actual, cambios);
  UPDATE public.empleados e SET
    nombres = nuevo.nombres, apellido = nuevo.apellido, dni = nuevo.dni,
    cuit_cuil = nuevo.cuit_cuil, fecha_nacimiento = nuevo.fecha_nacimiento,
    calle = nuevo.calle, numero = nuevo.numero, piso_departamento = nuevo.piso_departamento,
    localidad = nuevo.localidad, provincia = nuevo.provincia, codigo_postal = nuevo.codigo_postal,
    telefono = nuevo.telefono, email = nuevo.email, banco = nuevo.banco, cbu = nuevo.cbu,
    alias_bancario = nuevo.alias_bancario, observaciones = nuevo.observaciones
  WHERE e.id = objetivo;
  RETURN NULL;
EXCEPTION
  WHEN unique_violation THEN
    GET STACKED DIAGNOSTICS restriccion = CONSTRAINT_NAME;
    IF restriccion = 'empleados_empresa_dni_unico' THEN RETURN 'EMP-DNI-DUPLICADO'; END IF;
    IF restriccion = 'empleados_empresa_cuit_cuil_unico' THEN RETURN 'EMP-CUIT-CUIL-DUPLICADO'; END IF;
    RAISE;
END;
$$;
REVOKE ALL ON FUNCTION private.editar_datos_empleado(bigint, jsonb) FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
GRANT EXECUTE ON FUNCTION private.editar_datos_empleado(bigint, jsonb) TO rrhh_app;


-- datos_inicio: el umbral es el de la empresa activa, no el de la primera.
CREATE OR REPLACE FUNCTION private.datos_inicio(periodo date, unidad bigint DEFAULT NULL)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  WITH actor AS (
    SELECT a.* FROM private.contexto_usuario() a
    WHERE a.usuario_activo AND a.perfil_activo AND a.perfil <> 'EMPLEADO'
  ), fechas AS (
    SELECT (statement_timestamp() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date AS hoy,
      (periodo + interval '1 month - 1 day')::date AS fin
  ), unidades AS (
    SELECT u.id, u.nombre FROM public.unidades_negocio u CROSS JOIN actor a
    WHERE a.perfil <> 'JEFE_UNIDAD' OR u.id::text = ANY(a.unidades)
  ), asignaciones AS (
    SELECT eu.*, u.nombre AS unidad FROM public.empleado_unidad_negocio eu
    JOIN unidades u ON u.id = eu.unidad_negocio_id CROSS JOIN actor a
    WHERE (unidad IS NULL OR u.id = unidad)
      AND a.permisos && ARRAY['personal:leer','faltas:revisar','vacaciones:aprobar','vacaciones:leer','vacaciones:administrar']
  ), personal AS (
    SELECT e.*, eu.unidad_negocio_id, eu.unidad, eu.vigente_desde, eu.vigente_hasta
    FROM public.empleados e JOIN asignaciones eu ON eu.empleado_id = e.id
  ), meses AS (
    SELECT m::date AS inicio, (m + interval '1 month - 1 day')::date AS fin
    FROM generate_series(periodo::timestamp - interval '11 months', periodo::timestamp, interval '1 month') m
  ), serie AS (
    SELECT m.inicio AS mes,
      count(DISTINCT e.id) FILTER (WHERE e.fecha_ingreso <= m.fin AND (e.fecha_egreso IS NULL OR e.fecha_egreso >= m.fin)
        AND daterange(e.vigente_desde, e.vigente_hasta, '[]') @> m.fin) AS activos,
      count(DISTINCT e.id) FILTER (WHERE e.fecha_ingreso BETWEEN m.inicio AND m.fin
        AND daterange(e.vigente_desde, e.vigente_hasta, '[]') @> e.fecha_ingreso) AS altas,
      count(DISTINCT e.id) FILTER (WHERE e.fecha_egreso BETWEEN m.inicio AND m.fin
        AND daterange(e.vigente_desde, e.vigente_hasta, '[]') @> e.fecha_egreso) AS bajas
    FROM meses m LEFT JOIN personal e ON e.fecha_ingreso <= m.fin AND coalesce(e.fecha_egreso, m.fin) >= m.inicio
    CROSS JOIN actor a WHERE 'personal:leer' = ANY(a.permisos)
    GROUP BY m.inicio
  ), activos AS (
    SELECT e.unidad_negocio_id AS id, e.unidad AS nombre, count(*) AS cantidad
    FROM personal e CROSS JOIN fechas f CROSS JOIN actor a
    WHERE 'personal:leer' = ANY(a.permisos) AND e.fecha_ingreso <= f.fin AND (e.fecha_egreso IS NULL OR e.fecha_egreso >= f.fin)
      AND daterange(e.vigente_desde, e.vigente_hasta, '[]') @> f.fin
    GROUP BY e.unidad_negocio_id, e.unidad
  ), personal_hoy AS (
    SELECT e.* FROM personal e CROSS JOIN fechas f
    WHERE e.fecha_ingreso <= f.hoy AND (e.fecha_egreso IS NULL OR e.fecha_egreso >= f.hoy)
      AND daterange(e.vigente_desde, e.vigente_hasta, '[]') @> f.hoy
  ), planilla AS (
    SELECT pe.id, p.estado,
      (SELECT count(*) FROM public.lineas_planilla l WHERE l.planilla_id = p.id AND l.estado = 'BLOQUEADA'
        AND (unidad IS NULL OR l.unidad_negocio_id = unidad)) AS bloqueadas
    FROM public.periodos_liquidacion pe LEFT JOIN public.planillas p ON p.periodo_id = pe.id
    CROSS JOIN actor a
    WHERE pe.fecha_desde = periodo AND a.permisos && ARRAY['planilla:generar','planilla:pagar']
    ORDER BY pe.id LIMIT 1
  ), eventos AS (
    SELECT 'VACACIONES' AS tipo, s.fecha_desde AS fecha, concat_ws(' ', e.nombres, e.apellido) AS nombre
    FROM public.solicitudes_vacaciones s JOIN personal e ON e.id = s.empleado_id
    CROSS JOIN fechas f CROSS JOIN actor a
    WHERE a.permisos && ARRAY['vacaciones:leer','vacaciones:aprobar']
      AND s.estado = 'APROBADA' AND s.fecha_desde BETWEEN f.hoy AND f.hoy + 14
      AND daterange(e.vigente_desde, e.vigente_hasta, '[]') @> s.fecha_desde
    UNION ALL
    SELECT ef.tipo, actual.fecha, concat_ws(' ', e.nombres, e.apellido)
    FROM personal_hoy e CROSS JOIN fechas f CROSS JOIN actor a
    CROSS JOIN LATERAL (VALUES ('CUMPLEAÑOS', e.fecha_nacimiento), ('ANIVERSARIO', e.fecha_ingreso)) ef(tipo, origen)
    CROSS JOIN LATERAL (
      SELECT date_trunc('month', f.hoy::timestamp)::date
        + (least(extract(day FROM ef.origen)::integer,
          extract(day FROM date_trunc('month', f.hoy::timestamp) + interval '1 month - 1 day')::integer) - 1) AS fecha
    ) actual
    WHERE 'personal:leer' = ANY(a.permisos) AND extract(month FROM ef.origen) = extract(month FROM f.hoy)
      AND actual.fecha >= f.hoy AND (ef.tipo <> 'ANIVERSARIO' OR extract(year FROM ef.origen) < extract(year FROM f.hoy))
  )
  SELECT jsonb_build_object(
    'unidades', coalesce((SELECT jsonb_agg(to_jsonb(u) ORDER BY nombre) FROM unidades u), '[]'::jsonb),
    'serie', coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY mes) FROM serie s), '[]'::jsonb),
    'distribucion', coalesce((SELECT jsonb_agg(to_jsonb(d) ORDER BY nombre) FROM activos d), '[]'::jsonb),
    'umbral', (SELECT umbral_grupo_kpi FROM public.empresas WHERE id = private.empresa_activa_id()),
    'planilla', (SELECT to_jsonb(p) FROM planilla p),
    'faltasPendientes', CASE WHEN 'faltas:revisar' = ANY(a.permisos) THEN (
      SELECT count(*) FROM public.faltas f JOIN personal_hoy e ON e.id = f.empleado_id
      WHERE f.estado_justificacion = 'PENDIENTE_REVISION' AND f.fecha_desde <= fechas.fin AND f.fecha_hasta >= periodo
    ) END,
    'vacacionesPendientes', CASE WHEN 'vacaciones:aprobar' = ANY(a.permisos) THEN (
      SELECT count(*) FROM public.solicitudes_vacaciones s JOIN personal_hoy e ON e.id = s.empleado_id WHERE s.estado = 'SOLICITADA'
    ) END,
    'pagoIncompleto', coalesce((SELECT jsonb_agg(e.id ORDER BY e.id) FROM personal_hoy e
      WHERE 'personal:escribir' = ANY(a.permisos)
        AND (nullif(btrim(e.cbu), '') IS NULL AND nullif(btrim(e.alias_bancario), '') IS NULL
          OR EXISTS (SELECT 1 FROM public.formas_pago fp WHERE fp.id = e.forma_pago_default_id
            AND ((fp.porcentaje_rd > 0 OR fp.porcentaje_mt > 0) AND e.cuit_cuil IS NULL)))), '[]'::jsonb),
    'saldosPendientes', CASE WHEN 'vacaciones:administrar' = ANY(a.permisos) THEN (
      SELECT count(*) FROM personal_hoy e WHERE e.fecha_ingreso < make_date(extract(year FROM fechas.hoy)::integer, 1, 1)
      AND NOT EXISTS (SELECT 1 FROM public.vacaciones_saldos s WHERE s.empleado_id = e.id
        AND s.anio_periodo = extract(year FROM fechas.hoy)::integer - 1)
    ) END,
    'proximos', coalesce((SELECT jsonb_agg(to_jsonb(v) ORDER BY fecha, nombre)
      FROM (SELECT * FROM eventos ORDER BY fecha, nombre LIMIT 15) v), '[]'::jsonb)
  )
  FROM actor a CROSS JOIN fechas
  WHERE unidad IS NULL OR a.perfil = 'JEFE_UNIDAD' AND unidad::text = ANY(a.unidades)
    OR a.perfil <> 'JEFE_UNIDAD' AND EXISTS (SELECT 1 FROM unidades u WHERE u.id = unidad);
$$;
REVOKE ALL ON FUNCTION private.datos_inicio(date, bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.datos_inicio(date, bigint) TO rrhh_app;
