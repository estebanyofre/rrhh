import Link from "next/link";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { Button } from "@/components/ui/button";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { DetalleConceptoConfigurable } from "@/components/liquidacion/DetalleConceptoConfigurable";
import { FormularioConcepto } from "@/components/liquidacion/FormularioConcepto";
import { FormularioTasa } from "@/components/liquidacion/FormularioTasa";
import { ListaConceptos, type FiltrosConceptos } from "@/components/liquidacion/ListaConceptos";
import { crearContenedor } from "@/lib/container";
import { asignarConcepto, cargarTasa, cargarVigenciaEtapa, guardarConcepto } from "./acciones";

export const metadata = { title: "Conceptos y tasas" };

const RUTA = "/liquidacion/conceptos";

/** UC-28 · M4.1: listado con filtros, detalle con vigencias y alta guiada. */
export default async function ConceptosPage({ searchParams }: Pick<PageProps<"/liquidacion/conceptos">, "searchParams">) {
  const { sesion, liquidacion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("conceptos:administrar")) return <SinPermiso />;

  const parametros = await searchParams;
  const texto = (clave: string) => {
    const valor = parametros[clave];
    return typeof valor === "string" ? valor.trim() : "";
  };
  const filtros: FiltrosConceptos = {
    q: texto("q"), tipo: texto("tipo"), etapa: texto("etapa"), estado: texto("estado"),
  };
  const vista = texto("vista");
  const detalleId = Number(texto("id"));
  const conceptos = await liquidacion.consultarConceptos(actor);

  if (vista === "nueva") {
    return (
      <section className="mx-auto w-full max-w-5xl space-y-6">
        <EncabezadoListado
          titulo="Nuevo concepto"
          descripcion="Código único, tipo con sentido (suma o resta), alcance por empleado o por categoría, y la primera vigencia con etapa, base, forma y orden."
        />
        <FormularioConcepto accion={guardarConcepto} />
        <Link href={RUTA} className="inline-flex min-h-11 items-center text-sm font-medium underline">
          Volver al listado
        </Link>
      </section>
    );
  }

  if (vista === "detalle" && Number.isSafeInteger(detalleId) && detalleId >= 1) {
    const concepto = conceptos.find((c) => c.id === detalleId);
    if (!concepto) {
      return (
        <section className="mx-auto w-full max-w-5xl space-y-6">
          <EncabezadoListado titulo="Concepto no encontrado" descripcion="Volvé al listado y elegí otro." />
          <Link href={RUTA} className="inline-flex min-h-11 items-center text-sm font-medium underline">Volver al listado</Link>
        </section>
      );
    }
    const configurable = concepto.tipo === "BONIFICACION" || concepto.tipo === "DESCUENTO";
    const [empleados, filtros] = await Promise.all([
      configurable ? personal.listarEmpleados(actor) : Promise.resolve([]),
      configurable ? personal.filtrosEmpleados(actor) : Promise.resolve({ unidades: [], categorias: [] }),
    ]);
    return (
      <section className="mx-auto w-full max-w-5xl space-y-6">
        <EncabezadoListado
          titulo={`${concepto.codigo} · ${concepto.nombre}`}
          descripcion={`Tipo: ${concepto.tipo.toLowerCase()} · alcance por ${concepto.alcance.toLowerCase()}.`}
        />
        {configurable ? (
          <DetalleConceptoConfigurable
            concepto={concepto}
            accionVigencia={cargarVigenciaEtapa}
            accionAsignacion={asignarConcepto}
            empleados={empleados.map((e) => ({ id: Number(e.id), nombre: `${e.apellido}, ${e.nombres}`, legajo: e.legajo }))}
            categorias={filtros.categorias}
          />
        ) : (
          <section aria-labelledby="titulo-tasa-aporte" className="space-y-3">
            <h2 id="titulo-tasa-aporte" className="text-lg font-semibold">Nueva tasa</h2>
            <p className="text-sm text-text-2">
              Los aportes y contribuciones se calculan como porcentaje sobre la parte en relación de dependencia.
            </p>
            <FormularioTasa conceptoId={concepto.id} accion={cargarTasa} />
          </section>
        )}
        <Link href={RUTA} className="inline-flex min-h-11 items-center text-sm font-medium underline">Volver al listado</Link>
      </section>
    );
  }

  const buscar = filtros.q.toLowerCase();
  const filtrados = conceptos.filter((concepto) => {
    if (buscar && !concepto.codigo.toLowerCase().includes(buscar) &&
        !concepto.nombre.toLowerCase().includes(buscar)) return false;
    if (filtros.tipo && concepto.tipo !== filtros.tipo) return false;
    if (filtros.estado === "activo" && !concepto.activo) return false;
    if (filtros.estado === "inactivo" && concepto.activo) return false;
    if (filtros.etapa) {
      const etapa = concepto.valores.find((v) => v.vigenteHasta === null)?.etapa ?? null;
      if (etapa !== filtros.etapa) return false;
    }
    return true;
  });

  return (
    <section className="mx-auto w-full max-w-6xl space-y-6">
      <EncabezadoListado
        titulo="Conceptos y tasas"
        descripcion="Aportes, contribuciones y conceptos por etapa (bruto o neto) con alcance por empleado o por categoría. El alta no aplica el concepto a nadie: se asigna después."
      />
      <div>
        <Link href={`${RUTA}?vista=nueva`}>
          <Button className="min-h-11">Nuevo concepto</Button>
        </Link>
      </div>
      <ListaConceptos conceptos={filtrados} filtros={filtros}
        rutaDetalle={(id) => `${RUTA}?vista=detalle&id=${id}`} />
    </section>
  );
}
