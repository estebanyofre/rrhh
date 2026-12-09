import Link from "next/link";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ListaEmpleados } from "@/components/personal/ListaEmpleados";
import { crearContenedor } from "@/lib/container";
import type { FiltrosEmpleados } from "@/application/personal/ListarEmpleados";

export const metadata = { title: "Empleados" };

function idFiltro(valor: string | string[] | undefined): string | undefined {
  return typeof valor === "string" && /^[1-9]\d*$/.test(valor) && Number.isSafeInteger(Number(valor)) ? valor : undefined;
}

export default async function EmpleadosPage({ searchParams }: Pick<PageProps<"/personal/empleados">, "searchParams">) {
  const { sesion, personal } = crearContenedor();
  const usuario = await sesion.actual();
  if (!usuario?.permisos.has("personal:leer")) return <SinPermiso />;
  const { buscar, unidad, categoria, estado } = await searchParams;
  const busqueda = typeof buscar === "string" ? buscar.trim() : "";
  const filtros: FiltrosEmpleados = {
    unidadId: idFiltro(unidad), categoriaId: idFiltro(categoria),
    estado: estado === "activo" || estado === "baja" ? estado : undefined,
  };
  const [empleados, opciones] = await Promise.all([
    personal.listarEmpleados(usuario, busqueda, filtros),
    personal.filtrosEmpleados(usuario),
  ]);
  const filtrado = Boolean(busqueda || filtros.unidadId || filtros.categoriaId || filtros.estado);
  const opcionesFiltros = [
    { campo: "unidad", etiqueta: "Unidad de negocio", seleccion: filtros.unidadId, valores: opciones.unidades },
    { campo: "categoria", etiqueta: "Categoría", seleccion: filtros.categoriaId, valores: opciones.categorias },
    { campo: "estado", etiqueta: "Estado", seleccion: filtros.estado, valores: [
      { id: "activo", nombre: "Activo" }, { id: "baja", nombre: "Con baja" },
    ] },
  ];

  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[28px] font-semibold">Empleados</h1>
        {usuario.permisos.has("personal:escribir") && (
          <Link href="/personal/empleados/nuevo" className={buttonVariants({ className: "min-h-11" })}>Nuevo empleado</Link>
        )}
      </header>
      <search>
        <form action="/personal/empleados" method="get" className="flex flex-wrap items-end gap-3">
          <div className="min-w-56 flex-1 space-y-1">
            <Label htmlFor="buscar-empleado">Nombre, legajo o DNI</Label>
            <Input id="buscar-empleado" name="buscar" type="search" defaultValue={busqueda} className="min-h-11" />
          </div>
          {opcionesFiltros.map(({ campo, etiqueta, seleccion, valores }) => (
            <div key={campo} className="min-w-36 space-y-1">
              <Label htmlFor={`filtrar-empleado-${campo}`}>{etiqueta}</Label>
              <select id={`filtrar-empleado-${campo}`} name={campo} defaultValue={seleccion ?? ""}
                className="min-h-11 w-full rounded-sm border border-border-control bg-surface px-3 text-sm">
                <option value="">Todos</option>
                {seleccion && !valores.some(({ id }) => id === seleccion) && (
                  <option value={seleccion}>Selección no disponible</option>
                )}
                {valores.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
              </select>
            </div>
          ))}
          <button type="submit" className={buttonVariants({ className: "min-h-11" })}>Buscar</button>
          {filtrado && <Link href="/personal/empleados" className={buttonVariants({ variant: "outline", className: "min-h-11" })}>Limpiar filtros</Link>}
        </form>
      </search>
      {empleados.length > 0 ? <ListaEmpleados empleados={empleados} /> : (
        <p className="rounded-lg border bg-surface p-5">
          {filtrado ? "No hay legajos que coincidan con la búsqueda y los filtros." : "No hay legajos disponibles."}
        </p>
      )}
    </section>
  );
}
