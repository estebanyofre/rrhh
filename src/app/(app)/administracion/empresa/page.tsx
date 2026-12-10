import type { Metadata } from "next";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioEmpresa } from "@/components/organizacion/FormularioEmpresa";
import { PanelLogoEmpresa } from "@/components/organizacion/PanelLogoEmpresa";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { crearContenedor } from "@/lib/container";
import { guardarEmpresa, guardarLogo, quitarLogo } from "./acciones";

export const metadata: Metadata = { title: "Empresa" };

/** UC-40: configura los datos comerciales y el logo de la única empresa. */
export default async function EmpresaPage() {
  const { sesion, organizacion } = crearContenedor();
  const usuario = await sesion.actual();
  if (!usuario?.permisos.has("organizacion:administrar")) return <SinPermiso />;

  const empresa = await organizacion.consultarEmpresa(usuario);
  const logoUrl = empresa?.logoPath ? await organizacion.firmarLogo(empresa.logoPath) : null;

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <EncabezadoListado
        titulo="Empresa"
        descripcion={empresa
          ? "Los datos identifican a la empresa en el sistema. Se aplican a los legajos nuevos sin cambiar la historia ya guardada."
          : "Cargá los datos de la empresa para empezar: sin ellos no se pueden crear legajos, unidades ni categorías."}
      />
      <FormularioEmpresa accion={guardarEmpresa} empresa={empresa} />
      <PanelLogoEmpresa logoUrl={logoUrl} accionSubir={guardarLogo} accionQuitar={quitarLogo} />
    </section>
  );
}
