import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioCatalogo } from "@/components/disciplina/FormularioCatalogo";
import { crearContenedor } from "@/lib/container";
import { guardarCatalogo } from "./acciones";

export const metadata = { title: "Configuración de disciplina" };

export default async function ConfiguracionDisciplina() {
  const { sesion, disciplina } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("disciplina:administrar")) return <SinPermiso />;
  const catalogos = await disciplina.consultarCatalogos(actor);
  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <h1 className="text-[28px] font-semibold">Configuración de disciplina</h1>
      {!catalogos ? <p>No hay un catálogo disponible para la empresa.</p> : (
        <>
          <section className="space-y-3">
            <h2 className="text-xl font-semibold">Tipos de falta</h2>
            {catalogos.faltas.map((fila) => (
              <FormularioCatalogo key={`falta-${fila.id}`} tipo="falta" datos={fila} accion={guardarCatalogo.bind(null, "falta", fila.id)} />
            ))}
          </section>
          <section className="space-y-3">
            <h2 className="text-xl font-semibold">Niveles de sanción</h2>
            {catalogos.niveles.map((fila) => (
              <FormularioCatalogo key={`nivel-${fila.id}`} tipo="nivel" datos={fila} accion={guardarCatalogo.bind(null, "nivel", fila.id)} />
            ))}
          </section>
        </>
      )}
    </section>
  );
}
