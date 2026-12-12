import Link from "next/link";
import { notFound } from "next/navigation";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioHorasExtraCategoria } from "@/components/personal/FormularioHorasExtraCategoria";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import { guardarHorasExtraCategoria } from "./acciones";

export const metadata = { title: "Horas extra de la categoría" };
const fechaLocal = (fecha: string) => fecha.split("-").reverse().join("/");

/**
 * TK-67: pantalla propia de las horas extra de una categoría, separada del
 * historial de precios. El enlace desde el detalle de la categoría lo
 * integra el coordinador del ticket: esta ruta no depende de ese cambio.
 */
export default async function HorasExtraCategoriaPage({
  params,
}: PageProps<"/personal/categorias/[id]/horas-extra">) {
  const { sesion, personal } = crearContenedor();
  const usuario = await sesion.actual();
  if (!usuario?.permisos.has("categorias:administrar")) return <SinPermiso />;
  const { id: valor } = await params;
  const id = Number(valor);
  if (!/^[1-9]\d*$/.test(valor) || !Number.isSafeInteger(id)) notFound();
  const categoriaId = idDe<"Categoria">(id);
  const [categoria, historial] = await Promise.all([
    personal.consultarHistorialCategoria(usuario, categoriaId),
    personal.consultarHorasExtraCategoria(usuario, categoriaId),
  ]);
  if (!categoria) notFound();

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <Link href={`/personal/categorias/${id}`} className="text-sm text-purple underline">
        Volver a la categoría
      </Link>
      <header className="space-y-2">
        <h1 className="text-[28px] font-semibold">{categoria.nombre}</h1>
        <p className="text-sm text-text-2">
          {categoria.codigo} · {categoria.modalidad === "HORARIA" ? "Por hora" : "Mensual"} · {categoria.activa ? "Activa" : "Inactiva"}
        </p>
        <p className="text-sm text-text-2">
          Configuración de horas extra: un criterio por vigencia, diario o mensual, con su umbral en minutos.
          {categoria.modalidad === "MENSUAL" &&
            " El divisor es propio de esta categoría e independiente del umbral."}
        </p>
      </header>
      <section aria-labelledby="titulo-historial-horas-extra" className="space-y-4">
        <h2 id="titulo-historial-horas-extra" className="text-xl font-semibold">
          Historial de horas extra
        </h2>
        {historial.length === 0 ? (
          <p>No hay configuraciones de horas extra registradas.</p>
        ) : (
          <ol className="space-y-4 border-l-2 border-lavender pl-5">
            {historial.map((configuracion) => (
              <li key={configuracion.id} className="space-y-1 rounded-lg border bg-surface p-4">
                <p className="text-base font-semibold">
                  {configuracion.alcance === "MENSUAL" ? "Mensual" : "Diario"} · {configuracion.umbralMinutos} minutos
                </p>
                {configuracion.divisorHoras !== null && (
                  <p className="text-sm text-text-2">Divisor: {configuracion.divisorHoras}</p>
                )}
                <p className="text-sm text-text-2">
                  Desde <time dateTime={configuracion.vigenteDesde}>{fechaLocal(configuracion.vigenteDesde)}</time>
                  {configuracion.vigenteHasta
                    ? <> hasta <time dateTime={configuracion.vigenteHasta}>{fechaLocal(configuracion.vigenteHasta)}</time></>
                    : " · Sin fecha de fin"}
                </p>
                {configuracion.motivo && <p className="text-sm text-text-2">{configuracion.motivo}</p>}
              </li>
            ))}
          </ol>
        )}
      </section>
      <FormularioHorasExtraCategoria
        accion={guardarHorasExtraCategoria.bind(null, id)}
        modalidadCategoria={categoria.modalidad}
        cancelarHref={`/personal/categorias/${id}`}
      />
    </section>
  );
}
