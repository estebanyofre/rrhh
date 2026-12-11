import Link from "next/link";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { FormularioEscala } from "@/components/vacaciones/FormularioEscala";
import { FormularioGrupoCobertura } from "@/components/vacaciones/FormularioGrupoCobertura";
import { FormularioSaldos } from "@/components/vacaciones/FormularioSaldos";
import { ListaGruposCobertura } from "@/components/vacaciones/ListaGruposCobertura";
import { ListaSaldos } from "@/components/vacaciones/ListaSaldos";
import { crearContenedor } from "@/lib/container";
import { calcularSaldos, desactivarGrupoCobertura, guardarEscala, guardarGrupoCobertura } from "./acciones";

export const metadata = { title: "Saldos y escala" };

const RUTA = "/vacaciones/configuracion";
const PESTANIAS = [
  { id: "saldos", etiqueta: "Saldos del período" },
  { id: "escala", etiqueta: "Escala de antigüedad" },
  { id: "cobertura", etiqueta: "Cobertura de vacaciones" },
] as const;

function anioActual(): number {
  return Number(new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Argentina/Buenos_Aires",
    year: "numeric",
  }).format(new Date()));
}

export default async function ConfiguracionVacacionesPage({ searchParams }: Pick<PageProps<"/vacaciones/configuracion">, "searchParams">) {
  const { sesion, vacaciones } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("vacaciones:administrar")) return <SinPermiso />;

  const parametros = await searchParams;
  const vista = parametros.vista === "escala" || parametros.vista === "cobertura" ? parametros.vista : "saldos";
  const anio = anioActual();
  const solicitado = Number(parametros.periodo);
  const periodo = Number.isInteger(solicitado) && solicitado >= 1900 && solicitado <= 32767 ? solicitado : anio;
  const anios = [...new Set([periodo, ...Array.from({ length: 12 }, (_, indice) => anio + 1 - indice)])]
    .sort((a, b) => b - a);

  const configuracion = await vacaciones.consultarEscala(actor);
  const { personal } = crearContenedor();
  const editarId = Number(parametros.editar);
  const [saldos, grupos, empleados] = await Promise.all([
    vista === "saldos" ? vacaciones.consultarSaldos(actor, periodo) : [],
    configuracion && vista === "cobertura" ? vacaciones.consultarGruposCobertura(actor, configuracion.empresa) : [],
    configuracion && vista === "cobertura"
      ? personal.listarEmpleados(actor).then((todos) => todos.map((e) => ({
          id: Number(e.id), legajo: e.legajo, nombre: `${e.apellido}, ${e.nombres}`,
        })))
      : [],
  ]);
  const grupoEditar = Number.isInteger(editarId) && editarId >= 1
    ? grupos.find((grupo) => grupo.grupoId === editarId && grupo.activo) ?? null
    : null;

  return (
    <section className="mx-auto max-w-6xl space-y-8">
      <h1 className="text-[28px] font-semibold">Saldos y escala</h1>
      {configuracion ? (
        <>
          <nav aria-label="Configuración de vacaciones" className="flex flex-wrap gap-2">
            {PESTANIAS.map(({ id, etiqueta }) => (
              <Link key={id} href={`${RUTA}?periodo=${periodo}${id !== "saldos" ? `&vista=${id}` : ""}`}
                aria-current={vista === id ? "page" : undefined}
                className={`inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-medium ${
                  vista === id ? "bg-primary text-primary-foreground" : "border border-border bg-surface text-text hover:bg-surface-2"
                }`}>
                {etiqueta}
              </Link>
            ))}
          </nav>
          {vista === "saldos" ? (
            <section aria-labelledby="titulo-saldos" className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div className="space-y-1">
                  <h2 id="titulo-saldos" className="text-xl font-semibold">Saldos del período</h2>
                  <p className="text-sm text-text-2">Días que corresponden, usados y pendientes de cada empleado.</p>
                </div>
                <form method="get" className="flex items-end gap-2">
                  <div className="space-y-1">
                    <Label htmlFor="periodo">Período</Label>
                    <select id="periodo" name="periodo" defaultValue={String(periodo)}
                      className="min-h-11 rounded-sm border border-border-control bg-surface px-3 text-sm">
                      {anios.map((anio) => <option key={anio} value={anio}>{anio}</option>)}
                    </select>
                  </div>
                  <Button type="submit" variant="outline" className="min-h-11">Ver período</Button>
                </form>
              </div>
              <FormularioSaldos periodo={periodo} accion={calcularSaldos} />
              <ListaSaldos saldos={saldos} periodo={periodo} />
            </section>
          ) : vista === "cobertura" ? (
            <section aria-labelledby="titulo-cobertura" className="space-y-4">
              <div className="space-y-1">
                <h2 id="titulo-cobertura" className="text-xl font-semibold">Cobertura de vacaciones</h2>
                <p className="text-sm text-text-2">
                  Grupos armados a mano con la cantidad mínima de integrantes que tienen que seguir con jornada
                  cada día. Al pedir o aprobar vacaciones, el sistema advierte si la cobertura queda por debajo:
                  solo advierte, nunca bloquea.
                </p>
              </div>
              <FormularioGrupoCobertura
                empleados={empleados}
                accion={guardarGrupoCobertura}
                inicial={grupoEditar ? {
                  grupoId: grupoEditar.grupoId,
                  nombre: grupoEditar.nombre,
                  minimo: grupoEditar.minimo,
                  integrantes: grupoEditar.integrantes.map((i) => i.empleadoId),
                } : null}
              />
              <ListaGruposCobertura grupos={grupos}
                rutaEditar={(grupoId) => `${RUTA}?periodo=${periodo}&vista=cobertura&editar=${grupoId}`}
                desactivar={desactivarGrupoCobertura} />
            </section>
          ) : (
            <section aria-labelledby="titulo-escala" className="space-y-4">
              <div className="space-y-1">
                <h2 id="titulo-escala" className="text-xl font-semibold">Escala de antigüedad</h2>
                <p className="text-sm text-text-2">Días corridos de vacaciones por un período completo, según los años cumplidos al 31 de diciembre.</p>
              </div>
              <FormularioEscala accion={guardarEscala} inicial={configuracion.escala} />
            </section>
          )}
        </>
      ) : <p>No hay una empresa única configurada.</p>}
    </section>
  );
}
