import { SinPermiso } from "@/components/acceso/SinPermiso";
import Link from "next/link";
import { FormularioCategoria } from "@/components/personal/FormularioCategoria";
import { crearContenedor } from "@/lib/container";
import { guardarCategoria } from "./acciones";

export const metadata = { title: "Categorías" };
const pesos = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });

export default async function CategoriasPage() {
  const { sesion, personal } = crearContenedor();
  const usuario = await sesion.actual();
  if (!usuario?.permisos.has("categorias:administrar")) return <SinPermiso />;
  const categorias = await personal.listarCategorias(usuario);

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <h1 className="text-[28px] font-semibold">Categorías</h1>
      {!categorias.length ? <p className="rounded-lg border bg-surface p-5">Todavía no hay categorías.</p> : (
        <ul aria-label="Categorías registradas" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {categorias.map(({ id, codigo, nombre, modalidad, importe, vigenteDesde, activa }) => (
            <li key={id} className="space-y-2 rounded-lg border bg-surface p-5 shadow-card">
              <p className="text-xs font-medium text-text-3">{codigo}</p>
              <h2 className="text-lg font-semibold">{nombre}</h2>
              <p className="text-sm text-text-2">{modalidad === "HORARIA" ? "Por hora" : "Mensual"} · {activa ? "Activa" : "Inactiva"}</p>
              <p className="text-2xl font-semibold tnum">{importe === null ? "Sin precio" : pesos.format(Number(importe))}</p>
              {vigenteDesde && <p className="text-sm text-text-2">Vigencia desde <time dateTime={vigenteDesde}>{vigenteDesde.split("-").reverse().join("/")}</time></p>}
              <Link href={`/personal/categorias/${id}`} className="inline-flex min-h-11 items-center text-sm text-purple underline">
                Ver historial de {nombre}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <FormularioCategoria accion={guardarCategoria} />
    </section>
  );
}
