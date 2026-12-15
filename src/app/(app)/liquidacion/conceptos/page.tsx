import Link from "next/link";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { Button } from "@/components/ui/button";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { DetalleConceptoConfigurable } from "@/components/liquidacion/DetalleConceptoConfigurable";
import { FormularioConcepto } from "@/components/liquidacion/FormularioConcepto";
import { FormularioPresentismo } from "@/components/liquidacion/FormularioPresentismo";
import { FormularioTasa } from "@/components/liquidacion/FormularioTasa";
import { PorcentajesDiasEspeciales } from "@/components/liquidacion/PorcentajesDiasEspeciales";
import { ListaConceptos, type FiltrosConceptos } from "@/components/liquidacion/ListaConceptos";
import { crearContenedor } from "@/lib/container";
import {
  asignarConcepto, cargarTasa, cargarVigenciaEtapa, guardarConcepto, guardarPorcentajeDiaEspecial, guardarPresentismo,
} from "./acciones";

export const metadata = { title: "Conceptos y tasas" };

const RUTA = "/liquidacion/conceptos";
/** La tasa viene en milésimas de punto porcentual (11 % es 11000). */
const porcentaje = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 3 });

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

  const [opciones, presentismos, porcentajesDiasEspeciales] = await Promise.all([
    personal.filtrosEmpleados(actor),
    liquidacion.consultarPresentismos(actor),
    actor.empresaId !== null
      ? liquidacion.consultarPorcentajesDiasEspeciales(actor, actor.empresaId)
      : Promise.resolve([]),
  ]);
  const fechaCorta = (valor: string) => valor.split("-").reverse().join("/");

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

      <section aria-labelledby="titulo-presentismo" className="space-y-4">
        <div className="space-y-1">
          <h2 id="titulo-presentismo" className="text-xl font-semibold">Presentismo por categoría</h2>
          <p className="text-sm text-text-2">
            Monto fijo o porcentaje sobre el salario básico o el bruto, por categoría y vigencia. En el borrador,
            RRHH aplica o descarta cada propuesta; la pendiente bloquea el envío.
          </p>
        </div>
        <FormularioPresentismo categorias={opciones.categorias} accion={guardarPresentismo} />
        {presentismos.length > 0 && (
          <ul aria-label="Configuraciones de presentismo" className="divide-y rounded-lg border border-border bg-surface shadow-card">
            {presentismos.map((config) => (
              <li key={config.id} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
                <span className="font-medium text-text">
                  {config.categoriaNombre} · {config.activo ? "Vigente" : "Histórica"}
                </span>
                <span className="text-text-2">
                  {config.forma === "FIJO" && config.montoCentavos !== null
                    ? `Monto fijo: ${(config.montoCentavos / 100).toLocaleString("es-AR")}`
                    : `Porcentaje: ${porcentaje.format((config.tasa ?? 0) / 1000)} %`}
                  {" · "}
                  {config.base === "SALARIO_BASICO" ? "Salario básico" : "Bruto sin faltas"}
                  {" · "}
                  {config.criterio !== "CONFIRMADO"
                    ? "Criterio anterior"
                    : config.efecto === "PRORRATEO"
                      ? `Prorrateo por ${config.prorrateoPor === "HORAS" ? "horas" : "días"}`
                      : "Pérdida total"}
                  {" · desde "}
                  {fechaCorta(config.vigenteDesde)}
                  {config.vigenteHasta === null ? "" : ` al ${fechaCorta(config.vigenteHasta)}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="titulo-porcentajes-dias-especiales" id="porcentajes-dias-especiales"
        className="scroll-mt-6 space-y-4">
        <div className="space-y-1">
          <h2 id="titulo-porcentajes-dias-especiales" className="text-xl font-semibold">
            Porcentajes de pago de feriados y días no laborables
          </h2>
          <p className="text-sm text-text-2">
            Porcentaje por caso y vigencia con el que la planilla calcula el pago de cada día
            especial al generarla: el adicional del feriado trabajado y, en modalidad horaria,
            las horas programadas del día no trabajado.
          </p>
        </div>
        <PorcentajesDiasEspeciales porcentajes={porcentajesDiasEspeciales}
          accion={guardarPorcentajeDiaEspecial} />
      </section>
    </section>
  );
}
