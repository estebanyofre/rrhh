import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioEscala } from "@/components/vacaciones/FormularioEscala";
import { crearContenedor } from "@/lib/container";
import { guardarEscala } from "./acciones";

export const metadata = { title: "Escala de antigüedad" };

export default async function ConfiguracionVacacionesPage() {
  const { sesion, vacaciones } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("vacaciones:administrar")) return <SinPermiso />;
  const configuracion = await vacaciones.consultarEscala(actor);
  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <h1 className="text-[28px] font-semibold">Escala de antigüedad</h1>
      {configuracion ? (
        <FormularioEscala accion={guardarEscala} inicial={configuracion.escala
          .map(({ aniosDesde, aniosHasta, dias }) => `${aniosDesde},${aniosHasta ?? ""},${dias}`).join("\n")} />
      ) : <p>No hay una empresa única configurada.</p>}
    </section>
  );
}
