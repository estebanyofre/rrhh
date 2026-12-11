import type { CodigoPerfil, CodigoPermiso } from "@/application/shared/ContextoUsuario";

/** Íconos disponibles para el menú. La interfaz los resuelve a `lucide-react`. */
export type IconoNavegacion = "inicio" | "unidades" | "usuarios" | "categorias" | "empleados" | "empresa";

export interface EntradaNavegacion {
  readonly href: string;
  readonly etiqueta: string;
  readonly icono: IconoNavegacion;
  /** Sin al menos uno de estos permisos, la entrada no se muestra. */
  readonly permiso?: CodigoPermiso | readonly CodigoPermiso[];
}

export interface GrupoNavegacion {
  /** `null` en el menú corto del empleado, que no lleva títulos. */
  readonly titulo: string | null;
  readonly entradas: readonly EntradaNavegacion[];
}

/** Nombre de la cookie que recuerda el estado de la barra por usuario. */
export function cookieNavegacion(usuarioId: string): string {
  return `rrhh_navegacion_${usuarioId}`;
}

/**
 * Menú de docs/05-diseno-de-interfaz.md, sección 5.2. Solo incluye las rutas
 * que ya existen: una entrada que lleva a una pantalla inexistente no se
 * muestra. Cada ticket que agrega una pantalla agrega su entrada acá.
 */
const MENU: readonly GrupoNavegacion[] = [
  {
    titulo: "Resumen",
    entradas: [
      { href: "/", etiqueta: "Inicio", icono: "inicio" },
      { href: "/indicadores", etiqueta: "Indicadores", icono: "categorias", permiso: ["reportes:sueldos", "reportes:disciplina", "reportes:vacaciones"] },
    ],
  },
  {
    titulo: "Personal",
    entradas: [
      { href: "/personal/empleados", etiqueta: "Empleados", icono: "empleados", permiso: "personal:leer" },
      { href: "/personal/categorias", etiqueta: "Categorías", icono: "categorias", permiso: "categorias:administrar" },
      { href: "/equipos/depositos", etiqueta: "Depósitos", icono: "categorias", permiso: "equipos:leer" },
      { href: "/equipos/articulos", etiqueta: "Artículos y equipos", icono: "categorias", permiso: "equipos:leer" },
      { href: "/equipos/renovaciones", etiqueta: "Renovaciones", icono: "categorias", permiso: "equipos:leer" },
      { href: "/equipos/movimientos", etiqueta: "Movimientos de stock", icono: "categorias", permiso: "equipos:operar" },
    ],
  },
  {
    titulo: "Disciplina",
    entradas: [
      { href: "/disciplina/faltas", etiqueta: "Faltas", icono: "categorias", permiso: "disciplina:leer" },
      { href: "/disciplina/sanciones", etiqueta: "Sanciones", icono: "categorias", permiso: "disciplina:leer" },
      { href: "/disciplina/configuracion", etiqueta: "Configuración de disciplina", icono: "categorias", permiso: "disciplina:administrar" },
    ],
  },
  {
    titulo: "Vacaciones",
    entradas: [
      { href: "/vacaciones/solicitudes", etiqueta: "Solicitudes", icono: "categorias", permiso: ["vacaciones:solicitar", "vacaciones:aprobar"] },
      { href: "/vacaciones/calendario", etiqueta: "Calendario", icono: "categorias", permiso: ["vacaciones:aprobar", "reportes:vacaciones"] },
      { href: "/vacaciones/configuracion", etiqueta: "Configuración", icono: "categorias", permiso: "vacaciones:administrar" },
    ],
  },
  {
    titulo: "Liquidación",
    entradas: [
      { href: "/liquidacion/conceptos", etiqueta: "Conceptos y tasas", icono: "categorias", permiso: "conceptos:administrar" },
      { href: "/liquidacion/horas", etiqueta: "Horas trabajadas", icono: "categorias", permiso: "horas:cargar" },
      { href: "/liquidacion/horas-adicionales", etiqueta: "Horas adicionales", icono: "categorias", permiso: "horas:cargar" },
      { href: "/liquidacion/planillas", etiqueta: "Planillas", icono: "categorias", permiso: ["planilla:generar", "planilla:devolver"] },
      { href: "/miperfil/recibos", etiqueta: "Mis recibos", icono: "categorias", permiso: "planilla:leer" },
    ],
  },
  {
    titulo: "Administración",
    entradas: [
      { href: "/administracion/empresa", etiqueta: "Empresa", icono: "empresa", permiso: "organizacion:administrar" },
      { href: "/administracion/usuarios", etiqueta: "Usuarios", icono: "usuarios", permiso: "usuarios:administrar" },
      {
        href: "/administracion/unidades",
        etiqueta: "Unidades de negocio",
        icono: "unidades",
        permiso: "organizacion:administrar",
      },
    ],
  },
];

/**
 * Filtra el menú por los permisos vigentes del usuario. El empleado ve una
 * lista corta y sin grupos; el resto, el menú completo con sus títulos.
 */
export function navegacionVisible(
  permisos: ReadonlySet<CodigoPermiso>,
  perfil: CodigoPerfil,
  tieneLegajo = false,
): readonly GrupoNavegacion[] {
  const tienePermiso = (entrada: EntradaNavegacion): boolean => {
    if (entrada.href === "/miperfil/recibos" && !tieneLegajo) return false;
    if (!entrada.permiso) return true;
    const requeridos: readonly CodigoPermiso[] = Array.isArray(entrada.permiso) ? entrada.permiso : [entrada.permiso];
    return requeridos.some((permiso) => permisos.has(permiso));
  };
  const grupos = MENU.map((grupo) => ({
    ...grupo,
    entradas: grupo.entradas.filter(tienePermiso),
  })).filter((grupo) => grupo.entradas.length > 0);

  if (perfil !== "EMPLEADO") return grupos;
  return grupos.length === 0 ? [] : [{
    titulo: null,
    // El empleado consulta sus entregas desde su legajo, no los catálogos globales (TK-19).
    entradas: grupos.flatMap((grupo) => grupo.entradas).filter(
      (entrada) => entrada.href !== "/personal/empleados" && !entrada.href.startsWith("/equipos/"),
    ),
  }];
}
