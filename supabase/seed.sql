-- Generado por `npm run db:seed:generar` desde src/domain/identidad/Permiso.ts.
-- No editar a mano: cambiar la matriz y volver a generar.

INSERT INTO public.perfiles (codigo, nombre, descripcion, es_sistema) VALUES
  ('ADMIN', 'Administrador', 'Configura y controla. Tiene todos los permisos.', true),
  ('RRHH', 'Recursos Humanos', 'Operación diaria del personal. No confirma pagos.', true),
  ('FINANZAS', 'Finanzas', 'Lee y exporta planillas, las devuelve o paga, administra conceptos y tasas.', true),
  ('JEFE_UNIDAD', 'Jefe de unidad', 'Disciplina, horas y vacaciones de su unidad. Nunca ve sueldos.', true),
  ('EMPLEADO', 'Empleado', 'Sus datos, sus faltas, sus vacaciones y sus recibos.', true)
ON CONFLICT (codigo) DO UPDATE
SET nombre = EXCLUDED.nombre, descripcion = EXCLUDED.descripcion, es_sistema = true;

INSERT INTO public.permisos (codigo, modulo, nombre) VALUES
  ('organizacion:administrar', 'organizacion', 'Administrar organización'),
  ('usuarios:administrar', 'usuarios', 'Administrar usuarios'),
  ('personal:leer', 'personal', 'Leer legajos'),
  ('personal:escribir', 'personal', 'Editar legajos'),
  ('categorias:administrar', 'categorias', 'Administrar categorías y precios'),
  ('disciplina:administrar', 'disciplina', 'Administrar tipos y niveles de disciplina'),
  ('disciplina:leer', 'disciplina', 'Leer disciplina'),
  ('faltas:registrar', 'faltas', 'Registrar faltas'),
  ('faltas:justificar', 'faltas', 'Justificar faltas'),
  ('faltas:revisar', 'faltas', 'Revisar justificaciones'),
  ('sanciones:registrar', 'sanciones', 'Registrar sanciones'),
  ('sanciones:anular', 'sanciones', 'Anular sanciones'),
  ('vacaciones:administrar', 'vacaciones', 'Administrar saldos y escalas de vacaciones'),
  ('vacaciones:solicitar', 'vacaciones', 'Solicitar vacaciones'),
  ('vacaciones:aprobar', 'vacaciones', 'Aprobar vacaciones'),
  ('vacaciones:leer', 'vacaciones', 'Leer vacaciones'),
  ('conceptos:administrar', 'conceptos', 'Administrar conceptos y tasas'),
  ('horas:cargar', 'horas', 'Cargar horas'),
  ('planilla:generar', 'planilla', 'Generar planilla'),
  ('planilla:enviar', 'planilla', 'Enviar planilla'),
  ('planilla:devolver', 'planilla', 'Devolver planilla'),
  ('planilla:pagar', 'planilla', 'Pagar planilla'),
  ('planilla:leer', 'planilla', 'Leer planillas'),
  ('reportes:sueldos', 'reportes', 'Ver reportes de sueldos'),
  ('reportes:disciplina', 'reportes', 'Ver reportes de disciplina'),
  ('reportes:vacaciones', 'reportes', 'Ver reportes de vacaciones'),
  ('miperfil:editar', 'miperfil', 'Editar mi perfil')
ON CONFLICT (codigo) DO UPDATE
SET modulo = EXCLUDED.modulo, nombre = EXCLUDED.nombre;

INSERT INTO public.perfil_permisos (perfil_id, permiso_id)
SELECT p.id, pm.id
FROM (VALUES
  ('ADMIN', 'organizacion:administrar'),
  ('ADMIN', 'usuarios:administrar'),
  ('ADMIN', 'personal:leer'),
  ('ADMIN', 'personal:escribir'),
  ('ADMIN', 'categorias:administrar'),
  ('ADMIN', 'disciplina:administrar'),
  ('ADMIN', 'disciplina:leer'),
  ('ADMIN', 'faltas:registrar'),
  ('ADMIN', 'faltas:justificar'),
  ('ADMIN', 'faltas:revisar'),
  ('ADMIN', 'sanciones:registrar'),
  ('ADMIN', 'sanciones:anular'),
  ('ADMIN', 'vacaciones:administrar'),
  ('ADMIN', 'vacaciones:solicitar'),
  ('ADMIN', 'vacaciones:aprobar'),
  ('ADMIN', 'vacaciones:leer'),
  ('ADMIN', 'conceptos:administrar'),
  ('ADMIN', 'horas:cargar'),
  ('ADMIN', 'planilla:generar'),
  ('ADMIN', 'planilla:enviar'),
  ('ADMIN', 'planilla:devolver'),
  ('ADMIN', 'planilla:pagar'),
  ('ADMIN', 'planilla:leer'),
  ('ADMIN', 'reportes:sueldos'),
  ('ADMIN', 'reportes:disciplina'),
  ('ADMIN', 'reportes:vacaciones'),
  ('ADMIN', 'miperfil:editar'),
  ('RRHH', 'usuarios:administrar'),
  ('RRHH', 'personal:leer'),
  ('RRHH', 'personal:escribir'),
  ('RRHH', 'categorias:administrar'),
  ('RRHH', 'disciplina:administrar'),
  ('RRHH', 'disciplina:leer'),
  ('RRHH', 'faltas:registrar'),
  ('RRHH', 'faltas:justificar'),
  ('RRHH', 'faltas:revisar'),
  ('RRHH', 'sanciones:registrar'),
  ('RRHH', 'sanciones:anular'),
  ('RRHH', 'vacaciones:administrar'),
  ('RRHH', 'vacaciones:solicitar'),
  ('RRHH', 'vacaciones:aprobar'),
  ('RRHH', 'vacaciones:leer'),
  ('RRHH', 'conceptos:administrar'),
  ('RRHH', 'horas:cargar'),
  ('RRHH', 'planilla:generar'),
  ('RRHH', 'planilla:enviar'),
  ('RRHH', 'planilla:devolver'),
  ('RRHH', 'planilla:leer'),
  ('RRHH', 'reportes:sueldos'),
  ('RRHH', 'reportes:disciplina'),
  ('RRHH', 'reportes:vacaciones'),
  ('RRHH', 'miperfil:editar'),
  ('FINANZAS', 'personal:leer'),
  ('FINANZAS', 'vacaciones:leer'),
  ('FINANZAS', 'conceptos:administrar'),
  ('FINANZAS', 'planilla:devolver'),
  ('FINANZAS', 'planilla:pagar'),
  ('FINANZAS', 'planilla:leer'),
  ('FINANZAS', 'reportes:sueldos'),
  ('FINANZAS', 'reportes:vacaciones'),
  ('FINANZAS', 'miperfil:editar'),
  ('JEFE_UNIDAD', 'personal:leer'),
  ('JEFE_UNIDAD', 'disciplina:leer'),
  ('JEFE_UNIDAD', 'faltas:registrar'),
  ('JEFE_UNIDAD', 'faltas:revisar'),
  ('JEFE_UNIDAD', 'sanciones:registrar'),
  ('JEFE_UNIDAD', 'vacaciones:aprobar'),
  ('JEFE_UNIDAD', 'vacaciones:leer'),
  ('JEFE_UNIDAD', 'horas:cargar'),
  ('JEFE_UNIDAD', 'reportes:disciplina'),
  ('JEFE_UNIDAD', 'reportes:vacaciones'),
  ('JEFE_UNIDAD', 'miperfil:editar'),
  ('EMPLEADO', 'personal:leer'),
  ('EMPLEADO', 'disciplina:leer'),
  ('EMPLEADO', 'faltas:justificar'),
  ('EMPLEADO', 'vacaciones:solicitar'),
  ('EMPLEADO', 'vacaciones:leer'),
  ('EMPLEADO', 'planilla:leer'),
  ('EMPLEADO', 'miperfil:editar')
) AS asignado(perfil, permiso)
JOIN public.perfiles p ON p.codigo = asignado.perfil
JOIN public.permisos pm ON pm.codigo = asignado.permiso
ON CONFLICT DO NOTHING;

-- Organización de demostración.
INSERT INTO public.empresas (nombre, razon_social, cuit)
SELECT 'RRHH Demo S.A.', 'RRHH Demo S.A.', '30712345678'
WHERE NOT EXISTS (SELECT 1 FROM public.empresas);

INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre, activa)
SELECT e.id, v.codigo, v.nombre, true
FROM (VALUES
  ('ADM', 'Administración'),
  ('DEP', 'Depósito'),
  ('VEN', 'Ventas')
) AS v(codigo, nombre)
CROSS JOIN (SELECT id FROM public.empresas ORDER BY id LIMIT 1) AS e
ON CONFLICT (empresa_id, codigo) DO UPDATE SET nombre = EXCLUDED.nombre;

-- Usuarios de Auth y su fila en public.usuarios. La contraseña es de demo.
INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change
) VALUES
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8000-000000000101', 'authenticated', 'authenticated', 'admin@rrhh.local', crypt('Demo.2026!', gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"email_verified":true}'::jsonb, '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8000-000000000102', 'authenticated', 'authenticated', 'rrhh@rrhh.local', crypt('Demo.2026!', gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"email_verified":true}'::jsonb, '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8000-000000000103', 'authenticated', 'authenticated', 'finanzas@rrhh.local', crypt('Demo.2026!', gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"email_verified":true}'::jsonb, '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8000-000000000104', 'authenticated', 'authenticated', 'jefe@rrhh.local', crypt('Demo.2026!', gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"email_verified":true}'::jsonb, '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8000-000000000105', 'authenticated', 'authenticated', 'empleado@rrhh.local', crypt('Demo.2026!', gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"email_verified":true}'::jsonb, '', '', '', '')
ON CONFLICT (id) DO UPDATE SET
  email = EXCLUDED.email,
  encrypted_password = EXCLUDED.encrypted_password,
  email_confirmed_at = EXCLUDED.email_confirmed_at,
  updated_at = now(),
  raw_app_meta_data = EXCLUDED.raw_app_meta_data,
  raw_user_meta_data = EXCLUDED.raw_user_meta_data;

INSERT INTO auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at) VALUES
  ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000101', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000101', 'email', 'admin@rrhh.local', 'email_verified', true, 'phone_verified', false), 'email', now(), now(), now()),
  ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000102', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000102', 'email', 'rrhh@rrhh.local', 'email_verified', true, 'phone_verified', false), 'email', now(), now(), now()),
  ('00000000-0000-4000-8000-000000000103', '00000000-0000-4000-8000-000000000103', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000103', 'email', 'finanzas@rrhh.local', 'email_verified', true, 'phone_verified', false), 'email', now(), now(), now()),
  ('00000000-0000-4000-8000-000000000104', '00000000-0000-4000-8000-000000000104', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000104', 'email', 'jefe@rrhh.local', 'email_verified', true, 'phone_verified', false), 'email', now(), now(), now()),
  ('00000000-0000-4000-8000-000000000105', '00000000-0000-4000-8000-000000000105', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000105', 'email', 'empleado@rrhh.local', 'email_verified', true, 'phone_verified', false), 'email', now(), now(), now())
ON CONFLICT (provider_id, provider) DO UPDATE SET
  identity_data = EXCLUDED.identity_data, updated_at = now();

INSERT INTO public.usuarios (id, apellido, nombres, email, perfil_id, activo)
SELECT v.id::uuid, v.apellido, v.nombres, v.email, p.id, true
FROM (VALUES
  ('00000000-0000-4000-8000-000000000101', 'Torres', 'Ana', 'admin@rrhh.local', 'ADMIN'),
  ('00000000-0000-4000-8000-000000000102', 'Ríos', 'Bruno', 'rrhh@rrhh.local', 'RRHH'),
  ('00000000-0000-4000-8000-000000000103', 'Méndez', 'Carla', 'finanzas@rrhh.local', 'FINANZAS'),
  ('00000000-0000-4000-8000-000000000104', 'Sosa', 'Diego', 'jefe@rrhh.local', 'JEFE_UNIDAD'),
  ('00000000-0000-4000-8000-000000000105', 'Vargas', 'Elena', 'empleado@rrhh.local', 'EMPLEADO')
) AS v(id, apellido, nombres, email, perfil)
JOIN public.perfiles p ON p.codigo = v.perfil
ON CONFLICT (id) DO UPDATE SET
  apellido = EXCLUDED.apellido,
  nombres = EXCLUDED.nombres,
  email = EXCLUDED.email,
  perfil_id = EXCLUDED.perfil_id,
  activo = EXCLUDED.activo;

-- RN-AUT-05: el jefe de unidad queda con una unidad asignada.
INSERT INTO public.usuario_unidad_negocio (usuario_id, unidad_negocio_id)
SELECT u.id, un.id
FROM public.usuarios u
JOIN public.unidades_negocio un ON un.codigo = 'DEP'
WHERE u.email = 'jefe@rrhh.local'
ON CONFLICT DO NOTHING;