import { exigirPermiso } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";

export type CategoriaResumen = {
  readonly id: string;
  readonly codigo: string;
  readonly nombre: string;
  readonly modalidad: "MENSUAL" | "HORARIA";
  readonly activa: boolean;
  readonly importe: string | null;
  readonly vigenteDesde: string | null;
};

export function crearListarCategorias(lector: { listar(actor: ContextoUsuario): Promise<readonly CategoriaResumen[]> }) {
  return (actor: ContextoUsuario) => {
    exigirPermiso(actor, "categorias:administrar");
    return lector.listar(actor);
  };
}
