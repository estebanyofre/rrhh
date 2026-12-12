import Link from "next/link";
import { notFound } from "next/navigation";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioNuevoPrecio } from "@/components/personal/FormularioNuevoPrecio";
import { FormularioDesactivarCategoria } from "@/components/personal/FormularioDesactivarCategoria";
import { FormularioPresentismo } from "@/components/liquidacion/FormularioPresentismo";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import { desactivarCategoria, guardarPrecio, guardarPresentismoCategoria } from "./acciones";

export const metadata = { title: "Historial de precios" };
const pesos = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" });
const fechaLocal = (fecha: string) => fecha.split("-").reverse().join("/");

export default async function CategoriaPage({ params }: PageProps<"/personal/categorias/[id]">) {
  const { sesion, personal, liquidacion } = crearContenedor();
  const usuario = await sesion.actual();
  // TK-67: Finanzas conserva el acceso al presentismo por
  // `conceptos:administrar` sin gestionar precios; los precios y el enlace a
  // horas extra siguen exigiendo `categorias:administrar`.
  const puedePrecios = Boolean(usuario?.permisos.has("categorias:administrar"));
  const puedePresentismo = Boolean(usuario?.permisos.has("conceptos:administrar"));
  if (!usuario || (!puedePrecios && !puedePresentismo)) return <SinPermiso />;
  const { id: valor } = await params;
  const id = Number(valor);
  if (!/^[1-9]\d*$/.test(valor) || !Number.isSafeInteger(id)) notFound();
  const categoria = puedePrecios
    ? await personal.consultarHistorialCategoria(usuario, idDe<"Categoria">(id))
    : null;
  if (puedePrecios && !categoria) notFound();
  const presentismos = puedePresentismo
    ? (await liquidacion.consultarPresentismos(usuario)).filter((config) => config.categoriaId === id)
    : [];
  const nombre = categoria?.nombre ?? presentismos[0]?.categoriaNombre ?? `Categoría ${id}`;
  const modalidad = categoria?.modalidad ?? presentismos[0]?.modalidad ?? null;
  const efectoDe = (config: (typeof presentismos)[number]) =>
    config.criterio !== "CONFIRMADO"
      ? "Criterio anterior"
      : config.efecto === "PRORRATEO"
        ? `Prorrateo por ${config.prorrateoPor === "HORAS" ? "horas" : "días"}`
        : "Pérdida total";

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <Link href="/personal/categorias" className="text-sm text-purple underline">Volver a categorías</Link>
      <header className="space-y-2">
        <h1 className="text-[28px] font-semibold">{nombre}</h1>
        <p className="text-sm text-text-2">
          {categoria
            ? <>{categoria.codigo} · {categoria.modalidad === "HORARIA" ? "Por hora" : "Mensual"} · {categoria.activa ? "Activa" : "Inactiva"}</>
            : modalidad ? (modalidad === "HORARIA" ? "Por hora" : "Mensual") : null}
        </p>
        {puedePrecios && (
          <p className="flex flex-wrap gap-x-4 gap-y-1">
            <Link href={`/personal/categorias/${id}/horas-extra`} className="text-sm text-purple underline">
              Horas extra
            </Link>
            <Link href={`/personal/categorias/${id}/franja-nocturna`} className="text-sm text-purple underline">
              Franja nocturna
            </Link>
          </p>
        )}
      </header>
      {puedePrecios && categoria && (
        <>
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
        </>
      )}
      {puedePresentismo && (
        <section aria-labelledby="titulo-presentismo" className="space-y-4">
          <div className="space-y-1">
            <h2 id="titulo-presentismo" className="text-xl font-semibold">Presentismo</h2>
            <p className="text-sm text-text-2">
              Monto fijo o porcentaje por vigencia, con el efecto ante faltas injustificadas. Las
              configuraciones anteriores conservan su criterio hasta cargar una vigencia nueva.
            </p>
          </div>
          {presentismos.length > 0 && (
            <ul aria-label="Configuraciones de presentismo" className="divide-y rounded-lg border border-border bg-surface shadow-card">
              {presentismos.map((config) => (
                <li key={config.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
                  <span className="font-medium text-text">
                    {config.activo ? "Vigente" : "Histórica"} · {efectoDe(config)}
                  </span>
                  <span className="text-text-2">
                    {config.forma === "FIJO" && config.montoCentavos !== null
                      ? `Monto fijo: ${pesos.format(config.montoCentavos / 100)}`
                      : `Porcentaje: ${(config.tasa ?? 0) / 1000} %`}
                    {" · "}
                    {config.base === "SALARIO_BASICO" ? "Salario básico" : "Bruto sin faltas"}
                    {" · desde "}
                    {fechaLocal(config.vigenteDesde)}
                    {config.vigenteHasta === null ? "" : ` al ${fechaLocal(config.vigenteHasta)}`}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <FormularioPresentismo
            categoriaFija={{ id: String(id), nombre }}
            accion={guardarPresentismoCategoria.bind(null, id)} />
        </section>
      )}
    </section>
  );
}
