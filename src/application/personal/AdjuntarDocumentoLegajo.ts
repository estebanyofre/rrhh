import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { EmpleadoId } from "@/domain/shared/Ids";

export interface MetadatosDocumentoLegajo {
  readonly ruta: string;
  readonly nombre: string;
  readonly mime: string;
  readonly bytes: number;
}

const tiposPermitidos = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);
const maximoBytes = 10 * 1024 * 1024;

export function crearAdjuntarDocumentoLegajo(registro: {
  verificarAcceso(actor: ContextoUsuario, empleado: EmpleadoId): Promise<void>;
  guardar(actor: ContextoUsuario, empleado: EmpleadoId, documento: MetadatosDocumentoLegajo): Promise<void>;
}, archivos: {
  subir(empleado: EmpleadoId, archivo: File): Promise<string>;
  borrar(ruta: string): Promise<void>;
}) {
  return async (actor: ContextoUsuario, empleado: EmpleadoId, archivo: File) => {
    exigirPermiso(actor, "personal:escribir");
    if (!tiposPermitidos.has(archivo.type) || archivo.size === 0 || archivo.size > maximoBytes) {
      throw new DomainError("EMP-DOCUMENTO-ARCHIVO-INVALIDO");
    }
    await registro.verificarAcceso(actor, empleado);
    const ruta = await archivos.subir(empleado, archivo);
    try {
      await registro.guardar(actor, empleado, {
        ruta, nombre: archivo.name, mime: archivo.type, bytes: archivo.size,
      });
    } catch (error) {
      try {
        await archivos.borrar(ruta);
      } catch (errorLimpieza) {
        throw new AggregateError([error, errorLimpieza], "Falló el guardado y la eliminación del documento.");
      }
      throw error;
    }
  };
}
