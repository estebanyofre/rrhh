import { permisosIndicadores } from "@/application/indicadores/ConsultarIndicadores";
import { leerFiltrosIndicadores } from "@/application/indicadores/FiltrosIndicadores";
import { puedeExportarIndicadores } from "@/application/indicadores/ExportarIndicadores";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { PantallaIndicadores } from "@/components/indicadores/PantallaIndicadores";
import { crearContenedor } from "@/lib/container";

export const metadata = { title: "Indicadores" };

export default async function IndicadoresPage({ searchParams }: PageProps<"/indicadores">) {
  const { sesion, indicadores } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor || !permisosIndicadores.some((permiso) => actor.permisos.has(permiso))) return <SinPermiso />;
  const parametros = await searchParams;
  const hoy = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
  const filtros = leerFiltrosIndicadores(parametros, hoy.slice(0, 7));
  const datos = await indicadores.consultar(actor, filtros);
  const bloquesExportables = datos.bloques.filter(({ id }) => puedeExportarIndicadores(actor, id)).map(({ id }) => id);
  return <PantallaIndicadores datos={datos} filtros={filtros} bloqueSolicitado={parametros.bloque}
    bloquesExportables={bloquesExportables} />;
}
