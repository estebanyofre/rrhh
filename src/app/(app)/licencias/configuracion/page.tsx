import { SinPermiso } from "@/components/acceso/SinPermiso";
import { Button } from "@/components/ui/button";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { FormularioTipoLicencia } from "@/components/licencias/FormularioTipoLicencia";
import { crearContenedor } from "@/lib/container";
import { desactivarTipoLicencia, guardarTipoLicencia } from "./acciones";

export const metadata = { title: "Configuración de licencias" };

export default async function ConfiguracionLicenciasPage() {
  const { sesion, licencias } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("licencias:administrar")) return <SinPermiso />;

  const tipos = await licencias.listarTiposLicencia(actor).catch(() => []);

  return (
    <section className="mx-auto w-full max-w-6xl space-y-6">
      <EncabezadoListado
        titulo="Tipos de licencia"
        descripcion="Catálogo de la empresa: nombre, unidad, días de referencia, remuneración y certificado exigido. El convenio aplicable puede mejorar estos mínimos."
      />

      <section aria-labelledby="titulo-tiponuevo" className="space-y-3">
        <h2 id="titulo-tiponuevo" className="text-lg font-semibold text-text">Nuevo tipo o edición por código</h2>
        <FormularioTipoLicencia accion={guardarTipoLicencia} />
      </section>

      <section aria-labelledby="titulo-catalogo" className="space-y-3">
        <h2 id="titulo-catalogo" className="text-lg font-semibold text-text">Catálogo actual</h2>
        {tipos.length === 0 ? (
          <p className="text-sm text-text-2">Todavía no hay tipos cargados.</p>
        ) : (
          <ul className="divide-y rounded-lg border border-border bg-surface shadow-card">
            {tipos.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <p className="text-sm text-text">
                  <span className="font-medium">{t.nombre}</span> <span className="text-text-2">({t.codigo})</span> ·{" "}
                  {t.dias !== null ? `${t.dias} días ${t.unidad === "HABILES" ? "hábiles" : "corridos"}` : "plazo variable"} ·{" "}
                  {t.remunerada ? "remunerada" : "sin remunerar"}
                  {t.exigeCertificado ? " · exige certificado" : ""} · {t.activa ? "activa" : "inactiva"}
                </p>
                {t.activa && (
                  <form action={desactivarTipoLicencia}>
                    <input type="hidden" name="tipoId" value={t.id} />
                    <Button type="submit" variant="outline" size="sm" className="min-h-9">Desactivar</Button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}
