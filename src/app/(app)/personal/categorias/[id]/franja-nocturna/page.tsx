import Link from "next/link";
import { notFound } from "next/navigation";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioFranjaNocturnaCategoria } from "@/components/personal/FormularioFranjaNocturnaCategoria";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import { guardarFranjaNocturnaCategoria } from "./acciones";

export const metadata = { title: "Franja nocturna de la categoría" };
const fechaLocal = (fecha: string) => fecha.split("-").reverse().join("/");
/** Minutos desde las 00:00 a `HH:MM`; 1440 se muestra como 24:00. */
const horaLocal = (minutos: number) =>
  `${String(Math.floor(minutos / 60)).padStart(2, "0")}:${String(minutos % 60).padStart(2, "0")}`;

/**
 * TK-68 · UC-77 · RN-LIQ-49: pantalla propia de la franja nocturna de una
 * categoría, separada del historial de precios. Sin configuración cargada
 * rige la franja legal de 21:00 a 06:00; una configuración puede extenderla
 * en sentido más favorable, pero nunca reducirla.
 */
export default async function FranjaNocturnaCategoriaPage({
  params,
}: PageProps<"/personal/categorias/[id]/franja-nocturna">) {
  const { sesion, personal } = crearContenedor();
  const usuario = await sesion.actual();
  if (!usuario?.permisos.has("categorias:administrar")) return <SinPermiso />;
  const { id: valor } = await params;
  const id = Number(valor);
  if (!/^[1-9]\d*$/.test(valor) || !Number.isSafeInteger(id)) notFound();
  const categoriaId = idDe<"Categoria">(id);
  const [categoria, historial] = await Promise.all([
    personal.consultarHistorialCategoria(usuario, categoriaId),
    personal.consultarFranjaNocturnaCategoria(usuario, categoriaId),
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
          Franja nocturna por vigencia: por defecto rige la legal de 21:00 a 06:00; se la puede
          extender en sentido más favorable, pero no reducirla.
        </p>
      </header>
      <section aria-labelledby="titulo-historial-franja-nocturna" className="space-y-4">
        <h2 id="titulo-historial-franja-nocturna" className="text-xl font-semibold">
          Historial de franja nocturna
        </h2>
        {historial.length === 0 ? (
          <p>No hay configuraciones de franja nocturna registradas. Rige la franja legal de 21:00 a 06:00.</p>
        ) : (
          <ol className="space-y-4 border-l-2 border-lavender pl-5">
            {historial.map((configuracion) => (
              <li key={configuracion.id} className="space-y-1 rounded-lg border bg-surface p-4">
                <p className="text-base font-semibold">
                  {horaLocal(configuracion.desdeMinutos)} a {horaLocal(configuracion.hastaMinutos)}
                </p>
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
      <FormularioFranjaNocturnaCategoria
        accion={guardarFranjaNocturnaCategoria.bind(null, id)}
        cancelarHref={`/personal/categorias/${id}`}
      />
    </section>
  );
}
