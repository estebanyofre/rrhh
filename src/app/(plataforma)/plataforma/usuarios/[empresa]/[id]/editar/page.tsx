import Link from "next/link";
import { notFound } from "next/navigation";
import { FormularioMembresiaPlataforma } from "@/components/acceso/FormularioMembresiaPlataforma";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { empresaId as aEmpresaId, esUuid } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import { guardarMembresia } from "../../../acciones";

export const metadata = { title: "Editar usuario de plataforma" };
export const dynamic = "force-dynamic";

/** UC-62/UC-63 (TK-43): pantalla propia de una membresía, solo super admin. */
export default async function EditarMembresiaPlataformaPage({
  params,
}: {
  params: Promise<{ empresa: string; id: string }>;
}) {
  const { empresa, id } = await params;
  if (!/^[1-9]\d*$/.test(empresa) || !Number.isSafeInteger(Number(empresa)) || !esUuid(id)) notFound();

  const contenedor = crearContenedor();
  const usuario = await contenedor.sesion.actual();
  if (!usuario?.esSuperAdmin) return null;

  const empresaId = aEmpresaId(Number(empresa));
  const [filas, unidades] = await Promise.all([
    contenedor.plataforma.listarUsuarios(usuario, empresaId),
    contenedor.plataforma.listarUnidadesEmpresa(usuario, empresaId),
  ]);
  const fila = filas.find((candidata) => candidata.id === id);
  if (!fila) notFound();

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <Link href="/plataforma/usuarios" className="text-sm text-purple underline">Volver a usuarios de plataforma</Link>
      <EncabezadoListado
        titulo="Editar usuario"
        descripcion={`${fila.nombre} · ${fila.email} en ${fila.empresaNombre}. El correo no se modifica; el estado se cambia desde el listado.`}
      />
      <FormularioMembresiaPlataforma
        usuario={fila}
        unidades={unidades}
        asignadas={fila.unidadesIds}
        accion={guardarMembresia}
      />
    </section>
  );
}
