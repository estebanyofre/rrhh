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
  ('feriados:administrar', 'feriados', 'Administrar calendario y feriados'),
  ('licencias:solicitar', 'licencias', 'Solicitar licencias propias'),
  ('licencias:cargar', 'licencias', 'Cargar licencias autorizadas'),
  ('licencias:aprobar', 'licencias', 'Aprobar o rechazar licencias'),
  ('licencias:administrar', 'licencias', 'Administrar tipos de licencia y novedades'),
  ('licencias:leer', 'licencias', 'Consultar licencias'),
  ('recibos:emitir', 'recibos', 'Emitir recibos y registrar entregas'),
  ('servicios:registrar', 'servicios', 'Registrar pagos de servicios independientes'),
  ('servicios:leer', 'servicios', 'Consultar pagos de servicios independientes'),
  ('conciliacion:exportar', 'conciliacion', 'Exportar la liquidación para el estudio'),
  ('conciliacion:importar', 'conciliacion', 'Importar resultados y conciliar con el estudio'),
  ('planilla:generar', 'planilla', 'Generar planilla'),
  ('planilla:enviar', 'planilla', 'Enviar planilla'),
  ('planilla:devolver', 'planilla', 'Devolver planilla'),
  ('planilla:pagar', 'planilla', 'Pagar planilla'),
  ('planilla:leer', 'planilla', 'Leer planillas'),
  ('reportes:sueldos', 'reportes', 'Ver reportes de sueldos'),
  ('reportes:disciplina', 'reportes', 'Ver reportes de disciplina'),
  ('reportes:vacaciones', 'reportes', 'Ver reportes de vacaciones'),
  ('equipos:administrar', 'equipos', 'Administrar depósitos, artículos y equipos'),
  ('equipos:operar', 'equipos', 'Registrar entregas, devoluciones y stock'),
  ('equipos:leer', 'equipos', 'Consultar entregas, equipos y renovaciones'),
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
  ('ADMIN', 'feriados:administrar'),
  ('ADMIN', 'licencias:solicitar'),
  ('ADMIN', 'licencias:cargar'),
  ('ADMIN', 'licencias:aprobar'),
  ('ADMIN', 'licencias:administrar'),
  ('ADMIN', 'licencias:leer'),
  ('ADMIN', 'recibos:emitir'),
  ('ADMIN', 'servicios:registrar'),
  ('ADMIN', 'servicios:leer'),
  ('ADMIN', 'conciliacion:exportar'),
  ('ADMIN', 'conciliacion:importar'),
  ('ADMIN', 'planilla:generar'),
  ('ADMIN', 'planilla:enviar'),
  ('ADMIN', 'planilla:devolver'),
  ('ADMIN', 'planilla:pagar'),
  ('ADMIN', 'planilla:leer'),
  ('ADMIN', 'reportes:sueldos'),
  ('ADMIN', 'reportes:disciplina'),
  ('ADMIN', 'reportes:vacaciones'),
  ('ADMIN', 'equipos:administrar'),
  ('ADMIN', 'equipos:operar'),
  ('ADMIN', 'equipos:leer'),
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
  ('RRHH', 'feriados:administrar'),
  ('RRHH', 'licencias:solicitar'),
  ('RRHH', 'licencias:cargar'),
  ('RRHH', 'licencias:aprobar'),
  ('RRHH', 'licencias:administrar'),
  ('RRHH', 'licencias:leer'),
  ('RRHH', 'recibos:emitir'),
  ('RRHH', 'servicios:registrar'),
  ('RRHH', 'servicios:leer'),
  ('RRHH', 'conciliacion:exportar'),
  ('RRHH', 'conciliacion:importar'),
  ('RRHH', 'planilla:generar'),
  ('RRHH', 'planilla:enviar'),
  ('RRHH', 'planilla:devolver'),
  ('RRHH', 'planilla:leer'),
  ('RRHH', 'reportes:sueldos'),
  ('RRHH', 'reportes:disciplina'),
  ('RRHH', 'reportes:vacaciones'),
  ('RRHH', 'equipos:administrar'),
  ('RRHH', 'equipos:operar'),
  ('RRHH', 'equipos:leer'),
  ('RRHH', 'miperfil:editar'),
  ('FINANZAS', 'personal:leer'),
  ('FINANZAS', 'vacaciones:leer'),
  ('FINANZAS', 'conceptos:administrar'),
  ('FINANZAS', 'planilla:devolver'),
  ('FINANZAS', 'planilla:pagar'),
  ('FINANZAS', 'planilla:leer'),
  ('FINANZAS', 'reportes:sueldos'),
  ('FINANZAS', 'reportes:vacaciones'),
  ('FINANZAS', 'servicios:leer'),
  ('FINANZAS', 'miperfil:editar'),
  ('JEFE_UNIDAD', 'personal:leer'),
  ('JEFE_UNIDAD', 'disciplina:leer'),
  ('JEFE_UNIDAD', 'faltas:registrar'),
  ('JEFE_UNIDAD', 'faltas:revisar'),
  ('JEFE_UNIDAD', 'sanciones:registrar'),
  ('JEFE_UNIDAD', 'vacaciones:aprobar'),
  ('JEFE_UNIDAD', 'vacaciones:leer'),
  ('JEFE_UNIDAD', 'licencias:solicitar'),
  ('JEFE_UNIDAD', 'licencias:aprobar'),
  ('JEFE_UNIDAD', 'licencias:leer'),
  ('JEFE_UNIDAD', 'horas:cargar'),
  ('JEFE_UNIDAD', 'reportes:disciplina'),
  ('JEFE_UNIDAD', 'reportes:vacaciones'),
  ('JEFE_UNIDAD', 'equipos:leer'),
  ('JEFE_UNIDAD', 'miperfil:editar'),
  ('EMPLEADO', 'personal:leer'),
  ('EMPLEADO', 'disciplina:leer'),
  ('EMPLEADO', 'faltas:justificar'),
  ('EMPLEADO', 'vacaciones:solicitar'),
  ('EMPLEADO', 'vacaciones:leer'),
  ('EMPLEADO', 'licencias:solicitar'),
  ('EMPLEADO', 'licencias:leer'),
  ('EMPLEADO', 'planilla:leer'),
  ('EMPLEADO', 'equipos:leer'),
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

-- Segunda empresa demo (TK-39): para probar el selector y el aislamiento.
INSERT INTO public.empresas (nombre, razon_social, cuit)
SELECT 'Segunda Demo S.A.', 'Segunda Demo S.A.', '30787654321'
WHERE NOT EXISTS (SELECT 1 FROM public.empresas WHERE nombre = 'Segunda Demo S.A.');

-- Usuarios de Auth y su fila en public.usuarios. La contraseña es de demo.
INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password,
  email_confirmed_at, created_at, updated_at,
  raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change
) VALUES
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8000-000000000100', 'authenticated', 'authenticated', 'super@rrhh.local', crypt('Demo.2026!', gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"email_verified":true}'::jsonb, '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8000-000000000101', 'authenticated', 'authenticated', 'admin@rrhh.local', crypt('Demo.2026!', gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"email_verified":true}'::jsonb, '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8000-000000000102', 'authenticated', 'authenticated', 'rrhh@rrhh.local', crypt('Demo.2026!', gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"email_verified":true}'::jsonb, '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8000-000000000103', 'authenticated', 'authenticated', 'finanzas@rrhh.local', crypt('Demo.2026!', gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"email_verified":true}'::jsonb, '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8000-000000000104', 'authenticated', 'authenticated', 'jefe@rrhh.local', crypt('Demo.2026!', gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"email_verified":true}'::jsonb, '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8000-000000000105', 'authenticated', 'authenticated', 'empleado@rrhh.local', crypt('Demo.2026!', gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"email_verified":true}'::jsonb, '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', '00000000-0000-4000-8000-000000000106', 'authenticated', 'authenticated', 'admin2@rrhh.local', crypt('Demo.2026!', gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"email_verified":true}'::jsonb, '', '', '', '')
ON CONFLICT (id) DO UPDATE SET
  email = EXCLUDED.email,
  encrypted_password = EXCLUDED.encrypted_password,
  email_confirmed_at = EXCLUDED.email_confirmed_at,
  updated_at = now(),
  raw_app_meta_data = EXCLUDED.raw_app_meta_data,
  raw_user_meta_data = EXCLUDED.raw_user_meta_data;

INSERT INTO auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at) VALUES
  ('00000000-0000-4000-8000-000000000100', '00000000-0000-4000-8000-000000000100', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000100', 'email', 'super@rrhh.local', 'email_verified', true, 'phone_verified', false), 'email', now(), now(), now()),
  ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000101', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000101', 'email', 'admin@rrhh.local', 'email_verified', true, 'phone_verified', false), 'email', now(), now(), now()),
  ('00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000102', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000102', 'email', 'rrhh@rrhh.local', 'email_verified', true, 'phone_verified', false), 'email', now(), now(), now()),
  ('00000000-0000-4000-8000-000000000103', '00000000-0000-4000-8000-000000000103', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000103', 'email', 'finanzas@rrhh.local', 'email_verified', true, 'phone_verified', false), 'email', now(), now(), now()),
  ('00000000-0000-4000-8000-000000000104', '00000000-0000-4000-8000-000000000104', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000104', 'email', 'jefe@rrhh.local', 'email_verified', true, 'phone_verified', false), 'email', now(), now(), now()),
  ('00000000-0000-4000-8000-000000000105', '00000000-0000-4000-8000-000000000105', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000105', 'email', 'empleado@rrhh.local', 'email_verified', true, 'phone_verified', false), 'email', now(), now(), now()),
  ('00000000-0000-4000-8000-000000000106', '00000000-0000-4000-8000-000000000106', jsonb_build_object('sub', '00000000-0000-4000-8000-000000000106', 'email', 'admin2@rrhh.local', 'email_verified', true, 'phone_verified', false), 'email', now(), now(), now())
ON CONFLICT (provider_id, provider) DO UPDATE SET
  identity_data = EXCLUDED.identity_data, updated_at = now();

INSERT INTO public.usuarios (id, apellido, nombres, email, es_super_admin, activo)
SELECT v.id::uuid, v.apellido, v.nombres, v.email, v.es_super_admin, true
FROM (VALUES
  ('00000000-0000-4000-8000-000000000100', 'Pérez', 'Silvia', 'super@rrhh.local', true),
  ('00000000-0000-4000-8000-000000000101', 'Torres', 'Ana', 'admin@rrhh.local', false),
  ('00000000-0000-4000-8000-000000000102', 'Ríos', 'Bruno', 'rrhh@rrhh.local', false),
  ('00000000-0000-4000-8000-000000000103', 'Méndez', 'Carla', 'finanzas@rrhh.local', false),
  ('00000000-0000-4000-8000-000000000104', 'Sosa', 'Diego', 'jefe@rrhh.local', false),
  ('00000000-0000-4000-8000-000000000105', 'Vargas', 'Elena', 'empleado@rrhh.local', false),
  ('00000000-0000-4000-8000-000000000106', 'Luna', 'Marcos', 'admin2@rrhh.local', false)
) AS v(id, apellido, nombres, email, es_super_admin)
ON CONFLICT (id) DO UPDATE SET
  apellido = EXCLUDED.apellido,
  nombres = EXCLUDED.nombres,
  email = EXCLUDED.email,
  es_super_admin = EXCLUDED.es_super_admin,
  activo = EXCLUDED.activo;

-- TK-39: membresias demo (el super admin no tiene ninguna).
INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)
SELECT e.id, v.id::uuid, p.id, true, 'ACTIVA'
FROM (VALUES
  ('00000000-0000-4000-8000-000000000101', 'ADMIN', 'PRIMERA'),
  ('00000000-0000-4000-8000-000000000102', 'RRHH', 'PRIMERA'),
  ('00000000-0000-4000-8000-000000000103', 'FINANZAS', 'PRIMERA'),
  ('00000000-0000-4000-8000-000000000104', 'JEFE_UNIDAD', 'PRIMERA'),
  ('00000000-0000-4000-8000-000000000105', 'EMPLEADO', 'PRIMERA'),
  ('00000000-0000-4000-8000-000000000106', 'ADMIN', 'SEGUNDA')
) AS v(id, perfil, empresa_demo)
JOIN public.perfiles p ON p.codigo = v.perfil
CROSS JOIN LATERAL (
  SELECT id FROM public.empresas
  WHERE (v.empresa_demo = 'SEGUNDA' AND nombre = 'Segunda Demo S.A.')
     OR (v.empresa_demo = 'PRIMERA' AND nombre <> 'Segunda Demo S.A.')
  ORDER BY id LIMIT 1
) AS e
ON CONFLICT (empresa_id, usuario_id) DO UPDATE SET
  perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'ACTIVA';

-- RN-AUT-05: el jefe de unidad queda con una unidad asignada (de su empresa).
INSERT INTO public.usuario_unidad_negocio (empresa_id, usuario_id, unidad_negocio_id)
SELECT un.empresa_id, u.id, un.id
FROM public.usuarios u
JOIN public.empresas e ON e.nombre <> 'Segunda Demo S.A.'
JOIN public.unidades_negocio un ON un.codigo = 'DEP' AND un.empresa_id = e.id
WHERE u.email = 'jefe@rrhh.local'
ON CONFLICT DO NOTHING;

-- TK-19 · Entregas y equipos: depósitos, catálogo, existencias y equipos de demostración.
INSERT INTO public.depositos (empresa_id, codigo, nombre)
SELECT e.id, v.codigo, v.nombre FROM (VALUES ('CEN', 'Depósito Central'), ('TAL', 'Taller')) AS v(codigo, nombre)
CROSS JOIN (SELECT id FROM public.empresas ORDER BY id LIMIT 1) AS e
ON CONFLICT (empresa_id, codigo) DO NOTHING;

INSERT INTO public.articulos (empresa_id, codigo, nombre, unidad_medida, seguimiento, requiere_devolucion, renovacion_meses)
SELECT e.id, v.codigo, v.nombre, v.unidad::public.articulo_unidad_medida, v.seguimiento::public.articulo_seguimiento, v.devuelve, v.plazo
FROM (VALUES
  ('REMERA', 'Remera de trabajo', 'UNIDADES', 'CANTIDAD', false, NULL),
  ('BOTINES', 'Botines de seguridad', 'PARES', 'CANTIDAD', true, 3),
  ('ACCESORIO', 'Accesorio retornable', 'UNIDADES', 'CANTIDAD', true, NULL),
  ('NOTEBOOK', 'Notebook', 'UNIDADES', 'UNIDAD', true, NULL),
  ('CELULAR', 'Celular', 'UNIDADES', 'UNIDAD', true, NULL),
  ('CAMIONETA', 'Camioneta', 'UNIDADES', 'UNIDAD', true, NULL)
) AS v(codigo, nombre, unidad, seguimiento, devuelve, plazo)
CROSS JOIN (SELECT id FROM public.empresas ORDER BY id LIMIT 1) AS e
ON CONFLICT (empresa_id, codigo) DO NOTHING;

INSERT INTO public.articulo_variantes (articulo_id, codigo)
SELECT a.id, v.codigo FROM (VALUES ('REMERA', 'M'), ('REMERA', 'L'), ('BOTINES', '41'), ('BOTINES', '42')) AS v(articulo, codigo)
JOIN public.articulos a ON a.codigo = v.articulo
ON CONFLICT (articulo_id, codigo) DO NOTHING;

INSERT INTO public.existencias (deposito_id, articulo_id, variante_id, cantidad)
SELECT d.id, a.id, v.id, x.cantidad
FROM (VALUES ('CEN', 'BOTINES', '42', 1), ('TAL', 'BOTINES', '42', 3), ('CEN', 'BOTINES', '41', 2), ('CEN', 'REMERA', 'M', 5), ('TAL', 'REMERA', 'L', 4), ('CEN', 'ACCESORIO', NULL, 2)) AS x(deposito, articulo, variante, cantidad)
JOIN public.depositos d ON d.codigo = x.deposito
JOIN public.articulos a ON a.codigo = x.articulo
LEFT JOIN public.articulo_variantes v ON v.articulo_id = a.id AND v.codigo = x.variante
ON CONFLICT DO NOTHING;

INSERT INTO public.stock_movimientos (deposito_id, articulo_id, variante_id, tipo, cantidad_delta, fecha, motivo)
SELECT d.id, a.id, v.id, 'INGRESO', x.cantidad, '2026-03-01', 'Stock inicial de demostración'
FROM (VALUES ('CEN', 'BOTINES', '42', 1), ('TAL', 'BOTINES', '42', 3), ('CEN', 'BOTINES', '41', 2), ('CEN', 'REMERA', 'M', 5), ('TAL', 'REMERA', 'L', 4), ('CEN', 'ACCESORIO', NULL, 2)) AS x(deposito, articulo, variante, cantidad)
JOIN public.depositos d ON d.codigo = x.deposito
JOIN public.articulos a ON a.codigo = x.articulo
LEFT JOIN public.articulo_variantes v ON v.articulo_id = a.id AND v.codigo = x.variante;

INSERT INTO public.equipos (empresa_id, articulo_id, deposito_id, codigo_interno, marca, modelo, serie, imei, patente)
SELECT e.id, a.id, d.id, v.codigo, v.marca, v.modelo, v.serie, v.imei, v.patente
FROM (VALUES
  ('NOTEBOOK', 'CEN', 'NB-001', 'Lenovo', 'ThinkPad', 'SN-NB-001', NULL, NULL),
  ('CELULAR', 'CEN', 'CEL-001', 'Samsung', 'Galaxy', NULL, '359123456789012', NULL),
  ('CAMIONETA', 'CEN', 'CAM-001', 'Toyota', 'Hilux', NULL, NULL, 'AA123BB')
) AS v(articulo, deposito, codigo, marca, modelo, serie, imei, patente)
JOIN public.articulos a ON a.codigo = v.articulo
JOIN public.depositos d ON d.codigo = v.deposito
CROSS JOIN (SELECT id FROM public.empresas ORDER BY id LIMIT 1) AS e
ON CONFLICT (empresa_id, codigo_interno) DO NOTHING;