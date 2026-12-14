-- TK-92: el catálogo de identidad de producción quedó desactualizado
-- frente a src/domain/identidad/Permiso.ts (31 permisos): faltaban
-- feriados:administrar y los tres de equipos, así que ningún perfil
-- podía autorizar conexiones MCP desde /oauth/consent ni administrar
-- equipos. Esta migración deja el catálogo completo en cualquier
-- entorno, con las asignaciones de la matriz del dominio. Es aditiva
-- e idempotente: no quita asignaciones existentes.

INSERT INTO public.permisos (codigo, modulo, nombre) VALUES
  ('feriados:administrar', 'feriados', 'Administrar calendario y feriados'),
  ('equipos:administrar', 'equipos', 'Administrar depósitos, artículos y equipos'),
  ('equipos:operar', 'equipos', 'Registrar entregas, devoluciones y stock'),
  ('equipos:leer', 'equipos', 'Consultar entregas, equipos y renovaciones')
ON CONFLICT (codigo) DO UPDATE
SET modulo = EXCLUDED.modulo, nombre = EXCLUDED.nombre;

INSERT INTO public.perfil_permisos (perfil_id, permiso_id)
SELECT p.id, pm.id
FROM (VALUES
  ('ADMIN', 'feriados:administrar'),
  ('RRHH', 'feriados:administrar'),
  ('ADMIN', 'equipos:administrar'),
  ('RRHH', 'equipos:administrar'),
  ('ADMIN', 'equipos:operar'),
  ('RRHH', 'equipos:operar'),
  ('ADMIN', 'equipos:leer'),
  ('RRHH', 'equipos:leer'),
  ('JEFE_UNIDAD', 'equipos:leer'),
  ('EMPLEADO', 'equipos:leer')
) AS asignado(perfil, permiso)
JOIN public.perfiles p ON p.codigo = asignado.perfil
JOIN public.permisos pm ON pm.codigo = asignado.permiso
ON CONFLICT DO NOTHING;
