import type { Metadata } from "next";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { CalendarioFaltas } from "@/components/disciplina/CalendarioFaltas";
import { ListaFaltas } from "@/components/disciplina/ListaFaltas";
import { BotonNuevo, EncabezadoListado } from "@/components/ui/encabezado-listado";
import { BarraFiltros, FiltroSelect, FiltroTexto } from "@/components/ui/filtros";
import { MonthPicker } from "@/components/ui/MonthPicker";
import { Label } from "@/components/ui/label";
import { crearContenedor } from "@/lib/container";
import { borrarFaltaDesdeListado } from "./acciones";

export const metadata: Metadata = { title: "Faltas" };

export default async function FaltasPage({ searchParams }: PageProps<"/disciplina/faltas">) {
  const { sesion, disciplina } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("disciplina:leer")) return <SinPermiso />;
  const parametros = await searchParams;
  const { mes: solicitado, borrada } = parametros;
  const mes = typeof solicitado === "string" && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(solicitado)
    ? solicitado
    : new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date()).slice(0, 7);
  const busqueda = typeof parametros.buscar === "string" ? parametros.buscar.trim() : "";
  const tipo = typeof parametros.tipo === "string" ? parametros.tipo : "";
  const estado = typeof parametros.estado === "string" ? parametros.estado : "";
  const faltas = await disciplina.listarFaltasMes(actor, `${mes}-01`);
  const tipos = [...new Set(faltas.map((falta) => falta.tipo))].sort((a, b) => a.localeCompare(b, "es-AR"));
  const estados = [...new Set(faltas.map((falta) => falta.estado))].sort((a, b) => a.localeCompare(b, "es-AR"));
  const texto = busqueda.toLocaleLowerCase("es-AR");
  const filtradas = faltas.filter((falta) => {
    const coincideTexto = !texto || `${falta.nombre} ${falta.tipo}`.toLocaleLowerCase("es-AR").includes(texto);
    const coincideTipo = !tipo || falta.tipo === tipo;
    const coincideEstado = !estado || falta.estado === estado;
    return coincideTexto && coincideTipo && coincideEstado;
  });
  const filtrado = Boolean(busqueda || tipo || estado);
  const puedeAbrirDetalle = actor.perfil === "RRHH" || actor.perfil === "JEFE_UNIDAD" || actor.permisos.has("faltas:justificar");
  const puedeBorrar = actor.permisos.has("faltas:revisar");

  return (
    <section className="mx-auto w-full max-w-5xl space-y-6">
      <EncabezadoListado
        titulo="Faltas"
        descripcion={`${filtradas.length} ${filtradas.length === 1 ? "falta" : "faltas"} en el mes`}
        accion={actor.permisos.has("faltas:registrar")
          ? <BotonNuevo href="/disciplina/faltas/nueva">Registrar falta</BotonNuevo>
          : undefined}
      />
      {borrada === "1" && <p role="status" className="rounded-lg bg-mint px-4 py-3 text-sm text-green">Falta borrada.</p>}

      <BarraFiltros accion="/disciplina/faltas" filtrado={filtrado} limpiarHref="/disciplina/faltas"
        cantidadActivos={[busqueda, tipo, estado].filter(Boolean).length}>
        <div className="min-w-36 space-y-1">
          <Label htmlFor="filtrar-mes-falta">Mes</Label>
          <MonthPicker id="filtrar-mes-falta" name="mes" defaultValue={mes} className="min-h-11" />
        </div>
        <FiltroTexto id="buscar-falta" etiqueta="Buscar por empleado o tipo" valor={busqueda}
          marcador="Ana Paz, enfermedad…" />
        <FiltroSelect id="filtrar-tipo-falta" name="tipo" etiqueta="Tipo" valor={tipo}
          opciones={tipos.map((nombre) => ({ valor: nombre, etiqueta: nombre }))} />
        <FiltroSelect id="filtrar-estado-falta" name="estado" etiqueta="Estado" valor={estado}
          opciones={estados.map((valor) => ({ valor, etiqueta: valor.toLowerCase().replaceAll("_", " ") }))} />
      </BarraFiltros>

      <ListaFaltas faltas={filtradas} puedeAbrirDetalle={puedeAbrirDetalle} puedeBorrar={puedeBorrar}
        borrar={borrarFaltaDesdeListado} />

      <CalendarioFaltas mes={mes} faltas={filtradas} puedeAbrirDetalle={puedeAbrirDetalle} />
    </section>
  );
}
