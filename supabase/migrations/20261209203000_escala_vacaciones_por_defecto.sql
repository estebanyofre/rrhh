-- Sección 2 del plan (aprobada): escala inicial 14/21/28/35 para empresas sin escala cargada.
INSERT INTO public.escalas_antiguedad (empresa_id, anios_desde, anios_hasta, dias)
SELECT e.id, tramo.anios_desde, tramo.anios_hasta, tramo.dias
FROM public.empresas e
CROSS JOIN (VALUES (0, 4, 14), (5, 9, 21), (10, 19, 28), (20, NULL, 35)) AS tramo(anios_desde, anios_hasta, dias)
WHERE NOT EXISTS (
  SELECT 1 FROM public.escalas_antiguedad s WHERE s.empresa_id = e.id
);
