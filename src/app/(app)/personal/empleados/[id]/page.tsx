import Link from "next/link";
import { notFound } from "next/navigation";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import { adjuntarDocumento, borrarDocumento, clasificarDocumento } from "./acciones";
import { FormularioBorrarDocumentoLegajo, FormularioClasificacionDocumento, FormularioDocumentoLegajo } from "@/components/personal/FormularioDocumentoLegajo";
import { FormularioConservacionDocumento } from "@/components/personal/FormularioConservacionDocumento";
import { FormularioSolicitudTitular } from "@/components/personal/FormularioSolicitudTitular";
import { BotonConfirmacion } from "@/components/ui/boton-confirmacion";
import { atenderSolicitudTitular, bloquearDocumento, crearSolicitudTitular, levantarBloqueo } from "./conservacion-acciones";
import type { EventoLegajo } from "@/application/personal/ConsultarLegajo";
import type { HorarioLegajoVista } from "@/application/personal/ConsultarHorario";
import type { EntregasLegajoVista } from "@/application/entregas/ConsultarEntregas";
import { textoDeISO } from "@/components/entregas/fechas";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/DatePicker";
import { Label } from "@/components/ui/label";
import { guardarConstancia, registrarCertificado } from "./vinculo/acciones";

export const metadata = { title: "Legajo" };

const clasificacionesDocumento = {
  PENDIENTE: "Sensible hasta clasificar",
  SENSIBLE: "Sensible",
  NO_SENSIBLE: "No sensible",
} as const;

const vistas = [
  { clave: "resumen", titulo: "Resumen" },
  { clave: "datos", titulo: "Datos" },
  { clave: "historia", titulo: "Historia" },
  { clave: "documentos", titulo: "Documentos" },
  { clave: "horario", titulo: "Horario" },
  { clave: "faltas", titulo: "Faltas" },
  { clave: "sanciones", titulo: "Sanciones" },
  { clave: "entregas", titulo: "Entregas y equipos" },
] as const;

export default async function LegajoPage({ params, searchParams }: PageProps<"/personal/empleados/[id]">) {
  const { sesion, personal, disciplina, equipos, conservacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("personal:leer")) return <SinPermiso />;
  const { id: valor } = await params;
  const id = Number(valor);
  if (!/^[1-9]\d*$/.test(valor) || !Number.isSafeInteger(id)) notFound();
  const { vista: solicitada, errorVinculo } = await searchParams;
  const vista = vistas.find(({ clave }) => clave === solicitada)?.clave ?? "resumen";
  const esVistaDisciplina = vista === "faltas" || vista === "sanciones";
  const puedeLeerDisciplina = actor.permisos.has("disciplina:leer");
  if (esVistaDisciplina && !puedeLeerDisciplina) return <SinPermiso />;
  const legajo = await personal.consultarLegajo(actor, idDe<"Empleado">(id), vista === "historia");
  if (!legajo) notFound();
  const registros = esVistaDisciplina ? await disciplina.consultarLegajo(actor, idDe<"Empleado">(id), vista) : null;
  if (esVistaDisciplina && registros === null) notFound();
  const documentos = vista === "documentos" ? await personal.listarDocumentosLegajo(actor, idDe<"Empleado">(id)) : null;
  const puedeClasificar = actor.permisos.has("personal:escribir") && (actor.perfil === "ADMIN" || actor.perfil === "RRHH");
  const puedeGestionarConservacion = puedeClasificar;
  const bloqueos = vista === "documentos" && puedeGestionarConservacion
    ? await conservacion.listarBloqueos(actor)
    : [];
  const solicitudes = vista === "documentos"
    ? (await conservacion.listarSolicitudes(actor)).filter((solicitud) => Number(solicitud.empleadoId) === id)
    : [];
  if (vista === "documentos" && documentos === null) return <SinPermiso />;
  const horario = vista === "horario" ? await personal.consultarHorario(actor, idDe<"Empleado">(id)) : null;
  if (vista === "horario" && horario === null) notFound();
  const puedeLeerEquipos = actor.permisos.has("equipos:leer");
  const entregasLegajo = vista === "entregas" && puedeLeerEquipos
    ? await equipos.consultarLegajo(actor, idDe<"Empleado">(id))
    : null;
  if (vista === "entregas" && !puedeLeerEquipos) return <SinPermiso />;
  if (vista === "entregas" && entregasLegajo === null) notFound();
  const ruta = `/personal/empleados/${id}`;

  const campos = [
    ...(vista === "datos" ? [["DNI", legajo.dni] as const, ["Teléfono", legajo.telefono || "—"] as const] : []),
    ["Régimen laboral", legajo.regimenLaboral ?? "Sin asignación laboral validada"] as const,
    ["Ingreso", <Fecha key="ingreso" valor={legajo.fechaIngreso} />],
    ["Egreso", legajo.fechaEgreso ? <Fecha key="egreso" valor={legajo.fechaEgreso} /> : "—"],
    ...(vista === "datos" ? [
      ["Registración ARCA", legajo.registracionEstado === "REGISTRADA"
        ? `Registrada${legajo.registracionConstancia ? ` · ${legajo.registracionConstancia}` : ""}`
        : "Pendiente"] as const,
      ...(legajo.finPrueba ? [["Fin del período de prueba", <Fecha key="finPrueba" valor={legajo.finPrueba} />] as const] : []),
      ...(legajo.antiguedadReconocidaDias > 0
        ? [["Antigüedad reconocida (vínculos anteriores)", `${legajo.antiguedadReconocidaDias} días`] as const]
        : []),
    ] : []),
  ] as const;
  return (
    <section className="mx-auto max-w-5xl space-y-6">
      <Link href="/personal/empleados" className="text-sm text-purple underline">Volver a empleados</Link>
      <header className="space-y-1">
        <p className="text-sm text-text-2">Legajo {legajo.legajo} · {legajo.fechaEgreso ? "Con baja" : "Activo"}</p>
        <h1 className="text-[28px] font-semibold">{legajo.nombres} {legajo.apellido}</h1>
        <p className="text-sm text-text-2">
          {legajo.unidad ?? "Sin unidad vigente"} · {legajo.categoria ?? "Sin categoría vigente"}
        </p>
      </header>
      {!legajo.fechaEgreso && (actor.permisos.has("personal:escribir") || actor.permisos.has("categorias:administrar")) && (
        <div className="flex flex-wrap gap-x-5">
          {actor.permisos.has("personal:escribir") &&
            <Link href={`${ruta}/cambiar-unidad`} className="inline-flex min-h-11 items-center text-sm text-purple underline">
              Cambiar unidad de negocio
            </Link>}
          {actor.permisos.has("categorias:administrar") &&
            <Link href={`${ruta}/cambiar-categoria`} className="inline-flex min-h-11 items-center text-sm text-purple underline">
              Cambiar categoría
            </Link>}
          {actor.permisos.has("personal:escribir") &&
            <Link href={`${ruta}/baja`} className="inline-flex min-h-11 items-center text-sm text-purple underline">
              Registrar baja
            </Link>}
        </div>
      )}
      {actor.permisos.has("personal:escribir") && (
        <div className="flex flex-wrap gap-x-5">
          <Link href={`${ruta}/asignacion-laboral`} className="inline-flex min-h-11 items-center text-sm text-purple underline">
            Asignar régimen laboral
          </Link>
        </div>
      )}
      {(vista === "resumen" || vista === "datos") && !legajo.fechaEgreso && !legajo.regimenLaboral && (
        <p className="rounded-lg border bg-lavender px-4 py-3 text-sm">
          Sin asignación laboral validada. El legajo sigue operable; RRHH puede asignarle el régimen,
          el convenio y el establecimiento cuando estén validados (RN-LAB-03).
        </p>
      )}
      {(vista === "resumen" || vista === "datos") && !legajo.fechaEgreso && (legajo.porcentajeMt ?? 0) > 0 && !legajo.servicioValidado && (
        <p className="rounded-lg border bg-lavender px-4 py-3 text-sm">
          Forma de pago con parte monotributista sin validación de servicio independiente. Las próximas
          liquidaciones con esa forma se bloquean hasta registrar la validación con la fuente del estudio
          (RN-MIX-02/04).
          {actor.permisos.has("personal:escribir") && (
            <> <Link href={`${ruta}/asignacion-laboral`} className="text-purple underline">Registrar validación</Link></>
          )}
        </p>
      )}
      {typeof errorVinculo === "string" && <Alerta>{errorVinculo}</Alerta>}
      {!legajo.fechaEgreso && legajo.registracionEstado === "PENDIENTE" && actor.permisos.has("personal:escribir") && (
        <form action={guardarConstancia.bind(null, id)} className="flex flex-wrap items-end gap-2 rounded-lg border border-border bg-surface p-4">
          <div className="min-w-56 flex-1 space-y-1">
            <Label htmlFor="constancia-registracion">Constancia de registración ante ARCA</Label>
            <Input id="constancia-registracion" name="constancia" type="text" placeholder="N.º de constancia o trámite" className="min-h-11" />
          </div>
          <Button type="submit" variant="outline" className="min-h-11">Marcar registrada</Button>
        </form>
      )}
      {legajo.fechaEgreso && actor.permisos.has("personal:escribir") && (
        <>
          <p className="text-sm">
            <Link href={`${ruta}/reingreso`} className="inline-flex min-h-11 items-center text-purple underline">
              Registrar reingreso
            </Link>
          </p>
          <form action={registrarCertificado.bind(null, id)} className="space-y-3 rounded-lg border border-border bg-surface p-4">
            <p className="text-sm font-medium text-text">Entrega de certificados del egreso (art. 80)</p>
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="space-y-1">
                <Label htmlFor="cert-tipo">Tipo</Label>
                <select id="cert-tipo" name="tipo" className="min-h-11 w-full rounded-sm border border-border-control bg-surface px-3 text-sm" defaultValue="COMPLETO">
                  <option value="COMPLETO">Completo</option>
                  <option value="TRABAJO">Trabajo</option>
                  <option value="SEGURIDAD_SOCIAL">Seguridad social</option>
                  <option value="CAPACITACIONES">Capacitaciones</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="cert-canal">Canal</Label>
                <select id="cert-canal" name="canal" className="min-h-11 w-full rounded-sm border border-border-control bg-surface px-3 text-sm" defaultValue="FISICO_SEDE">
                  <option value="FISICO_SEDE">Físico en sede</option>
                  <option value="DIGITAL">Digital fehaciente</option>
                  <option value="ARCA_WEB">Sitio de ARCA</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="cert-fecha">Fecha de entrega</Label>
                <DatePicker id="cert-fecha" name="fechaEntrega" required className="min-h-11" />
              </div>
              <div className="space-y-1">
                <Label htmlFor="cert-evidencia">Evidencia (opcional)</Label>
                <Input id="cert-evidencia" name="evidencia" type="text" className="min-h-11" placeholder="N.º de constancia o acuse" />
              </div>
            </div>
            <Button type="submit" variant="outline" className="min-h-11">Registrar entrega</Button>
          </form>
        </>
      )}
      <nav aria-label="Secciones del legajo" className="border-b">
        <ul className="flex flex-wrap gap-2">
          {vistas.filter(({ clave }) => {
            if (clave === "entregas") return puedeLeerEquipos;
            if (clave === "faltas" || clave === "sanciones") return puedeLeerDisciplina;
            if (clave === "documentos") return documentos !== null ||
              actor.permisos.has("personal:escribir") || actor.perfil === "EMPLEADO";
            return true;
          }).map(({ clave, titulo }) => (
            <li key={clave}>
              <Link href={clave === "resumen" ? ruta : `${ruta}?vista=${clave}`}
                aria-current={vista === clave ? "page" : undefined}
                className="inline-flex min-h-11 items-center rounded-t-lg px-4 text-sm font-medium hover:bg-surface-2 aria-[current=page]:bg-lavender aria-[current=page]:text-purple">
                {titulo}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {(vista === "resumen" || vista === "datos") && (
        <section aria-labelledby="datos-legajo" className="rounded-lg border bg-surface p-5">
          <h2 id="datos-legajo" className="text-xl font-semibold">{vista === "datos" ? "Datos del legajo" : "Resumen laboral"}</h2>
          <dl className="mt-4 grid gap-4 sm:grid-cols-2">
            {campos.map(([etiqueta, valor]) => (
              <div key={etiqueta}>
                <dt className="text-sm text-text-2">{etiqueta}</dt>
                <dd className="font-medium">{valor}</dd>
              </div>
            ))}
          </dl>
          {vista === "datos" && actor.permisos.has("personal:escribir") && (
            <Link href={`${ruta}/editar`} className="mt-4 inline-flex min-h-11 items-center text-sm text-purple underline">
              Editar datos
            </Link>
          )}
        </section>
      )}
      {registros !== null && (
        <section aria-labelledby="disciplina-legajo" className="space-y-4 rounded-lg border bg-surface p-5">
          <h2 id="disciplina-legajo" className="text-xl font-semibold">{vista === "faltas" ? "Faltas" : "Sanciones"}</h2>
          {registros.length === 0 ? <p>No hay registros para mostrar.</p> : (
            <ul className="space-y-3">
              {registros.map((registro) => (
                <li key={registro.id} className="space-y-1 rounded-md border p-3">
                  <h3 className="font-semibold">
                    {vista === "faltas" && (actor.perfil === "RRHH" || actor.permisos.has("faltas:justificar"))
                      ? <Link href={`/disciplina/faltas/${registro.id}`} className="text-purple underline">{registro.titulo}</Link>
                      : registro.titulo}
                  </h3>
                  <p className="text-sm text-text-2">
                    {registro.nivel && `${registro.nivel} · `}
                    <span className="capitalize">{registro.estado.toLowerCase().replaceAll("_", " ")}</span>
                  </p>
                  <p className="text-sm">
                    {vista === "faltas" ? "Desde " : "Aplicación: "}<Fecha valor={registro.desde} />
                    {vista === "faltas" ? " hasta " : " · Vencimiento: "}<Fecha valor={registro.hasta} />
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {horario !== null && <SeccionHorario horario={horario} puedeConfigurar={actor.permisos.has("personal:escribir")} ruta={ruta} />}
      {(vista === "resumen" || vista === "historia") && (
        <HistoriaAsignaciones
          titulo={vista === "resumen" ? "Historia reciente" : "Historial de asignaciones"}
          historia={vista === "resumen" ? legajo.historia.slice(0, 3) : legajo.historia}
        />
      )}
      {documentos !== null && (
        <section aria-labelledby="documentos-legajo" className="space-y-4 rounded-lg border bg-surface p-5">
          <h2 id="documentos-legajo" className="text-xl font-semibold">Documentos del legajo</h2>
          {puedeClasificar && (
            <p className="text-sm text-text-2">Solo Admin y RRHH ven los documentos pendientes o sensibles. El titular puede descargar los que marques como no sensibles.</p>
          )}
          {documentos.length ? (
            <ul className="space-y-2">
              {documentos.map(({ id: documento, nombre, clasificacion, borradoPendiente, bloqueadoConservacion }) => {
                const bloqueoActivo = bloqueos.find((bloqueo) =>
                  bloqueo.tipo === "LEGAJO" && bloqueo.documentoId === Number(documento) && bloqueo.levantadoEn === null);
                return (
                <li key={documento} className="space-y-2">
                  {borradoPendiente ? (
                    <>
                      <span id={`documento-${documento}`} className="font-medium">{nombre}</span>
                      <p className="text-sm text-text-2">Borrado pendiente: ya no está disponible para descargar.</p>
                    </>
                  ) : (
                    <a id={`documento-${documento}`} href={`${ruta}/documentos/${documento}`} className="text-purple underline">{`Descargar ${nombre}`}</a>
                  )}
                  {puedeClasificar && <>
                    <p className="text-sm text-text-2">{clasificacionesDocumento[clasificacion]}</p>
                    {!borradoPendiente && <FormularioClasificacionDocumento
                      accion={clasificarDocumento.bind(null, id, documento)}
                      estado={clasificacion}
                      etiqueta={`documento-${documento}`}
                    />}
                  </>}
                  {puedeGestionarConservacion && bloqueadoConservacion && (
                    <p className="text-sm font-medium">Bloqueado por conservación: no puede eliminarse desde la aplicación.</p>
                  )}
                  {puedeGestionarConservacion && !borradoPendiente && (bloqueoActivo ? (
                    <FormularioConservacionDocumento
                      accion={levantarBloqueo}
                      bloquear={false}
                      nombre={nombre}
                      camposOcultos={{ bloqueoId: String(bloqueoActivo.id), ruta: `${ruta}?vista=documentos` }}
                    />
                  ) : (
                    <FormularioConservacionDocumento
                      accion={bloquearDocumento}
                      bloquear
                      nombre={nombre}
                      camposOcultos={{ tipoDocumento: "LEGAJO", documentoId: documento, ruta: `${ruta}?vista=documentos` }}
                    />
                  ))}
                  {puedeClasificar && (
                    <FormularioBorrarDocumentoLegajo
                      accion={borrarDocumento.bind(null, id, documento)}
                      documento={documento}
                      nombre={nombre}
                      borradoPendiente={borradoPendiente}
                    />
                  )}
                </li>
                );
              })}
            </ul>
          ) : <p>No hay documentos adjuntos.</p>}
          {actor.permisos.has("personal:escribir") && <FormularioDocumentoLegajo accion={adjuntarDocumento.bind(null, id)} />}

          <div className="space-y-3 border-t pt-4">
            <h3 className="font-semibold">Solicitudes sobre documentos</h3>
            {Number(actor.empleadoId) === id && (
              <FormularioSolicitudTitular
                accion={crearSolicitudTitular}
                documentos={documentos.filter((documento) => !documento.borradoPendiente)}
                ruta={`${ruta}?vista=documentos`}
              />
            )}
            {solicitudes.length === 0 ? (
              <p className="text-sm text-text-2">No hay solicitudes registradas para este legajo.</p>
            ) : (
              <ul className="space-y-2">
                {solicitudes.map((solicitud) => (
                  <li key={solicitud.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-3">
                    <span className="text-sm">
                      {solicitud.tipo === "ACCESO" ? "Acceso" : solicitud.tipo === "RECTIFICACION" ? "Rectificación" : "Supresión"}
                      {" · "}{solicitud.estado === "ATENDIDA" ? "Atendida" : "Pendiente"}
                      {" · "}{new Date(solicitud.creadaEn).toLocaleDateString("es-AR")}
                    </span>
                    {puedeGestionarConservacion && solicitud.estado === "PENDIENTE" && (
                      <BotonConfirmacion
                        accion={atenderSolicitudTitular}
                        etiqueta="Marcar atendida"
                        titulo="Atender solicitud del titular"
                        descripcion="Queda registrado que RRHH atendió la solicitud. El acceso, la corrección o el borrado concreto se resuelven por el circuito habitual; esta marca no elimina archivos por sí sola."
                        etiquetaConfirmar="Sí, marcar atendida"
                        camposOcultos={{ solicitudId: String(solicitud.id), ruta: `${ruta}?vista=documentos` }}
                        variant="outline"
                        icono="activar"
                      />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}
      {entregasLegajo !== null && (
        <SeccionEntregas
          vista={entregasLegajo}
          puedeOperar={actor.permisos.has("equipos:operar")}
          ruta={ruta}
        />
      )}
    </section>
  );
}

function SeccionEntregas({ vista, puedeOperar, ruta }: {
  readonly vista: EntregasLegajoVista;
  readonly puedeOperar: boolean;
  readonly ruta: string;
}) {
  const tipoTexto = (tipo: string) =>
    tipo === "INICIAL" ? "Inicial" : tipo === "RENOVACION_PROGRAMADA" ? "Renovación programada" : "Reemplazo anticipado";
  return (
    <section aria-labelledby="entregas-legajo" className="space-y-4 rounded-lg border bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="entregas-legajo" className="text-xl font-semibold">Entregas y equipos</h2>
        {puedeOperar && (
          <Link href={`${ruta}/entregas/nueva`} className="inline-flex min-h-11 items-center text-sm text-purple underline">
            Registrar entrega
          </Link>
        )}
      </div>
      {vista.pendientes.length > 0 && (
        <p className="rounded-md bg-lavender p-3 text-sm">
          Pendiente de devolución: {vista.pendientes.map((l) => `${l.articuloNombre} (${l.pendiente})`).join(", ")}.
          La baja no se bloquea: se puede recibir después del egreso.
        </p>
      )}
      {vista.lineas.length === 0 ? <p>No hay entregas registradas para este legajo.</p> : (
        <ul className="space-y-3">
          {vista.lineas.map((linea) => (
            <li key={linea.lineaId} className="space-y-2 rounded-md border p-3">
              <p className="font-semibold">
                {linea.articuloNombre}{linea.varianteCodigo ? ` ${linea.varianteCodigo}` : ""}
                {linea.equipoCodigoInterno ? ` · ${linea.equipoCodigoInterno}` : ""}
              </p>
              <p className="text-sm text-text-2">
                <Fecha valor={linea.fecha} /> · {tipoTexto(linea.tipo)} · {linea.cantidad} {linea.unidadMedida === "PARES" ? "pares" : "unidades"} desde {linea.depositoNombre}
                {linea.motivo ? ` · ${linea.motivo}` : ""}
              </p>
              <p className="text-sm">
                {linea.requiereDevolucion
                  ? `Devuelto: ${linea.devuelto} · Pendiente: ${linea.pendiente}`
                  : "Entrega definitiva"}
                {linea.proximaRenovacion && (
                  <> · Próxima renovación: <time dateTime={linea.proximaRenovacion}>{textoDeISO(linea.proximaRenovacion)}</time></>
                )}
              </p>
              {puedeOperar && linea.requiereDevolucion && linea.pendiente > 0 && (
                <Link
                  href={`${ruta}/entregas/${linea.lineaId}/devolucion`}
                  className="inline-flex min-h-11 items-center text-sm text-purple underline"
                >
                  Registrar devolución
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
      {vista.devoluciones.length > 0 && (
        <div className="space-y-2">
          <h3 className="font-semibold">Devoluciones</h3>
          <ul className="space-y-1 text-sm text-text-2">
            {vista.devoluciones.map((d) => (
              <li key={d.id}>
                <Fecha valor={d.fecha} /> · {d.cantidad} · {d.estado.toLowerCase().replaceAll("_", " ")}
                {d.depositoNombre ? ` · ${d.depositoNombre}` : ""}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function SeccionHorario({ horario, puedeConfigurar, ruta }: {
  readonly horario: HorarioLegajoVista;
  readonly puedeConfigurar: boolean;
  readonly ruta: string;
}) {
  const dia = (numero: number): string =>
    ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"][numero - 1] ?? "";
  const hhmm = (minuto: number): string => `${String(Math.floor(minuto / 60)).padStart(2, "0")}:${String(minuto % 60).padStart(2, "0")}`;
  return (
    <section aria-labelledby="horario-legajo" className="space-y-4 rounded-lg border bg-surface p-5">
      <h2 id="horario-legajo" className="text-xl font-semibold">Horario</h2>
      {horario.vigencias.length === 0 && (
        <p className="text-sm text-text-2">Sin horario configurado. Las horas de este legajo se cargan manualmente.</p>
      )}
      {horario.vigencias.map((vigencia) => (
        <article key={vigencia.id} className="space-y-2 rounded-md border p-3">
          <h3 className="font-semibold">
            Vigencia desde <time dateTime={vigencia.vigenteDesde}>{vigencia.vigenteDesde.split("-").reverse().join("/")}</time>
            {vigencia.vigenteHasta
              ? <> hasta <time dateTime={vigencia.vigenteHasta}>{vigencia.vigenteHasta.split("-").reverse().join("/")}</time></>
              : " · vigente"}
          </h3>
          <p className="text-sm text-text-2">
            Ciclo de {vigencia.semanasCiclo} {vigencia.semanasCiclo === 1 ? "semana" : "semanas"}
            {vigencia.motivo ? ` · ${vigencia.motivo}` : ""}
          </p>
          <ul className="space-y-1 text-sm">
            {vigencia.reglasSemanales.map((regla) => (
              <li key={`s-${regla.diaSemana}-${regla.semanaCiclo}`}>
                {vigencia.semanasCiclo > 1 && <span className="text-text-2">Semana {regla.semanaCiclo} · </span>}
                {dia(regla.diaSemana)}: {regla.tramos.map((tramo) => `${hhmm(tramo.desde)}–${hhmm(tramo.hasta)}`).join(", ")}
              </li>
            ))}
            {vigencia.reglasMensuales.map((regla) => (
              <li key={`m-${regla.diaSemana}-${regla.ocurrencia}`}>
                {`${regla.ocurrencia}º ${dia(regla.diaSemana)} del mes`}: {regla.tramos.map((tramo) => `${hhmm(tramo.desde)}–${hhmm(tramo.hasta)}`).join(", ")}
              </li>
            ))}
            {vigencia.excepciones.map((excepcion) => (
              <li key={excepcion.fecha}>
                <time dateTime={excepcion.fecha}>{excepcion.fecha.split("-").reverse().join("/")}</time>:{" "}
                {excepcion.sinJornada ? "sin jornada (feriado)" : excepcion.tramos.map((tramo) => `${hhmm(tramo.desde)}–${hhmm(tramo.hasta)}`).join(", ")}
              </li>
            ))}
          </ul>
        </article>
      ))}
      {puedeConfigurar && (
        <Link href={`${ruta}/horario`} className="inline-flex min-h-11 items-center text-sm text-purple underline">
          Configurar horario
        </Link>
      )}
    </section>
  );
}

function HistoriaAsignaciones({ titulo, historia }: { readonly titulo: string; readonly historia: readonly EventoLegajo[] }) {
  return (
    <section aria-labelledby="historia-reciente-legajo" className="space-y-4 rounded-lg border bg-surface p-5">
      <h2 id="historia-reciente-legajo" className="text-xl font-semibold">{titulo}</h2>
      {historia.length === 0 ? <p className="text-sm text-text-2">No hay asignaciones para mostrar.</p> : (
        <ol className="space-y-4 border-l-2 border-lavender pl-5">
          {historia.map(({ id, tipo, nombre, desde, hasta }) => (
            <li key={id}>
              <p className="font-medium">{tipo === "UNIDAD" ? "Unidad de negocio" : tipo === "LABORAL" ? "Régimen laboral" : "Categoría"}: {nombre}</p>
              <p className="text-sm text-text-2">
                Desde <Fecha valor={desde} />
                {hasta ? <> hasta <Fecha valor={hasta} /></> : " · Sin fecha de fin"}
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Fecha({ valor }: { readonly valor: string }) {
  return <time dateTime={valor}>{valor.split("-").reverse().join("/")}</time>;
}
