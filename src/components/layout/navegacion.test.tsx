import { describe, expect, it } from "vitest";
import { PERMISOS_POR_PERFIL } from "@/domain/identidad/Permiso";
import { navegacionVisible } from "./navegacion";

describe("navegación lateral", () => {
  it("UC-01: ADMIN ve el inicio y la administración de la organización", () => {
    const grupos = navegacionVisible(new Set(PERMISOS_POR_PERFIL.ADMIN), "ADMIN");

    expect(grupos.map((grupo) => grupo.titulo)).toEqual(["Resumen", "Personal", "Disciplina", "Vacaciones", "Liquidación", "Administración"]);
    expect(grupos.flatMap((grupo) => grupo.entradas).map((entrada) => entrada.etiqueta)).toEqual([
      "Inicio",
      "Indicadores",
      "Empleados",
      "Categorías",
      "Depósitos",
      "Artículos y equipos",
      "Renovaciones",
      "Movimientos de stock",
      "Faltas",
      "Sanciones",
      "Configuración de disciplina",
      "Solicitudes",
      "Calendario",
      "Configuración",
      "Conceptos y tasas",
      "Horas trabajadas",
      "Horas adicionales",
      "Planillas",
      "Empresa",
      "Usuarios",
      "Unidades de negocio",
    ]);
  });

  it("RN-AUT-03: una entrada solo aparece si el usuario tiene su permiso", () => {
    const rrhh = navegacionVisible(new Set(PERMISOS_POR_PERFIL.RRHH), "RRHH");
    const finanzas = navegacionVisible(new Set(PERMISOS_POR_PERFIL.FINANZAS), "FINANZAS");

    expect(rrhh.flatMap((grupo) => grupo.entradas).map((entrada) => entrada.href)).toEqual([
      "/", "/indicadores", "/personal/empleados", "/personal/categorias", "/equipos/depositos", "/equipos/articulos", "/equipos/renovaciones", "/equipos/movimientos", "/disciplina/faltas", "/disciplina/sanciones",
      "/disciplina/configuracion", "/vacaciones/solicitudes", "/vacaciones/calendario", "/vacaciones/configuracion", "/liquidacion/conceptos", "/liquidacion/horas", "/liquidacion/horas-adicionales", "/liquidacion/planillas", "/administracion/usuarios",
    ]);
    expect(finanzas.flatMap((grupo) => grupo.entradas).map((entrada) => entrada.href)).toEqual(["/", "/indicadores", "/personal/empleados", "/vacaciones/calendario", "/liquidacion/conceptos", "/liquidacion/planillas"]);
  });

  it("UC-01: un empleado ve el menú corto, sin títulos de grupo", () => {
    const grupos = navegacionVisible(new Set(PERMISOS_POR_PERFIL.EMPLEADO), "EMPLEADO");

    expect(grupos).toHaveLength(1);
    expect(grupos[0]?.titulo).toBeNull();
    expect(grupos[0]?.entradas.map((entrada) => entrada.etiqueta)).toEqual(["Inicio", "Faltas", "Sanciones", "Solicitudes"]);
  });

  it("UC-38 · RN-AUT-08: un jefe vinculado ve Mis recibos sin acceso al listado de planillas", () => {
    const permisos = new Set([...PERMISOS_POR_PERFIL.JEFE_UNIDAD, "planilla:leer" as const]);
    const entradas = navegacionVisible(permisos, "JEFE_UNIDAD", true)
      .flatMap((grupo) => grupo.entradas.map((entrada) => entrada.href));
    expect(entradas).toContain("/miperfil/recibos");
    expect(entradas).not.toContain("/liquidacion/planillas");
  });
});
