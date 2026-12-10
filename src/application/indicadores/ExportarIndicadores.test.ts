import { expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { leerFiltrosIndicadores } from "./FiltrosIndicadores";
import { crearExportarIndicadores } from "./ExportarIndicadores";

it("UC-37 · RN-KPI-04: exporta solo el bloque pedido con sus filtros y omite importes protegidos", async () => {
  const filtros = leerFiltrosIndicadores({ periodo: "trimestre", mes: "2024-02", unidad: "4", categoria: "7" }, "2026-12");
  const consultar = vi.fn().mockResolvedValue({
    opciones: { unidades: [{ id: 4, nombre: "Unidad" }] },
    bloques: [{ id: "sueldos", resumen: { grupo: "Total", valores: [2, 998877], protegido: true }, tendencia: [],
      unidades: [{ grupo: '=SUM(2,3) "Unidad"', valores: [2, 998877], protegido: true }] }],
  });
  const rrhh = unUsuario({ perfil: "RRHH" });
  const csv = await crearExportarIndicadores(consultar)(rrhh, filtros, "sueldos");
  expect(consultar).toHaveBeenCalledWith(rrhh, filtros, "sueldos");
  expect(csv).toContain("2024-01-01,2024-04-01,4,7");
  expect(csv).toContain(`"'=SUM(2,3) ""Unidad"""`);
  expect(csv).toContain(",Empleados,2,");
  expect(csv).toContain(",Costo laboral,,sí");
  expect(csv).not.toContain("998877");
});

it("UC-37: un jefe no exporta y Finanzas no exporta disciplina", async () => {
  const consultar = vi.fn();
  const exportar = crearExportarIndicadores(consultar);
  const filtros = leerFiltrosIndicadores({}, "2026-12");
  await expect(exportar(unUsuario({ perfil: "JEFE_UNIDAD" }), filtros, "disciplina")).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  await expect(exportar(unUsuario({ perfil: "FINANZAS" }), filtros, "disciplina")).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  expect(consultar).not.toHaveBeenCalled();
});
