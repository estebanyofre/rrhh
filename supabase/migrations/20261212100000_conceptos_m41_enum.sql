-- TK-26 · M4.1: la taxonomía de conceptos se amplía con el sentido suma/resta
-- (docs/02 y docs/03 del mismo cambio). Los aportes y contribuciones
-- preservan su semántica; BONIFICACION/DESCUENTO expresan la de los conceptos
-- configurables por etapa (RN-LIQ-33 a RN-LIQ-37).
ALTER TYPE public.tipo_concepto ADD VALUE IF NOT EXISTS 'BONIFICACION';
ALTER TYPE public.tipo_concepto ADD VALUE IF NOT EXISTS 'DESCUENTO';
