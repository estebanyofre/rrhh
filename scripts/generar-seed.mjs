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
  "planilla:generar": "Generar planilla",
  "planilla:enviar": "Enviar planilla",
  "planilla:devolver": "Devolver planilla",
  "planilla:pagar": "Pagar planilla",
  "planilla:leer": "Leer planillas",
  "reportes:sueldos": "Ver reportes de sueldos",
  "reportes:disciplina": "Ver reportes de disciplina",
  "reportes:vacaciones": "Ver reportes de vacaciones",
  "miperfil:editar": "Editar mi perfil",
};

for (const codigo of CODIGOS_DE_PERMISO) {
  if (!nombresDePermiso[codigo]) throw new Error(`Falta el nombre del permiso ${codigo}`);
}
for (const codigo of Object.keys(perfiles)) {
  if (!(codigo in PERMISOS_POR_PERFIL)) throw new Error(`Falta la matriz del perfil ${codigo}`);
}

const escapar = (texto) => texto.replaceAll("'", "''");
const valores = (filas) => filas.map((fila) => `  (${fila})`).join(",\n");

const lineas = [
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

writeFileSync(new URL("../supabase/seed.sql", import.meta.url), lineas.join("\n"), "utf8");
