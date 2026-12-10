import { expect, it } from "vitest";
import { validarDocumentosEmpleado } from "./DatosOpcionalesEmpleado";

it("RN-EMP-10: el CUIT/CUIL es un solo campo de 11 dígitos si se completa", () => {
  expect(() => validarDocumentosEmpleado({ dni: "12345678", cuitCuil: "27123456789" })).not.toThrow();
  expect(() => validarDocumentosEmpleado({ dni: "12345678" })).not.toThrow();
  expect(() => validarDocumentosEmpleado({ dni: "12345678", cuitCuil: null })).not.toThrow();
  expect(() => validarDocumentosEmpleado({ dni: "12345678", cuitCuil: "2712345678" }))
    .toThrowError(expect.objectContaining({
      codigo: "EMP-DOCUMENTO-INVALIDO", parametros: { campo: "cuitCuil" },
    }));
  expect(() => validarDocumentosEmpleado({ dni: "12345678", cuitCuil: "271234567890" }))
    .toThrowError(expect.objectContaining({
      codigo: "EMP-DOCUMENTO-INVALIDO", parametros: { campo: "cuitCuil" },
    }));
});
