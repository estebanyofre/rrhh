import type { Metadata } from "next";
import Link from "next/link";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { SesionRequerida } from "@/components/acceso/SesionRequerida";
import { FormularioEstablecimiento } from "@/components/organizacion/FormularioEstablecimiento";
import { crearContenedor } from "@/lib/container";
import { guardarEstablecimiento } from "../acciones";

export const metadata: Metadata = { title: "Nuevo establecimiento" };

export const dynamic = "force-dynamic";

/** TK-70 · UC-83: alta de establecimiento (RN-LAB-04). */
export default async function NuevoEstablecimientoPage() {
  const { sesion } = crearContenedor();
  const usuario = await sesion.actual();
  if (!usuario) return <SesionRequerida />;
  if (!usuario.permisos.has("personal:escribir")) return <SinPermiso />;

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <Link href="/administracion/establecimientos" className="inline-flex min-h-11 items-center text-sm text-purple underline">
        Volver a establecimientos
      </Link>
      <header className="space-y-1">
        <h1 id="titulo-establecimiento" className="text-[28px] font-semibold">Nuevo establecimiento</h1>
        <p className="text-sm text-text-2">El código es único dentro de la empresa. La jurisdicción la valida RRHH.</p>
      </header>
      <FormularioEstablecimiento accion={guardarEstablecimiento} />
    </div>
  );
}
