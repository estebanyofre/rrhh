import { expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import { crearAdjuntarDocumentoLegajo } from "./AdjuntarDocumentoLegajo";

const actor = unUsuario({ perfil: "RRHH" });
const empleado = idDe<"Empleado">(1);
const pdf = new File(["%PDF-1.7"], "contrato.pdf", { type: "application/pdf" });

function preparar() {
  const registro = { verificarAcceso: vi.fn(), guardar: vi.fn() };
  const archivos = { subir: vi.fn().mockResolvedValue("1/documento"), borrar: vi.fn() };
  return { registro, archivos, adjuntar: crearAdjuntarDocumentoLegajo(registro, archivos) };
}

it("UC-14: valida permiso y alcance antes de subir", async () => {
  const { registro, archivos, adjuntar } = preparar();
  await expect(adjuntar(unUsuario({ permisos: [] }), empleado, pdf)).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  expect(registro.verificarAcceso).not.toHaveBeenCalled();
  registro.verificarAcceso.mockRejectedValueOnce(new Error("Fuera de alcance"));
  await expect(adjuntar(actor, empleado, pdf)).rejects.toThrow("Fuera de alcance");
  expect(archivos.subir).not.toHaveBeenCalled();
});

it.each([
  new File(["texto"], "texto.txt", { type: "text/plain" }),
  new File([new Uint8Array(10 * 1024 * 1024 + 1)], "grande.pdf", { type: "application/pdf" }),
])("UC-14: rechaza documentos no admitidos antes de subirlos", async (archivo) => {
  const { archivos, adjuntar } = preparar();
  await expect(adjuntar(actor, empleado, archivo)).rejects.toMatchObject({ codigo: "EMP-DOCUMENTO-ARCHIVO-INVALIDO" });
  expect(archivos.subir).not.toHaveBeenCalled();
});

it("UC-14: guarda los metadatos y elimina el archivo si falla la transacción", async () => {
  const { registro, archivos, adjuntar } = preparar();
  const fallo = new Error("Falló la transacción");
  registro.guardar.mockRejectedValueOnce(fallo);
  await expect(adjuntar(actor, empleado, pdf)).rejects.toBe(fallo);
  expect(registro.guardar).toHaveBeenCalledWith(actor, empleado, {
    ruta: "1/documento", nombre: "contrato.pdf", mime: "application/pdf", bytes: pdf.size,
  });
  expect(archivos.borrar).toHaveBeenCalledExactlyOnceWith("1/documento");
});
