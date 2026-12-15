import { describe, expect, it } from "vitest";
import { PERMISOS_POR_PERFIL } from "@/domain/identidad/Permiso";
import { navegacionVisible } from "./navegacion";

describe("navegación lateral", () => {
  it("UC-01: ADMIN ve el inicio y la administración de la organización", () => {
    const grupos = navegacionVisible(new Set(PERMISOS_POR_PERFIL.ADMIN), "ADMIN");

    expect(grupos.map((grupo) => grupo.titulo)).toEqual(["Resumen", "Personal", "Disciplina", "Vacaciones", "Licencias", "Liquidación", "Administración"]);
    expect(grupos.flatMap((grupo) => grupo.entradas).map((entrada) => entrada.etiqueta)).toEqual([
      "Inicio",
      "Indicadores",
      "Seguridad",
      "Empleados",
      "Pendientes",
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
      "Solicitudes",
      "Configuración",
      "Conceptos y tasas",
      "Horas trabajadas",
      "Horas adicionales",
      "Feriados y no laborables",
      "Planillas",
      "Recibos de haberes",
      "Servicios independientes",
      "Empresa",
      "Unidades de negocio",
      "Establecimientos",
      "Usuarios",
    ]);
  });

  it("RN-AUT-03: una entrada solo aparece si el usuario tiene su permiso", () => {
    const rrhh = navegacionVisible(new Set(PERMISOS_POR_PERFIL.RRHH), "RRHH");
    const finanzas = navegacionVisible(new Set(PERMISOS_POR_PERFIL.FINANZAS), "FINANZAS");

    expect(rrhh.flatMap((grupo) => grupo.entradas).map((entrada) => entrada.href)).toEqual([
      "/", "/indicadores", "/miperfil/seguridad", "/personal/empleados", "/personal/pendientes", "/personal/categorias", "/equipos/depositos", "/equipos/articulos", "/equipos/renovaciones", "/equipos/movimientos", "/disciplina/faltas", "/disciplina/sanciones",
      "/disciplina/configuracion", "/vacaciones/solicitudes", "/vacaciones/calendario", "/vacaciones/configuracion", "/licencias/solicitudes", "/licencias/configuracion", "/liquidacion/conceptos", "/liquidacion/horas", "/liquidacion/horas-adicionales", "/liquidacion/feriados", "/liquidacion/planillas", "/liquidacion/recibos", "/liquidacion/servicios", "/administracion/establecimientos", "/administracion/usuarios",
    ]);
    expect(finanzas.flatMap((grupo) => grupo.entradas).map((entrada) => entrada.href)).toEqual(["/", "/indicadores", "/miperfil/seguridad", "/personal/empleados", "/vacaciones/calendario", "/liquidacion/conceptos", "/liquidacion/planillas", "/liquidacion/servicios"]);
  });

  it("UC-01: un empleado ve el menú corto, sin títulos de grupo", () => {
    const grupos = navegacionVisible(new Set(PERMISOS_POR_PERFIL.EMPLEADO), "EMPLEADO");

    expect(grupos).toHaveLength(1);
    expect(grupos[0]?.titulo).toBeNull();
    expect(grupos[0]?.entradas.map((entrada) => entrada.etiqueta)).toEqual(["Inicio", "Seguridad", "Faltas", "Sanciones", "Solicitudes", "Solicitudes"]);
  });

  it("UC-01: cada entrada del menú lleva un ícono representativo y distinto (TK-35)", () => {
    const entradas = navegacionVisible(new Set(PERMISOS_POR_PERFIL.ADMIN), "ADMIN", true)
      .flatMap((grupo) => grupo.entradas);

    expect(entradas.map((entrada) => [entrada.etiqueta, entrada.icono])).toEqual([
      ["Inicio", "inicio"],
      ["Indicadores", "indicadores"],
      ["Seguridad", "seguridad"],
      ["Empleados", "empleados"],
      ["Pendientes", "pendientes"],
      ["Categorías", "categorias"],
      ["Depósitos", "depositos"],
      ["Artículos y equipos", "articulos"],
      ["Renovaciones", "renovaciones"],
      ["Movimientos de stock", "movimientos"],
      ["Faltas", "faltas"],
      ["Sanciones", "sanciones"],
      ["Configuración de disciplina", "configDisciplina"],
      ["Solicitudes", "solicitudes"],
      ["Calendario", "calendario"],
      ["Configuración", "configVacaciones"],
      ["Solicitudes", "licencias"],
      ["Configuración", "configLicencias"],
      ["Conceptos y tasas", "conceptos"],
      ["Horas trabajadas", "horas"],
      ["Horas adicionales", "horasAdicionales"],
      ["Feriados y no laborables", "feriados"],
      ["Planillas", "planillas"],
      ["Mis recibos", "recibos"],
      ["Recibos de haberes", "recibosEmitir"],
      ["Servicios independientes", "servicios"],
      ["Empresa", "empresa"],
      ["Unidades de negocio", "unidades"],
      ["Establecimientos", "establecimientos"],
      ["Usuarios", "usuarios"],
    ]);
    expect(new Set(entradas.map((entrada) => entrada.icono)).size).toBe(entradas.length);
  });

  it("UC-38 · RN-AUT-08: un jefe vinculado ve Mis recibos sin acceso al listado de planillas", () => {
    const permisos = new Set([...PERMISOS_POR_PERFIL.JEFE_UNIDAD, "planilla:leer" as const]);
    const entradas = navegacionVisible(permisos, "JEFE_UNIDAD", true)
      .flatMap((grupo) => grupo.entradas.map((entrada) => entrada.href));
    expect(entradas).toContain("/miperfil/recibos");
    expect(entradas).not.toContain("/liquidacion/planillas");
  });
});
