import Link from "next/link";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { FormularioHorasAdicionales } from "@/components/liquidacion/FormularioHorasAdicionales";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import { guardarHorasAdicionales } from "./acciones";
import { textoDeFechaISO } from "./fechas";

export const metadata = { title: "Horas adicionales" };

const hhmm = (minuto: number): string =>
  `${String(Math.floor(minuto / 60)).padStart(2, "0")}:${String(minuto % 60).padStart(2, "0")}`;

export default async function HorasAdicionalesPage({ searchParams }: Pick<PageProps<"/liquidacion/horas-adicionales">, "searchParams">) {
  const { sesion, personal, liquidacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("horas:cargar")) return <SinPermiso />;

  const parametros = await searchParams;
  const empleadoTexto = typeof parametros.empleado === "string" ? parametros.empleado : "";
  const empleadoValido = /^[1-9]\d*$/.test(empleadoTexto);

  const empleados = await personal.listarEmpleados(actor);
  const empleadoId = empleadoValido ? idDe<"Empleado">(Number(empleadoTexto)) : null;
  const seleccionado = empleadoId ? await liquidacion.consultarHorasAdicionales(actor, empleadoId) : null;

  return (
    <section className="mx-auto w-full max-w-5xl space-y-6">
      <header className="space-y-1">
        <h1 className="text-[28px] font-semibold">Horas adicionales</h1>
        <p className="text-sm text-text-2">
          Cargas por empleado y fecha, con motivo y auditoría. Sin efecto en el sueldo y sin estado de aprobación
          hasta que una regla aprobada lo defina (M2.3/M4).
        </p>
      </header>

      <FormularioHorasAdicionales accion={guardarHorasAdicionales} empleados={empleados} empleadoElegido={empleadoTexto} />

      <section aria-labelledby="titulo-listado-horas" className="space-y-3 rounded-lg border bg-surface p-5">
        <h2 id="titulo-listado-horas" className="text-xl font-semibold">Cargas del legajo</h2>
        {!empleadoValido && <p className="text-sm text-text-2">Elegí un legajo en el formulario para ver sus cargas.</p>}
        {empleadoValido && !seleccionado && <p className="text-sm text-text-2">El legajo no está disponible para vos.</p>}
        {seleccionado && (
          <>
            <p className="text-sm text-text-2">
              <Link href={`/personal/empleados/${seleccionado.empleadoId}`} className="text-purple underline">
                {`${seleccionado.nombreCompleto} · Legajo ${seleccionado.legajo}`}
              </Link>
            </p>
            {seleccionado.cargas.length === 0 && <p>No hay horas adicionales cargadas.</p>}
            {seleccionado.cargas.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <caption className="sr-only">Horas adicionales cargadas</caption>
                  <thead>
                    <tr className="border-b text-left">
                      <th scope="col" className="py-2">Fecha</th>
                      <th scope="col" className="py-2">Modo</th>
                      <th scope="col" className="py-2">Cantidad</th>
                      <th scope="col" className="py-2">Motivo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {seleccionado.cargas.map((carga) => (
                      <tr key={carga.id} className="border-b">
                        <td className="py-2">{textoDeFechaISO(carga.fecha)}</td>
                        <td className="py-2">{carga.modo === "MINUTOS" ? "Minutos" : "Tramo"}</td>
                        <td className="py-2">
                          {carga.modo === "MINUTOS"
                            ? `${carga.minutos} minutos`
                            : `${hhmm(carga.tramo!.desde)}–${hhmm(carga.tramo!.hasta)}`}
                        </td>
                        <td className="py-2">{carga.motivo}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </section>
    </section>
  );
}
