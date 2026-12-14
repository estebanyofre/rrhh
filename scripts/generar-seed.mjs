import { writeFileSync } from "node:fs";
import { CODIGOS_DE_PERMISO, PERMISOS_POR_PERFIL } from "../src/domain/identidad/Permiso.ts";

/**
 * Genera `supabase/seed.sql` desde la matriz de permisos del dominio.
 * Ejecutar con `npm run db:seed:generar` después de cambiar `Permiso.ts`.
 */

const perfiles = {
  ADMIN: {
    nombre: "Administrador",
    descripcion: "Configura y controla. Tiene todos los permisos.",
  },
  RRHH: {
    nombre: "Recursos Humanos",
    descripcion: "Operación diaria del personal. No confirma pagos.",
  },
  FINANZAS: {
    nombre: "Finanzas",
    descripcion: "Lee y exporta planillas, las devuelve o paga, administra conceptos y tasas.",
  },
  JEFE_UNIDAD: {
    nombre: "Jefe de unidad",
    descripcion: "Disciplina, horas y vacaciones de su unidad. Nunca ve sueldos.",
  },
  EMPLEADO: {
    nombre: "Empleado",
    descripcion: "Sus datos, sus faltas, sus vacaciones y sus recibos.",
  },
};

const nombresDePermiso = {
  "organizacion:administrar": "Administrar organización",
  "usuarios:administrar": "Administrar usuarios",
  "personal:leer": "Leer legajos",
  "personal:escribir": "Editar legajos",
  "categorias:administrar": "Administrar categorías y precios",
  "disciplina:administrar": "Administrar tipos y niveles de disciplina",
  "disciplina:leer": "Leer disciplina",
  "faltas:registrar": "Registrar faltas",
  "faltas:justificar": "Justificar faltas",
  "faltas:revisar": "Revisar justificaciones",
  "sanciones:registrar": "Registrar sanciones",
  "sanciones:anular": "Anular sanciones",
  "vacaciones:administrar": "Administrar saldos y escalas de vacaciones",
  "vacaciones:solicitar": "Solicitar vacaciones",
  "vacaciones:aprobar": "Aprobar vacaciones",
  "vacaciones:leer": "Leer vacaciones",
  "conceptos:administrar": "Administrar conceptos y tasas",
  "horas:cargar": "Cargar horas",
  "feriados:administrar": "Administrar calendario y feriados",
  "licencias:solicitar": "Solicitar licencias propias",
  "licencias:cargar": "Cargar licencias autorizadas",
  "licencias:aprobar": "Aprobar o rechazar licencias",
  "licencias:administrar": "Administrar tipos de licencia y novedades",
  "licencias:leer": "Consultar licencias",
  "recibos:emitir": "Emitir recibos y registrar entregas",
  "servicios:registrar": "Registrar pagos de servicios independientes",
  "servicios:leer": "Consultar pagos de servicios independientes",
  "conciliacion:exportar": "Exportar la liquidación para el estudio",
  "conciliacion:importar": "Importar resultados y conciliar con el estudio",
  "planilla:generar": "Generar planilla",
  "planilla:enviar": "Enviar planilla",
  "planilla:devolver": "Devolver planilla",
  "planilla:pagar": "Pagar planilla",
  "planilla:leer": "Leer planillas",
  "reportes:sueldos": "Ver reportes de sueldos",
  "reportes:disciplina": "Ver reportes de disciplina",
  "reportes:vacaciones": "Ver reportes de vacaciones",
  "equipos:administrar": "Administrar depósitos, artículos y equipos",
  "equipos:operar": "Registrar entregas, devoluciones y stock",
  "equipos:leer": "Consultar entregas, equipos y renovaciones",
  "miperfil:editar": "Editar mi perfil",
};

/**
 * Datos de demostración del Hito 1. La contraseña es la misma para todos los
 * usuarios locales y no se usa fuera del entorno de desarrollo.
 */
const EMPRESA_DEMO = {
  nombre: "RRHH Demo S.A.",
  razonSocial: "RRHH Demo S.A.",
  cuit: "30712345678",
};

const UNIDADES_DEMO = [
  { codigo: "ADM", nombre: "Administración" },
  { codigo: "DEP", nombre: "Depósito" },
  { codigo: "VEN", nombre: "Ventas" },
];

const USUARIOS_DEMO = [
  {
    // TK-39: cuenta de plataforma demo (sin membresia ni empresa).
    id: "00000000-0000-4000-8000-000000000100",
    email: "super@rrhh.local",
    apellido: "Pérez",
    nombres: "Silvia",
    perfil: null,
    esSuperAdmin: true,
  },
  {
    id: "00000000-0000-4000-8000-000000000101",
    email: "admin@rrhh.local",
    apellido: "Torres",
    nombres: "Ana",
    perfil: "ADMIN",
  },
  {
    id: "00000000-0000-4000-8000-000000000102",
    email: "rrhh@rrhh.local",
    apellido: "Ríos",
    nombres: "Bruno",
    perfil: "RRHH",
  },
  {
    id: "00000000-0000-4000-8000-000000000103",
    email: "finanzas@rrhh.local",
    apellido: "Méndez",
    nombres: "Carla",
    perfil: "FINANZAS",
  },
  {
    id: "00000000-0000-4000-8000-000000000104",
    email: "jefe@rrhh.local",
    apellido: "Sosa",
    nombres: "Diego",
    perfil: "JEFE_UNIDAD",
  },
  {
    id: "00000000-0000-4000-8000-000000000105",
    email: "empleado@rrhh.local",
    apellido: "Vargas",
    nombres: "Elena",
    perfil: "EMPLEADO",
  },
  {
    // TK-39: ADMIN de la segunda empresa demo (prueba el selector de empresa).
    id: "00000000-0000-4000-8000-000000000106",
    email: "admin2@rrhh.local",
    apellido: "Luna",
    nombres: "Marcos",
    perfil: "ADMIN",
    empresaDemo: "SEGUNDA",
  },
];

const CONTRASENA_DEMO = "Demo.2026!";


for (const codigo of CODIGOS_DE_PERMISO) {
  if (!nombresDePermiso[codigo]) throw new Error(`Falta el nombre del permiso ${codigo}`);
}
for (const codigo of Object.keys(perfiles)) {
  if (!(codigo in PERMISOS_POR_PERFIL)) throw new Error(`Falta la matriz del perfil ${codigo}`);
}

const escapar = (texto) => texto.replaceAll("'", "''");
const valores = (filas) => filas.map((fila) => `  (${fila})`).join(",\n");

const catalogo = [
  "-- Generado por `npm run db:seed:generar` desde src/domain/identidad/Permiso.ts.",
  "-- No editar a mano: cambiar la matriz y volver a generar.",
  "",
  "INSERT INTO public.perfiles (codigo, nombre, descripcion, es_sistema) VALUES",
  valores(Object.entries(perfiles).map(([codigo, perfil]) =>
    `'${codigo}', '${escapar(perfil.nombre)}', '${escapar(perfil.descripcion)}', true`)),
  "ON CONFLICT (codigo) DO UPDATE",
  "SET nombre = EXCLUDED.nombre, descripcion = EXCLUDED.descripcion, es_sistema = true;",
  "",
  "INSERT INTO public.permisos (codigo, modulo, nombre) VALUES",
  valores(CODIGOS_DE_PERMISO.map((codigo) =>
    `'${codigo}', '${codigo.split(":")[0]}', '${escapar(nombresDePermiso[codigo])}'`)),
  "ON CONFLICT (codigo) DO UPDATE",
  "SET modulo = EXCLUDED.modulo, nombre = EXCLUDED.nombre;",
  "",
  "INSERT INTO public.perfil_permisos (perfil_id, permiso_id)",
  "SELECT p.id, pm.id",
  "FROM (VALUES",
  valores(Object.entries(PERMISOS_POR_PERFIL).flatMap(([perfil, permisos]) =>
    permisos.map((permiso) => `'${perfil}', '${permiso}'`))),
  ") AS asignado(perfil, permiso)",
  "JOIN public.perfiles p ON p.codigo = asignado.perfil",
  "JOIN public.permisos pm ON pm.codigo = asignado.permiso",
  "ON CONFLICT DO NOTHING;",
  "",
];

const demostracion = [
  "-- Organización de demostración.",
  "INSERT INTO public.empresas (nombre, razon_social, cuit)",
  `SELECT '${escapar(EMPRESA_DEMO.nombre)}', '${escapar(EMPRESA_DEMO.razonSocial)}', '${EMPRESA_DEMO.cuit}'`,
  "WHERE NOT EXISTS (SELECT 1 FROM public.empresas);",
  "",
  "INSERT INTO public.unidades_negocio (empresa_id, codigo, nombre, activa)",
  "SELECT e.id, v.codigo, v.nombre, true",
  "FROM (VALUES",
  valores(UNIDADES_DEMO.map((unidad) => `'${unidad.codigo}', '${escapar(unidad.nombre)}'`)),
  ") AS v(codigo, nombre)",
  "CROSS JOIN (SELECT id FROM public.empresas ORDER BY id LIMIT 1) AS e",
  "ON CONFLICT (empresa_id, codigo) DO UPDATE SET nombre = EXCLUDED.nombre;",
  "",
  "-- Segunda empresa demo (TK-39): para probar el selector y el aislamiento.",
  "INSERT INTO public.empresas (nombre, razon_social, cuit)",
  "SELECT 'Segunda Demo S.A.', 'Segunda Demo S.A.', '30787654321'",
  "WHERE NOT EXISTS (SELECT 1 FROM public.empresas WHERE nombre = 'Segunda Demo S.A.');",
  "",
  "-- Usuarios de Auth y su fila en public.usuarios. La contraseña es de demo.",
  "INSERT INTO auth.users (",
  "  instance_id, id, aud, role, email, encrypted_password,",
  "  email_confirmed_at, created_at, updated_at,",
  "  raw_app_meta_data, raw_user_meta_data,",
  "  confirmation_token, recovery_token, email_change_token_new, email_change",
  ") VALUES",
  valores(USUARIOS_DEMO.map((usuario) =>
    `'00000000-0000-0000-0000-000000000000', '${usuario.id}', 'authenticated', 'authenticated', '${usuario.email}', crypt('${CONTRASENA_DEMO}', gen_salt('bf')), now(), now(), now(), '{"provider":"email","providers":["email"]}'::jsonb, '{"email_verified":true}'::jsonb, '', '', '', ''`)),
  "ON CONFLICT (id) DO UPDATE SET",
  "  email = EXCLUDED.email,",
  "  encrypted_password = EXCLUDED.encrypted_password,",
  "  email_confirmed_at = EXCLUDED.email_confirmed_at,",
  "  updated_at = now(),",
  "  raw_app_meta_data = EXCLUDED.raw_app_meta_data,",
  "  raw_user_meta_data = EXCLUDED.raw_user_meta_data;",
  "",
  "INSERT INTO auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at) VALUES",
  valores(USUARIOS_DEMO.map((usuario) =>
    `'${usuario.id}', '${usuario.id}', jsonb_build_object('sub', '${usuario.id}', 'email', '${usuario.email}', 'email_verified', true, 'phone_verified', false), 'email', now(), now(), now()`)),
  "ON CONFLICT (provider_id, provider) DO UPDATE SET",
  "  identity_data = EXCLUDED.identity_data, updated_at = now();",
  "",
  "INSERT INTO public.usuarios (id, apellido, nombres, email, es_super_admin, activo)",
  "SELECT v.id::uuid, v.apellido, v.nombres, v.email, v.es_super_admin, true",
  "FROM (VALUES",
  valores(USUARIOS_DEMO.map((usuario) =>
    `'${usuario.id}', '${escapar(usuario.apellido)}', '${escapar(usuario.nombres)}', '${usuario.email}', ${usuario.esSuperAdmin ? "true" : "false"}`)),
  ") AS v(id, apellido, nombres, email, es_super_admin)",
  "ON CONFLICT (id) DO UPDATE SET",
  "  apellido = EXCLUDED.apellido,",
  "  nombres = EXCLUDED.nombres,",
  "  email = EXCLUDED.email,",
  "  es_super_admin = EXCLUDED.es_super_admin,",
  "  activo = EXCLUDED.activo;",
  "",
  "-- TK-39: membresias demo (el super admin no tiene ninguna).",
  "INSERT INTO public.empresa_usuarios (empresa_id, usuario_id, perfil_id, activo, estado)",
  "SELECT e.id, v.id::uuid, p.id, true, 'ACTIVA'",
  "FROM (VALUES",
  valores(USUARIOS_DEMO.filter((usuario) => usuario.perfil).map((usuario) =>
    `'${usuario.id}', '${usuario.perfil}', '${usuario.empresaDemo ?? "PRIMERA"}'`)),
  ") AS v(id, perfil, empresa_demo)",
  "JOIN public.perfiles p ON p.codigo = v.perfil",
  "CROSS JOIN LATERAL (",
  "  SELECT id FROM public.empresas",
  "  WHERE (v.empresa_demo = 'SEGUNDA' AND nombre = 'Segunda Demo S.A.')",
  "     OR (v.empresa_demo = 'PRIMERA' AND nombre <> 'Segunda Demo S.A.')",
  "  ORDER BY id LIMIT 1",
  ") AS e",
  "ON CONFLICT (empresa_id, usuario_id) DO UPDATE SET",
  "  perfil_id = EXCLUDED.perfil_id, activo = true, estado = 'ACTIVA';",
  "",
  "-- RN-AUT-05: el jefe de unidad queda con una unidad asignada (de su empresa).",
  "INSERT INTO public.usuario_unidad_negocio (empresa_id, usuario_id, unidad_negocio_id)",
  "SELECT un.empresa_id, u.id, un.id",
  "FROM public.usuarios u",
  "JOIN public.empresas e ON e.nombre <> 'Segunda Demo S.A.'",
  "JOIN public.unidades_negocio un ON un.codigo = 'DEP' AND un.empresa_id = e.id",
  "WHERE u.email = 'jefe@rrhh.local'",
  "ON CONFLICT DO NOTHING;",
];

/**
 * Escenario de demostración del TK-19 (issue #19): dos depósitos, un artículo
 * sin talle, remeras M y L, botines 41 y 42, un accesorio retornable sin
 * serie, una notebook, un celular y una camioneta. Central tiene 1 par del
 * 42 y Taller tiene 3 (Demo 1).
 */
const entregasDemo = [
  "",
  "-- TK-19 · Entregas y equipos: depósitos, catálogo, existencias y equipos de demostración.",
  "INSERT INTO public.depositos (empresa_id, codigo, nombre)",
  "SELECT e.id, v.codigo, v.nombre FROM (VALUES ('CEN', 'Depósito Central'), ('TAL', 'Taller')) AS v(codigo, nombre)",
  "CROSS JOIN (SELECT id FROM public.empresas ORDER BY id LIMIT 1) AS e",
  "ON CONFLICT (empresa_id, codigo) DO NOTHING;",
  "",
  "INSERT INTO public.articulos (empresa_id, codigo, nombre, unidad_medida, seguimiento, requiere_devolucion, renovacion_meses)",
  "SELECT e.id, v.codigo, v.nombre, v.unidad::public.articulo_unidad_medida, v.seguimiento::public.articulo_seguimiento, v.devuelve, v.plazo",
  "FROM (VALUES",
  "  ('REMERA', 'Remera de trabajo', 'UNIDADES', 'CANTIDAD', false, NULL),",
  "  ('BOTINES', 'Botines de seguridad', 'PARES', 'CANTIDAD', true, 3),",
  "  ('ACCESORIO', 'Accesorio retornable', 'UNIDADES', 'CANTIDAD', true, NULL),",
  "  ('NOTEBOOK', 'Notebook', 'UNIDADES', 'UNIDAD', true, NULL),",
  "  ('CELULAR', 'Celular', 'UNIDADES', 'UNIDAD', true, NULL),",
  "  ('CAMIONETA', 'Camioneta', 'UNIDADES', 'UNIDAD', true, NULL)",
  ") AS v(codigo, nombre, unidad, seguimiento, devuelve, plazo)",
  "CROSS JOIN (SELECT id FROM public.empresas ORDER BY id LIMIT 1) AS e",
  "ON CONFLICT (empresa_id, codigo) DO NOTHING;",
  "",
  "INSERT INTO public.articulo_variantes (articulo_id, codigo)",
  "SELECT a.id, v.codigo FROM (VALUES ('REMERA', 'M'), ('REMERA', 'L'), ('BOTINES', '41'), ('BOTINES', '42')) AS v(articulo, codigo)",
  "JOIN public.articulos a ON a.codigo = v.articulo",
  "ON CONFLICT (articulo_id, codigo) DO NOTHING;",
  "",
  "INSERT INTO public.existencias (deposito_id, articulo_id, variante_id, cantidad)",
  "SELECT d.id, a.id, v.id, x.cantidad",
  "FROM (VALUES ('CEN', 'BOTINES', '42', 1), ('TAL', 'BOTINES', '42', 3), ('CEN', 'BOTINES', '41', 2), ('CEN', 'REMERA', 'M', 5), ('TAL', 'REMERA', 'L', 4), ('CEN', 'ACCESORIO', NULL, 2)) AS x(deposito, articulo, variante, cantidad)",
  "JOIN public.depositos d ON d.codigo = x.deposito",
  "JOIN public.articulos a ON a.codigo = x.articulo",
  "LEFT JOIN public.articulo_variantes v ON v.articulo_id = a.id AND v.codigo = x.variante",
  "ON CONFLICT DO NOTHING;",
  "",
  "INSERT INTO public.stock_movimientos (deposito_id, articulo_id, variante_id, tipo, cantidad_delta, fecha, motivo)",
  "SELECT d.id, a.id, v.id, 'INGRESO', x.cantidad, '2026-03-01', 'Stock inicial de demostración'",
  "FROM (VALUES ('CEN', 'BOTINES', '42', 1), ('TAL', 'BOTINES', '42', 3), ('CEN', 'BOTINES', '41', 2), ('CEN', 'REMERA', 'M', 5), ('TAL', 'REMERA', 'L', 4), ('CEN', 'ACCESORIO', NULL, 2)) AS x(deposito, articulo, variante, cantidad)",
  "JOIN public.depositos d ON d.codigo = x.deposito",
  "JOIN public.articulos a ON a.codigo = x.articulo",
  "LEFT JOIN public.articulo_variantes v ON v.articulo_id = a.id AND v.codigo = x.variante;",
  "",
  "INSERT INTO public.equipos (empresa_id, articulo_id, deposito_id, codigo_interno, marca, modelo, serie, imei, patente)",
  "SELECT e.id, a.id, d.id, v.codigo, v.marca, v.modelo, v.serie, v.imei, v.patente",
  "FROM (VALUES",
  "  ('NOTEBOOK', 'CEN', 'NB-001', 'Lenovo', 'ThinkPad', 'SN-NB-001', NULL, NULL),",
  "  ('CELULAR', 'CEN', 'CEL-001', 'Samsung', 'Galaxy', NULL, '359123456789012', NULL),",
  "  ('CAMIONETA', 'CEN', 'CAM-001', 'Toyota', 'Hilux', NULL, NULL, 'AA123BB')",
  ") AS v(articulo, deposito, codigo, marca, modelo, serie, imei, patente)",
  "JOIN public.articulos a ON a.codigo = v.articulo",
  "JOIN public.depositos d ON d.codigo = v.deposito",
  "CROSS JOIN (SELECT id FROM public.empresas ORDER BY id LIMIT 1) AS e",
  "ON CONFLICT (empresa_id, codigo_interno) DO NOTHING;",
];

writeFileSync(new URL("../supabase/catalogo-identidad.sql", import.meta.url), catalogo.join("\n"), "utf8");
writeFileSync(new URL("../supabase/seed.sql", import.meta.url), [...catalogo, ...demostracion, ...entregasDemo].join("\n"), "utf8");
