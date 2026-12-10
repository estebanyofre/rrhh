import type { Metadata } from "next";
import { Inicio } from "@/components/inicio/Inicio";
import { SesionRequerida } from "@/components/acceso/SesionRequerida";
import { crearContenedor } from "@/lib/container";

export const metadata: Metadata = {
  title: "Inicio",
};

export const dynamic = "force-dynamic";

export default async function InicioPage({ searchParams }: PageProps<"/">) {
  const { sesion, inicio, disciplina, vacaciones, liquidacion } = crearContenedor();
  const usuario = await sesion.actual();
  if (!usuario) return <SesionRequerida />;

  const ahora = new Date();
  const timeZone = "America/Argentina/Buenos_Aires";
  const hoy = new Intl.DateTimeFormat("sv-SE", { timeZone }).format(ahora);
  const hora = Number(new Intl.DateTimeFormat("es-AR", { timeZone, hour: "numeric", hourCycle: "h23" }).format(ahora));
  const saludo = hora < 12 ? "Buen día" : hora < 20 ? "Buenas tardes" : "Buenas noches";

  if (usuario.perfil === "EMPLEADO") {
    const empleado = usuario.empleadoId;
    const [vacacionesPropias, faltas, recibos] = await Promise.all([
      usuario.permisos.has("vacaciones:solicitar") ? vacaciones.consultarVacacionesEmpleado(usuario, null) : null,
      empleado && usuario.permisos.has("disciplina:leer") && usuario.permisos.has("personal:leer")
        ? disciplina.consultarLegajo(usuario, empleado, "faltas") : null,
      empleado && usuario.permisos.has("planilla:leer") ? liquidacion.consultarMisRecibos(usuario) : [],
    ]);
    const saldosDisponibles = vacacionesPropias?.saldos.filter((saldo) => saldo.disponible) ?? [];
    const saldo = saldosDisponibles.length ? saldosDisponibles.reduce((total, item) => total + item.diasPendientes, 0) : null;
    return <Inicio usuario={usuario} hoy={hoy} saludo={saludo} personal={{
      saldo, solicitudes: vacacionesPropias?.solicitudes.slice(0, 3) ?? [], faltas: faltas?.slice(0, 3) ?? [], recibos: recibos.slice(0, 3),
    }} />;
  }

  const filtros = await searchParams;
  const mes = typeof filtros.mes === "string" && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(filtros.mes) ? filtros.mes : hoy.slice(0, 7);
  const unidadSolicitada = typeof filtros.unidad === "string" && /^[1-9]\d*$/.test(filtros.unidad) ? Number(filtros.unidad) : null;
  let unidad = usuario.perfil !== "JEFE_UNIDAD" && Number.isSafeInteger(unidadSolicitada) ? unidadSolicitada : null;
  let datos = await inicio.consultar(usuario, mes, unidad);
  if (!datos && unidad !== null) {
    unidad = null;
    datos = await inicio.consultar(usuario, mes, unidad);
  }
  return <Inicio usuario={usuario} mes={mes} hoy={hoy} unidad={unidad} saludo={saludo} datos={datos ?? undefined} />;
}
