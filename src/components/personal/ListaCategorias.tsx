import Link from "next/link";
import { Tag } from "lucide-react";
import type { CategoriaResumen } from "@/application/personal/ListarCategorias";
import { AccionesFila } from "@/components/ui/acciones-fila";
import { BotonConfirmacion } from "@/components/ui/boton-confirmacion";

const pesos = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });

interface Props {
  readonly categorias: readonly CategoriaResumen[];
  readonly desactivar?: (estado: { error?: string }, form: FormData) => Promise<{ error?: string }>;
}

export function ListaCategorias({ categorias, desactivar }: Props) {
  if (categorias.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-surface p-10 text-center shadow-card">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-surface-2 text-text-3">
          <Tag size={24} aria-hidden="true" />
        </span>
        <h2 className="mt-4 text-[15px] font-semibold text-text">Todavía no hay categorías</h2>
        <p className="mt-1 text-sm text-text-2">Cuando se cree la primera, va a aparecer en esta lista.</p>
      </div>
    );
  }

  return (
    <ul aria-label="Categorías registradas" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {categorias.map(({ id, codigo, nombre, modalidad, importe, vigenteDesde, activa }) => (
        <li key={id} className="space-y-3 rounded-lg border border-border bg-surface p-5 shadow-card">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium uppercase tracking-wide text-text-3 tnum">{codigo}</p>
              <h2 className="text-lg font-semibold text-text">{nombre}</h2>
            </div>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${activa ? "bg-mint text-green" : "bg-surface-3 text-text-3"}`}>
              {activa ? "Activa" : "Inactiva"}
            </span>
          </div>
          <p className="text-sm text-text-2">{modalidad === "HORARIA" ? "Por hora" : "Mensual"}</p>
          <p className="text-2xl font-semibold text-text tnum">
            {importe === null ? "Sin precio" : pesos.format(Number(importe))}
          </p>
          {vigenteDesde && (
            <p className="text-sm text-text-2">
              Vigencia desde <time dateTime={vigenteDesde}>{vigenteDesde.split("-").reverse().join("/")}</time>
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
            <Link href={`/personal/categorias/${id}`} className="inline-flex min-h-9 items-center text-sm text-purple underline">
              Ver historial
            </Link>
            <AccionesFila editarHref={`/personal/categorias/${id}/editar`} etiquetaEditar={`Editar categoría: ${nombre}`}>
              {activa && desactivar && (
                <BotonConfirmacion
                  accion={desactivar}
                  etiqueta="Desactivar"
                  titulo={`Desactivar ${nombre}`}
                  descripcion="La categoría dejará de estar disponible para nuevas asignaciones. Su historial de precios y sus empleados se conservan."
                  etiquetaConfirmar="Sí, desactivar"
                  camposOcultos={{ categoria: String(id) }}
                  icono="anular"
                />
              )}
            </AccionesFila>
          </div>
        </li>
      ))}
    </ul>
  );
}
