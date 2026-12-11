import type { ArticuloVista } from "@/application/entregas/ConsultarEntregas";
import { AccionesFila } from "@/components/ui/acciones-fila";
import { BotonConfirmacion } from "@/components/ui/boton-confirmacion";

/** Grilla del catálogo con modificar y desactivar (UC-47). */
export function ListaArticulos({ articulos, puedeAdministrar, desactivar }: {
  readonly articulos: readonly ArticuloVista[];
  readonly puedeAdministrar: boolean;
  readonly desactivar?: (estado: { error?: string }, form: FormData) => Promise<{ error?: string }>;
}) {
  if (articulos.length === 0) {
    return <p className="rounded-lg border bg-surface p-5 text-sm text-text-2">Todavía no hay artículos cargados.</p>;
  }
  return (
    <div className="overflow-x-auto rounded-lg border bg-surface">
      <table className="w-full text-left text-sm" aria-label="Artículos">
        <thead>
          <tr className="border-b text-text-2">
            <th className="px-4 py-3 font-medium">Artículo</th>
            <th className="px-4 py-3 font-medium">Código</th>
            <th className="px-4 py-3 font-medium">Medida</th>
            <th className="px-4 py-3 font-medium">Seguimiento</th>
            <th className="px-4 py-3 font-medium">Devolución</th>
            <th className="px-4 py-3 font-medium">Renovación</th>
            <th className="px-4 py-3 font-medium">Variantes</th>
            {puedeAdministrar && <th className="px-4 py-3 font-medium">Acciones</th>}
          </tr>
        </thead>
        <tbody>
          {articulos.map((articulo) => (
            <tr key={articulo.id} className="border-b last:border-0">
              <td className="px-4 py-3 font-medium">{articulo.nombre}{!articulo.activo ? " (inactivo)" : ""}</td>
              <td className="px-4 py-3">{articulo.codigo}</td>
              <td className="px-4 py-3">{articulo.unidadMedida === "PARES" ? "Pares" : "Unidades"}</td>
              <td className="px-4 py-3">{articulo.seguimiento === "UNIDAD" ? "Por unidad" : "Por cantidad"}</td>
              <td className="px-4 py-3">{articulo.requiereDevolucion ? "Requiere" : "Definitiva"}</td>
              <td className="px-4 py-3">{articulo.renovacionMeses ? `Cada ${articulo.renovacionMeses} meses` : "Sin plazo"}</td>
              <td className="px-4 py-3">{articulo.variantes.map((v) => v.codigo).join(", ") || "—"}</td>
              {puedeAdministrar && (
                <td className="px-4 py-3">
                  <AccionesFila
                    editarHref={`/equipos/articulos/${articulo.id}/editar`}
                    etiquetaEditar={`Modificar artículo: ${articulo.nombre}`}
                    textoEditar="Modificar"
                  >
                    {articulo.activo && desactivar && (
                      <BotonConfirmacion
                        accion={desactivar}
                        etiqueta="Borrar"
                        titulo={`Borrar ${articulo.nombre}`}
                        descripcion="El artículo dejará de estar disponible para nuevas entregas. Las entregas anteriores conservan su nombre y condiciones."
                        etiquetaConfirmar="Sí, borrar"
                        camposOcultos={{ articulo: String(articulo.id) }}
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
