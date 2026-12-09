import { expect, it, vi } from "vitest";
import { empresaId } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import { crearGuardarEscalaAntiguedad } from "./GestionarEscalaAntiguedad";

const empresa = empresaId(1);
const rrhh = unUsuario({ perfil: "RRHH" });
const inicial = { aniosDesde: 0, aniosHasta: 4, dias: 14 };
const final = { aniosDesde: 5, aniosHasta: null, dias: 21 };

it("UC-22 · RN-AUT-03: exige permiso antes de guardar la escala", async () => {
  const reemplazar = vi.fn();
  await expect(crearGuardarEscalaAntiguedad({ reemplazar })(unUsuario({ permisos: [] }), empresa, [inicial, final]))
    .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  expect(reemplazar).not.toHaveBeenCalled();
});

it.each([
  { desde: 4, codigo: "VAC-ESCALA-SOLAPADA" },
  { desde: 6, codigo: "VAC-ESCALA-INVALIDA" },
])("UC-22 · RN-VAC-01: rechaza una escala inválida con segundo tramo desde $desde", async ({ desde, codigo }) => {
  const reemplazar = vi.fn();
  await expect(crearGuardarEscalaAntiguedad({ reemplazar })(rrhh, empresa, [inicial, { ...final, aniosDesde: desde }]))
    .rejects.toMatchObject({ codigo });
  expect(reemplazar).not.toHaveBeenCalled();
});

it("UC-22 · RN-VAC-01: entrega una escala completa y ordenada para su reemplazo", async () => {
  const reemplazar = vi.fn();
  await crearGuardarEscalaAntiguedad({ reemplazar })(rrhh, empresa, [final, inicial]);
  expect(reemplazar).toHaveBeenCalledExactlyOnceWith(rrhh, empresa, [inicial, final]);
});
