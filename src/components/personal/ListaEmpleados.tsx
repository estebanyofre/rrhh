import type { EmpleadoEnListado } from "@/application/personal/ListarEmpleados";
import Link from "next/link";
import { UserMinus } from "lucide-react";
import { AccionesFila } from "@/components/ui/acciones-fila";
import { buttonVariants } from "@/components/ui/button";

function EnlaceLegajo({ empleado }: { readonly empleado: EmpleadoEnListado }) {
  return (
    <Link href={`/personal/empleados/${empleado.id}`} className="font-semibold text-purple underline">
      {empleado.nombres} {empleado.apellido}
    </Link>
  );
}

function celdas(empleado: EmpleadoEnListado) {
  return [
    ["Legajo", empleado.legajo],
    ["DNI", empleado.dni],
    ["Unidad de negocio", empleado.unidad ?? "Sin unidad vigente"],
    ["Categoría", empleado.categoria ?? "Sin categoría vigente"],
    ["Ingreso", empleado.fechaIngreso.split("-").reverse().join("/")],
    ["Estado", empleado.fechaEgreso ? "Con baja" : "Activo"],
  ] as const;
}

const columnas = ["Legajo", "DNI", "Unidad de negocio", "Categoría", "Ingreso", "Estado"];

export function ListaEmpleados({ empleados, puedeEditar = false }: {
  readonly empleados: readonly EmpleadoEnListado[];
  readonly puedeEditar?: boolean;
}) {
  return (
    <div className="@container">
      <ul aria-label="Legajos encontrados" className="divide-y rounded-lg border bg-surface @min-[42rem]:hidden">
        {empleados.map((empleado) => (
          <li key={empleado.id} className="space-y-3 p-4">
            <EnlaceLegajo empleado={empleado} />
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              {celdas(empleado).map(([etiqueta, valor]) => (
                <div key={etiqueta} className="contents">
                  <dt className="font-medium">{etiqueta}</dt>
                  <dd className="text-text-2">{valor}</dd>
                </div>
              ))}
            </dl>
            {puedeEditar && <AccionesEmpleado empleado={empleado} />}
          </li>
        ))}
      </ul>
      <div tabIndex={0} role="region" aria-label="Tabla de legajos" className="hidden overflow-x-auto rounded-lg border bg-surface @min-[42rem]:block">
        <table className="w-full text-left text-sm">
          <caption className="sr-only">Legajos encontrados</caption>
          <thead className="bg-surface-2">
            <tr>
              <th scope="col" className="px-4 py-3">Empleado</th>
              {columnas.map((titulo) => <th key={titulo} scope="col" className="px-4 py-3">{titulo}</th>)}
              {puedeEditar && <th scope="col" className="px-4 py-3">Acciones</th>}
            </tr>
          </thead>
          <tbody>
            {empleados.map((empleado) => (
              <tr key={empleado.id} className="border-t">
                <th scope="row" className="px-4 py-3"><EnlaceLegajo empleado={empleado} /></th>
                {celdas(empleado).map(([etiqueta, valor]) => <td key={etiqueta} className="px-4 py-3">{valor}</td>)}
                {puedeEditar && (
                  <td className="px-4 py-3"><AccionesEmpleado empleado={empleado} /></td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AccionesEmpleado({ empleado }: { readonly empleado: EmpleadoEnListado }) {
  return (
    <AccionesFila
      editarHref={`/personal/empleados/${empleado.id}/editar`}
      etiquetaEditar={`Editar legajo: ${empleado.nombres} ${empleado.apellido}`}
    >
      {!empleado.fechaEgreso && (
        <Link href={`/personal/empleados/${empleado.id}/baja`}
          className={buttonVariants({ variant: "outline", size: "sm", className: "min-h-9 gap-1.5" })}>
          <UserMinus size={16} aria-hidden="true" />
          Dar de baja
        </Link>
      )}
    </AccionesFila>
  );
}
