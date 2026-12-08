BEGIN;
SELECT plan(10);
CREATE TEMP TABLE auditoria_prueba (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  dato text NOT NULL
) ON COMMIT DROP;
CREATE TRIGGER auditoria_prueba_trigger
  AFTER INSERT OR UPDATE OR DELETE ON auditoria_prueba
  FOR EACH ROW EXECUTE FUNCTION private.fn_auditar();

SELECT set_config('app.usuario_id', '66666666-6666-4666-8666-666666666666', true);
INSERT INTO auditoria_prueba (dato) VALUES ('uno');
UPDATE auditoria_prueba SET dato = 'dos' WHERE dato = 'uno';
DELETE FROM auditoria_prueba WHERE dato = 'dos';

SELECT is(
  (SELECT count(*)::int FROM public.auditoria_eventos WHERE entidad = 'auditoria_prueba'),
  3,
  'audita alta, modificación y baja'
);
SELECT is(
  (SELECT accion FROM public.auditoria_eventos WHERE entidad = 'auditoria_prueba' AND accion LIKE '%.insert'),
  'auditoria_prueba.insert',
  'registra la acción del alta'
);
SELECT is(
  (SELECT datos_anteriores ->> 'dato' FROM public.auditoria_eventos WHERE entidad = 'auditoria_prueba' AND accion LIKE '%.update'),
  'uno',
  'guarda el estado anterior'
);
SELECT is(
  (SELECT datos_nuevos ->> 'dato' FROM public.auditoria_eventos WHERE entidad = 'auditoria_prueba' AND accion LIKE '%.update'),
  'dos',
  'guarda el estado nuevo'
);
SELECT is(
  (SELECT datos_nuevos FROM public.auditoria_eventos WHERE entidad = 'auditoria_prueba' AND accion LIKE '%.delete'),
  '{}'::jsonb,
  'la baja no inventa un estado nuevo'
);
SELECT is(
  (SELECT usuario_id FROM public.auditoria_eventos WHERE entidad = 'auditoria_prueba' AND accion LIKE '%.insert'),
  '66666666-6666-4666-8666-666666666666'::uuid,
  'registra el usuario del contexto'
);

SELECT ok(
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.auditoria_eventos'::regclass),
  'la auditoría tiene RLS activa'
);
SELECT ok(
  NOT has_table_privilege('rrhh_app', 'public.auditoria_eventos', 'INSERT'),
  'la aplicación no inserta auditoría directamente'
);
SELECT ok(
  NOT has_table_privilege('rrhh_app', 'public.auditoria_eventos', 'UPDATE'),
  'la aplicación no modifica auditoría'
);
SELECT ok(
  NOT has_table_privilege('rrhh_app', 'public.auditoria_eventos', 'SELECT'),
  'la aplicación no lee auditoría directamente'
);
ROLLBACK;
