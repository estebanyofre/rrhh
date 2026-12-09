import { SinPermiso } from "@/components/acceso/SinPermiso";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { ListaConceptos } from "@/components/liquidacion/ListaConceptos";
import { crearContenedor } from "@/lib/container";
import { cargarTasa } from "./acciones";

export const metadata = { title: "Conceptos y tasas" };

export default async function ConceptosPage() {
  const { sesion, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("conceptos:administrar")) return <SinPermiso />;
  const conceptos = await liquidacion.consultarConceptos(actor);

  return (
    <section className="mx-auto w-full max-w-5xl space-y-6">
      <EncabezadoListado
        titulo="Conceptos y tasas"
        descripcion="Aportes y contribuciones: el sistema no trae tasas, las carga Finanzas."
      />
      <ListaConceptos conceptos={conceptos} accion={cargarTasa} />
    </section>
  );
}
