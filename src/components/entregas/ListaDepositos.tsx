import type { DepositoVista } from "@/application/entregas/ConsultarEntregas";
import { AccionesFila } from "@/components/ui/acciones-fila";
import { BotonConfirmacion } from "@/components/ui/boton-confirmacion";

/** Grilla de depósitos con modificar y desactivar (UC-47, patrón de listados). */
export function ListaDepositos({ depositos, totales, puedeAdministrar, desactivar }: {
  readonly depositos: readonly DepositoVista[];
  readonly totales: ReadonlyMap<number, number>;
  readonly puedeAdministrar: boolean;
  readonly desactivar?: (estado: { error?: string }, form: FormData) => Promise<{ error?: string }>;
}) {
  if (depositos.length === 0) {
    return <p className="rounded-lg border bg-surface p-5 text-sm text-text-2">Todavía no hay depósitos cargados.</p>;
  }
  return (
    <div className="overflow-x-auto rounded-lg border bg-surface">
      <table className="w-full text-left text-sm" aria-label="Depósitos">
        <thead>
          <tr className="border-b text-text-2">
            <th className="px-4 py-3 font-medium">Código</th>
            <th className="px-4 py-3 font-medium">Depósito</th>
            <th className="px-4 py-3 font-medium">Existencias</th>
            <th className="px-4 py-3 font-medium">Estado</th>
            {puedeAdministrar && <th className="px-4 py-3 font-medium">Acciones</th>}
          </tr>
        </thead>
        <tbody>
          {depositos.map((deposito) => (
            <tr key={deposito.id} className="border-b last:border-0">
              <td className="px-4 py-3 font-medium">{deposito.codigo}</td>
              <td className="px-4 py-3">{deposito.nombre}</td>
              <td className="px-4 py-3">{totales.get(deposito.id) ?? 0}</td>
              <td className="px-4 py-3">{deposito.activo ? "Activo" : "Inactivo"}</td>
              {puedeAdministrar && (
                <td className="px-4 py-3">
                  <AccionesFila
                    editarHref={`/equipos/depositos/${deposito.id}/editar`}
                    etiquetaEditar={`Modificar depósito: ${deposito.nombre}`}
                    textoEditar="Modificar"
                  >
                    {deposito.activo && desactivar && (
                      <BotonConfirmacion
                        accion={desactivar}
                        etiqueta="Borrar"
                        titulo={`Borrar ${deposito.nombre}`}
                        descripcion="El depósito dejará de estar disponible para operar. Su historial de movimientos y entregas se conserva."
                        etiquetaConfirmar="Sí, borrar"
                        camposOcultos={{ deposito: String(deposito.id) }}
                        icono="eliminar"
                      />
                    )}
                  </AccionesFila>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
