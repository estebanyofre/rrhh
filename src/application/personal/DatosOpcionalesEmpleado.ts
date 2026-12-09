export const CAMPOS_OPCIONALES_EMPLEADO = [
  "cuil", "cuit", "fechaNacimiento", "calle", "numero", "pisoDepartamento",
  "localidad", "provincia", "codigoPostal", "telefono", "email",
  "banco", "cbu", "aliasBancario", "observaciones",
] as const;

export type CampoOpcionalEmpleado = (typeof CAMPOS_OPCIONALES_EMPLEADO)[number];
export type DatosOpcionalesEmpleado = Partial<Record<CampoOpcionalEmpleado, string>>;

export function validarDocumentosEmpleado(datos: {
  dni: string; cuil?: string | null; cuit?: string | null; cbu?: string | null;
}): void {
  for (const [campo, valor, patron] of [
    ["dni", datos.dni, /^\d{8}$/], ["cuil", datos.cuil, /^\d{11}$/],
    ["cuit", datos.cuit, /^\d{11}$/], ["cbu", datos.cbu, /^\d{22}$/],
  ] as const) {
    if (valor != null && !patron.test(valor)) throw new DomainError("EMP-DOCUMENTO-INVALIDO", { campo });
  }
}
import { DomainError } from "@/domain/shared/DomainError";

