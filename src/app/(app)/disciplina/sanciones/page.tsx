import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioRegistroSancion } from "@/components/disciplina/FormularioRegistroSancion";
import { FormularioAnularSancion } from "@/components/disciplina/FormularioAnularSancion";
import { crearContenedor } from "@/lib/container";
import { anularSancion, guardarSancion } from "./acciones";

export const metadata = { title: "Sanciones" };

export default async function SancionesPage() {
  const { sesion, disciplina } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("disciplina:leer")) return <SinPermiso />;
  const { empleados, niveles, sanciones } = await disciplina.consultarSanciones(actor);
  const puedeAnular = actor.perfil === "RRHH" && actor.permisos.has("sanciones:anular");
  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <h1 className="text-[28px] font-semibold">Sanciones</h1>
      {actor.permisos.has("sanciones:registrar") && (empleados.length && niveles.length
        ? <FormularioRegistroSancion empleados={empleados} niveles={niveles} accion={guardarSancion} />
        : <p>No hay legajos o niveles disponibles para registrar.</p>)}
      <section className="space-y-3" aria-labelledby="listado-sanciones">
        <h2 id="listado-sanciones" className="text-xl font-semibold">Sanciones registradas</h2>
        {sanciones.length ? (
          <ul className="space-y-3">
            {sanciones.map((fila) => (
              <li key={fila.id} className="space-y-1 rounded-lg border bg-surface p-4">
                <h3 className="font-semibold">{fila.titulo}</h3>
                <p>{fila.empleado} · {fila.nivel} · <span className="capitalize">{fila.estado.toLowerCase()}</span></p>
                <p>Aplicación: <Fecha valor={fila.aplicacion} /> · Vencimiento: <Fecha valor={fila.vencimiento} /></p>
                {puedeAnular && fila.estado !== "ANULADA" && <FormularioAnularSancion accion={anularSancion.bind(null, fila.id)} />}
              </li>
            ))}
          </ul>
        ) : <p>No hay sanciones visibles.</p>}
      </section>
    </section>
  );
}

function Fecha({ valor }: { valor: string }) {
  return <time dateTime={valor}>{valor.split("-").reverse().join("/")}</time>;
}
