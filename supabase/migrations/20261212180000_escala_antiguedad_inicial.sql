-- TK-46: la escala de antigüedad inicial nace con la empresa, por trigger,
-- como las formas de pago, los conceptos, los catálogos de disciplina y los
-- recargos. El backfill de 20261209203000 solo cubría a las empresas
-- existentes al migrar y corría antes de que el seed creara las suyas en una
-- base nueva, dejando escalas_antiguedad vacía (UC-23 fallaba con
-- VAC-ESCALA-INCOMPLETA). Valores de docs/03-der.md, sección 6.
CREATE FUNCTION private.cargar_escala_antiguedad_inicial(empresa bigint)
RETURNS void LANGUAGE sql SET search_path = ''
AS $$
  INSERT INTO public.escalas_antiguedad (empresa_id, anios_desde, anios_hasta, dias)
  SELECT empresa, tramo.anios_desde, tramo.anios_hasta, tramo.dias
  FROM (VALUES (0::smallint, 4::smallint, 14::smallint), (5, 9, 21), (10, 19, 28), (20, NULL, 35))
    AS tramo(anios_desde, anios_hasta, dias)
  WHERE NOT EXISTS (
    SELECT 1 FROM public.escalas_antiguedad s WHERE s.empresa_id = empresa
  );
$$;--> statement-breakpoint
CREATE FUNCTION private.inicializar_escala_antiguedad()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  PERFORM private.cargar_escala_antiguedad_inicial(NEW.id);
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER inicializar_escala_antiguedad AFTER INSERT ON public.empresas
FOR EACH ROW EXECUTE FUNCTION private.inicializar_escala_antiguedad();--> statement-breakpoint
SELECT private.cargar_escala_antiguedad_inicial(id) FROM public.empresas;--> statement-breakpoint
REVOKE ALL ON FUNCTION private.cargar_escala_antiguedad_inicial(bigint), private.inicializar_escala_antiguedad()
  FROM PUBLIC, anon, authenticated, service_role, rrhh_app;
