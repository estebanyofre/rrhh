import Link from "next/link";
import { notFound } from "next/navigation";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioNuevoPrecio } from "@/components/personal/FormularioNuevoPrecio";
import { FormularioDesactivarCategoria } from "@/components/personal/FormularioDesactivarCategoria";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import { desactivarCategoria, guardarPrecio } from "./acciones";

export const metadata = { title: "Historial de precios" };
const pesos = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });
const fechaLocal = (fecha: string) => fecha.split("-").reverse().join("/");

export default async function CategoriaPage({ params }: PageProps<"/personal/categorias/[id]">) {
  const { sesion, personal } = crearContenedor();
  const usuario = await sesion.actual();
  if (!usuario?.permisos.has("categorias:administrar")) return <SinPermiso />;
  const { id: valor } = await params;
  const id = Number(valor);
  if (!/^[1-9]\d*$/.test(valor) || !Number.isSafeInteger(id)) notFound();
  const categoria = await personal.consultarHistorialCategoria(usuario, idDe<"Categoria">(id));
  if (!categoria) notFound();

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <Link href="/personal/categorias" className="text-sm text-purple underline">Volver a categorías</Link>
      <header className="space-y-2">
        <h1 className="text-[28px] font-semibold">{categoria.nombre}</h1>
        <p className="text-sm text-text-2">
          {categoria.codigo} · {categoria.modalidad === "HORARIA" ? "Por hora" : "Mensual"} · {categoria.activa ? "Activa" : "Inactiva"}
        </p>
      </header>
      <section aria-labelledby="titulo-historial" className="space-y-4">
        <h2 id="titulo-historial" className="text-xl font-semibold">Historial de precios</h2>
        {categoria.precios.length === 0 ? <p>No hay precios registrados.</p> : (
          <ol className="space-y-4 border-l-2 border-lavender pl-5">
            {categoria.precios.map((precio) => (
              <li key={precio.id} className="space-y-1 rounded-lg border bg-surface p-4">
                <p className="text-xl font-semibold tnum">{pesos.format(Number(precio.importe))}</p>
                <p className="text-sm text-text-2">
                  Desde <time dateTime={precio.vigenteDesde}>{fechaLocal(precio.vigenteDesde)}</time>
                  {precio.vigenteHasta
                    ? <> hasta <time dateTime={precio.vigenteHasta}>{fechaLocal(precio.vigenteHasta)}</time></>
                    : " · Sin fecha de fin"}
                </p>
                {precio.motivo && <p className="text-sm text-text-2">{precio.motivo}</p>}
                {precio.enUso && (
                  <p className="text-sm font-medium text-text-2">
                    <strong>Precio protegido:</strong> ya se usó en una planilla y no se puede corregir ni borrar.
                    {!precio.vigenteHasta && (
                      <> Para otro importe, <a href="#nuevo-precio" className="text-purple underline">Agregar nuevo precio</a>.</>
                    )}
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>
      {categoria.precios.some((precio) => !precio.vigenteHasta) && (
        <FormularioNuevoPrecio accion={guardarPrecio.bind(null, id)} />
      )}
      {categoria.activa && <FormularioDesactivarCategoria accion={desactivarCategoria.bind(null, id)} />}
    </section>
  );
}
