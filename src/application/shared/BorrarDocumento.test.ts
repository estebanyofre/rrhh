import { expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { crearBorrarDocumento } from "./BorrarDocumento";

const actor = unUsuario({ perfil: "RRHH" });
const destino = { tipo: "LEGAJO", objetivo: 3, documento: "4" } as const;

function preparar() {
  const registro = {
    preparar: vi.fn().mockResolvedValue({ ruta: "3/archivo", error: null }),
    confirmar: vi.fn().mockResolvedValue(true),
  };
  const eliminarArchivo = vi.fn().mockResolvedValue(undefined);
  return { registro, eliminarArchivo, borrar: crearBorrarDocumento(registro, eliminarArchivo) };
}

it("UC-79: exige perfil, empresa y permiso antes de preparar el borrado", async () => {
  const { registro, borrar } = preparar();
  for (const usuario of [
    unUsuario({ perfil: "JEFE_UNIDAD", permisos: ["personal:escribir"] }),
    unUsuario({ perfil: "RRHH", permisos: [] }),
    unUsuario({ perfil: "RRHH", empresaId: null }),
  ]) {
    await expect(borrar(usuario, destino, "Duplicado")).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  }
  expect(registro.preparar).not.toHaveBeenCalled();
});

it("UC-79: el rechazo de la base impide tocar Storage", async () => {
  const { registro, eliminarArchivo, borrar } = preparar();
  registro.preparar.mockResolvedValue({ ruta: null, error: "DOC-EN-USO" });
  await expect(borrar(actor, destino, "Duplicado")).rejects.toMatchObject({ codigo: "DOC-EN-USO" });
  expect(eliminarArchivo).not.toHaveBeenCalled();
});

it("UC-79: un fallo de Storage permite reintentar sin confirmar prematuramente", async () => {
  const { registro, eliminarArchivo, borrar } = preparar();
  eliminarArchivo.mockRejectedValueOnce(new Error("Storage desconectado"));
  await expect(borrar(actor, destino, "Duplicado")).rejects.toMatchObject({ codigo: "DOC-BORRADO-PENDIENTE" });
  expect(registro.confirmar).not.toHaveBeenCalled();
  await borrar(actor, destino, "");
  expect(eliminarArchivo).toHaveBeenLastCalledWith("3/archivo");
  expect(registro.confirmar).toHaveBeenCalledExactlyOnceWith(actor, destino);
});

it("UC-79: conserva el estado reintentable si no puede confirmar después de borrar el objeto", async () => {
  const { registro, eliminarArchivo, borrar } = preparar();
  registro.confirmar.mockResolvedValueOnce(false);
  await expect(borrar(actor, destino, "Duplicado")).rejects.toMatchObject({ codigo: "DOC-BORRADO-PENDIENTE" });
  expect(eliminarArchivo).toHaveBeenCalledExactlyOnceWith("3/archivo");
});
