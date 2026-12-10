import Link from "next/link";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { ListaEmpleados } from "@/components/personal/ListaEmpleados";
import { BotonNuevo, EncabezadoListado } from "@/components/ui/encabezado-listado";
import { BarraFiltros, FiltroSelect, FiltroTexto } from "@/components/ui/filtros";
import { crearContenedor } from "@/lib/container";
import type { FiltrosEmpleados } from "@/application/personal/ListarEmpleados";

export const metadata = { title: "Empleados" };

function idFiltro(valor: string | string[] | undefined): string | undefined {
  return typeof valor === "string" && /^[1-9]\d*$/.test(valor) && Number.isSafeInteger(Number(valor)) ? valor : undefined;
}

export default async function EmpleadosPage({ searchParams }: Pick<PageProps<"/personal/empleados">, "searchParams">) {
  const { sesion, personal, inicio } = crearContenedor();
  const usuario = await sesion.actual();
  if (!usuario?.permisos.has("personal:leer")) return <SinPermiso />;
  const { buscar, unidad, categoria, estado, datosPago } = await searchParams;
  const busqueda = typeof buscar === "string" ? buscar.trim() : "";
  const filtros: FiltrosEmpleados = {
    unidadId: idFiltro(unidad), categoriaId: idFiltro(categoria),
    estado: estado === "activo" || estado === "baja" ? estado : undefined,
  };
  const puedeEditar = usuario.permisos.has("personal:escribir");
  const soloIncompletos = puedeEditar && datosPago === "incompletos";
  const [listado, opciones, incompletos] = await Promise.all([
    personal.listarEmpleados(usuario, busqueda, filtros),
    personal.filtrosEmpleados(usuario),
    soloIncompletos ? inicio.legajosPagoIncompleto(usuario) : null,
  ]);
  const ids = incompletos && new Set(incompletos);
  const empleados = ids ? listado.filter((empleado) => ids.has(Number(empleado.id))) : listado;
  const filtrado = Boolean(busqueda || filtros.unidadId || filtros.categoriaId || filtros.estado || soloIncompletos);
  const cantidadActivos = [busqueda, filtros.unidadId, filtros.categoriaId, filtros.estado, soloIncompletos].filter(Boolean).length;

  return (
    <section className="mx-auto w-full max-w-5xl space-y-6">
      <EncabezadoListado
        titulo="Empleados"
        descripcion={`${empleados.length} ${empleados.length === 1 ? "legajo" : "legajos"}`}
        accion={puedeEditar ? <BotonNuevo href="/personal/empleados/nuevo">Nuevo empleado</BotonNuevo> : undefined}
      />

      <BarraFiltros accion="/personal/empleados" filtrado={filtrado} limpiarHref="/personal/empleados" cantidadActivos={cantidadActivos}>
        <FiltroTexto id="buscar-empleado" etiqueta="Nombre, legajo o DNI" valor={busqueda}
          marcador="Ana Paz, 0042, 30123456" />
        <FiltroSelect id="filtrar-empleado-unidad" name="unidad" etiqueta="Unidad de negocio"
          valor={filtros.unidadId} opciones={opciones.unidades.map(({ id, nombre }) => ({ valor: id, etiqueta: nombre }))} />
        <FiltroSelect id="filtrar-empleado-categoria" name="categoria" etiqueta="Categoría"
          valor={filtros.categoriaId} opciones={opciones.categorias.map(({ id, nombre }) => ({ valor: id, etiqueta: nombre }))} />
        <FiltroSelect id="filtrar-empleado-estado" name="estado" etiqueta="Estado" valor={filtros.estado} opciones={[
          { valor: "activo", etiqueta: "Activo" },
          { valor: "baja", etiqueta: "Con baja" },
        ]} />
        {puedeEditar && <FiltroSelect id="filtrar-datos-pago" name="datosPago" etiqueta="Datos de pago"
          valor={soloIncompletos ? "incompletos" : undefined} opciones={[{ valor: "incompletos", etiqueta: "Incompletos" }]} />}
      </BarraFiltros>

      {empleados.length > 0 ? <ListaEmpleados empleados={empleados} puedeEditar={puedeEditar} /> : (
        <p className="rounded-lg border border-border bg-surface p-5 text-sm text-text-2">
          {filtrado ? (
            <>No hay legajos que coincidan con la búsqueda y los filtros.{" "}
              <Link href="/personal/empleados" className="text-purple underline">Limpiar filtros</Link></>
          ) : "No hay legajos disponibles."}
        </p>
      )}
    </section>
  );
}
