import { expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { crearEmitirRecibo, crearRegistrarEntregaManual, crearRegistrarEntregaWeb } from "./EmitirRecibo";

it("TK-74 · UC-90 · RN-REC-02: emitir exige recibos:emitir antes de leer nada", async () => {
  const emitir = vi.fn();
  await expect(crearEmitirRecibo({ emitir })(unUsuario({ permisos: [] }), 5))
    .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  expect(emitir).not.toHaveBeenCalled();
});

it("TK-74 · UC-90: RRHH emite y recibe la versión", async () => {
  const emitir = vi.fn(async () => ({ id: 9, lineaId: 5, version: 1, huella: "abc", repetida: false }));
  await expect(crearEmitirRecibo({ emitir })(unUsuario({ perfil: "RRHH" }), 5))
    .resolves.toMatchObject({ version: 1, repetida: false });
});

it("TK-74 · UC-91 · RN-REC-03: la entrega manual exige recibos:emitir", async () => {
  const registrar = vi.fn();
  await expect(crearRegistrarEntregaManual({ registrar })(unUsuario({ perfil: "EMPLEADO" }), 9, {
    medio: "PAPEL", firmaModalidad: "ESCRITA", incidencia: null,
  })).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  expect(registrar).not.toHaveBeenCalled();
});

it("TK-74 · UC-91: la entrega web es propia y exige planilla:leer con empleado vinculado", async () => {
  const registrarWeb = vi.fn(async () => true);
  const empleado = { ...unUsuario({ perfil: "EMPLEADO" }), empleadoId: 7 as never };
  await expect(crearRegistrarEntregaWeb({ registrarWeb })(empleado, 9)).resolves.toBe(true);
  const sinVinculo = unUsuario({ perfil: "EMPLEADO" });
  await expect(crearRegistrarEntregaWeb({ registrarWeb })(sinVinculo, 9))
    .rejects.toMatchObject({ codigo: "AUT-FUERA-DE-ALCANCE" });
});
