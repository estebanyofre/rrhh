import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioCatalogo } from "@/components/disciplina/FormularioCatalogo";
import { Input } from "@/components/ui/input";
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
              <FormularioCatalogo key={JSON.stringify(fila)} codigo={fila.codigo} accion={guardarCatalogo.bind(null, "falta", fila.id)}>
                <CamposComunes nombre={fila.nombre} activo={fila.activo} />
                <label className="block"><input type="checkbox" name="descuenta" defaultChecked={fila.descuenta} /> Descuenta sueldo</label>
                <label className="block"><input type="checkbox" name="certificado" defaultChecked={fila.certificado} /> Exige certificado</label>
              </FormularioCatalogo>
            ))}
          </section>
          <section className="space-y-3">
            <h2 className="text-xl font-semibold">Niveles de sanción</h2>
            {catalogos.niveles.map((fila) => (
              <FormularioCatalogo key={JSON.stringify(fila)} codigo={fila.codigo} accion={guardarCatalogo.bind(null, "nivel", fila.id)}>
                <CamposComunes nombre={fila.nombre} activo={fila.activo} />
                <label className="block">Peso de riesgo <Input type="number" name="peso" min={1} max={32767} required defaultValue={fila.peso} /></label>
                <label className="block">Vigencia en meses <Input type="number" name="meses" min={1} max={32767} required defaultValue={fila.meses} /></label>
              </FormularioCatalogo>
            ))}
          </section>
        </>
      )}
    </section>
  );
}

function CamposComunes({ nombre, activo }: { nombre: string; activo: boolean }) {
  return (
    <>
      <label className="block">Nombre <Input name="nombre" defaultValue={nombre} required /></label>
      <label className="block"><input type="checkbox" name="activo" defaultChecked={activo} /> Activo</label>
    </>
  );
}
