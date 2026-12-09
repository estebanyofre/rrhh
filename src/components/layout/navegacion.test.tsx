import { describe, expect, it } from "vitest";
import { PERMISOS_POR_PERFIL } from "@/domain/identidad/Permiso";
import { navegacionVisible } from "./navegacion";

describe("navegación lateral", () => {
  it("UC-01: ADMIN ve el inicio y la administración de la organización", () => {
    const grupos = navegacionVisible(new Set(PERMISOS_POR_PERFIL.ADMIN), "ADMIN");

    expect(grupos.map((grupo) => grupo.titulo)).toEqual(["Resumen", "Personal", "Disciplina", "Vacaciones", "Liquidación", "Administración"]);
    expect(grupos.flatMap((grupo) => grupo.entradas).map((entrada) => entrada.etiqueta)).toEqual([
      "Inicio",
      "Empleados",
      "Categorías",
      "Faltas",
      "Sanciones",
      "Configuración de disciplina",
      "Solicitudes",
      "Calendario",
      "Configuración",
      "Conceptos y tasas",
      "Horas trabajadas",
      "Usuarios",
      "Unidades de negocio",
    ]);
  });

  it("RN-AUT-03: una entrada solo aparece si el usuario tiene su permiso", () => {
    const rrhh = navegacionVisible(new Set(PERMISOS_POR_PERFIL.RRHH), "RRHH");
    const finanzas = navegacionVisible(new Set(PERMISOS_POR_PERFIL.FINANZAS), "FINANZAS");

    expect(rrhh.flatMap((grupo) => grupo.entradas).map((entrada) => entrada.href)).toEqual([
      "/", "/personal/empleados", "/personal/categorias", "/disciplina/faltas", "/disciplina/sanciones",
      "/disciplina/configuracion", "/vacaciones/solicitudes", "/vacaciones/calendario", "/vacaciones/configuracion", "/liquidacion/conceptos", "/liquidacion/horas", "/administracion/usuarios",
    ]);
    expect(finanzas.flatMap((grupo) => grupo.entradas).map((entrada) => entrada.href)).toEqual(["/", "/personal/empleados", "/vacaciones/calendario", "/liquidacion/conceptos"]);
  });

  it("UC-01: un empleado ve el menú corto, sin títulos de grupo", () => {
    const grupos = navegacionVisible(new Set(PERMISOS_POR_PERFIL.EMPLEADO), "EMPLEADO");

    expect(grupos).toHaveLength(1);
    expect(grupos[0]?.titulo).toBeNull();
    expect(grupos[0]?.entradas.map((entrada) => entrada.etiqueta)).toEqual(["Inicio", "Faltas", "Sanciones", "Solicitudes"]);
  });
});
