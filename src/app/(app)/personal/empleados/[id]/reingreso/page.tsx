import Link from "next/link";
import { notFound } from "next/navigation";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { Button } from "@/components/ui/button";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { DatePicker } from "@/components/ui/DatePicker";
import { Label } from "@/components/ui/label";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import { guardarReingreso } from "./acciones";

export const metadata = { title: "Reingreso del legajo" };

const selectClase = "min-h-11 w-full rounded-sm border border-border-control bg-surface px-3 text-sm";

/** TK-77 · UC-97: reactivar un legajo egresado (sin nuevo período de prueba). */
export default async function ReingresoPage({ params }: { params: Promise<{ id: string }> }) {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("personal:escribir") || !actor.permisos.has("personal:leer")) return <SinPermiso />;
  const { id: valor } = await params;
  const id = Number(valor);
  if (!/^[1-9]\d*$/.test(valor) || !Number.isSafeInteger(id)) notFound();
  const legajo = await personal.consultarLegajo(actor, idDe<"Empleado">(id));
  if (!legajo || !legajo.fechaEgreso) notFound();
  const opciones = await personal.opcionesAltaEmpleado(actor);

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <Link href={`/personal/empleados/${id}`} className="text-sm text-purple underline">Volver al legajo</Link>
      <EncabezadoListado
        titulo="Reingresar al legajo"
        descripcion={`${legajo.nombres} ${legajo.apellido} · Legajo ${legajo.legajo} · egreso ${legajo.fechaEgreso.split("-").reverse().join("/")}. El reingreso abre un vínculo nuevo sin período de prueba (ya se usó con esta persona) y conserva la antigüedad reconocida del vínculo anterior según el art. 18.`}
      />
      <form action={guardarReingreso.bind(null, id)} className="space-y-4 rounded-lg border border-border bg-surface p-4 shadow-card">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor="reingreso-fecha">Fecha de reingreso</Label>
            <DatePicker id="reingreso-fecha" name="fechaReingreso" required min={legajo.fechaEgreso} className="min-h-11" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="reingreso-unidad">Unidad de negocio</Label>
            <select id="reingreso-unidad" name="unidadId" required className={selectClase} defaultValue="">
              <option value="" disabled>Elegir unidad</option>
              {(opciones?.unidades ?? []).map((u) => (
                <option key={u.id} value={u.id}>{u.nombre}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="reingreso-categoria">Categoría</Label>
            <select id="reingreso-categoria" name="categoriaId" required className={selectClase} defaultValue="">
              <option value="" disabled>Elegir categoría</option>
              {(opciones?.categorias ?? []).map((c) => (
                <option key={c.id} value={c.id}>{c.nombre}</option>
              ))}
            </select>
          </div>
        </div>
        <Button type="submit" className="min-h-11">Registrar reingreso</Button>
      </form>
    </section>
  );
}
