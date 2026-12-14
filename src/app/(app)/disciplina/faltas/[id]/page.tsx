import Link from "next/link";
import { notFound } from "next/navigation";
import { FormularioJustificacion } from "@/components/disciplina/FormularioJustificacion";
import { FormularioRevision } from "@/components/disciplina/FormularioRevision";
import { FormularioBorrarCertificado } from "@/components/disciplina/FormularioBorrarCertificado";
import { FormularioBorrarFalta } from "@/components/disciplina/FormularioBorrarFalta";
import { idDe } from "@/domain/shared/Ids";
import { FormularioConservacionDocumento } from "@/components/personal/FormularioConservacionDocumento";
import { bloquearDocumento, levantarBloqueo } from "@/app/(app)/personal/empleados/[id]/conservacion-acciones";
import { crearContenedor } from "@/lib/container";
import { enviarJustificacion } from "./acciones";
import { borrarCertificado } from "./borrar-certificado";
import { resolverJustificacion } from "./revision";
import { eliminarFalta } from "./eliminar";

export default async function DetalleFaltaPage({ params, searchParams }: PageProps<"/disciplina/faltas/[id]">) {
  const { id } = await params;
  const { revision: revisionGuardada } = await searchParams;
  const { sesion, disciplina, conservacion } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("disciplina:leer") || !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) notFound();
  const faltaId = idDe<"Falta">(Number(id));
  const [detalle, paraJustificar, revision] = await Promise.all([
    disciplina.listarCertificados(actor, faltaId),
    actor.permisos.has("faltas:justificar") ? disciplina.consultarFaltaParaJustificar(actor, faltaId) : null,
    actor.permisos.has("faltas:revisar") ? disciplina.detalleRevisionFalta(actor, faltaId) : null,
  ]);
  const puedeBorrarCertificado = actor.permisos.has("faltas:justificar") && (actor.perfil === "ADMIN" || actor.perfil === "RRHH");
  const puedeGestionarConservacion = actor.perfil === "ADMIN" || actor.perfil === "RRHH";
  const bloqueos = puedeGestionarConservacion ? await conservacion.listarBloqueos(actor) : [];
  const estado = revision?.estado ?? detalle?.estado;
  if (!estado) notFound();
  const cruce = revision ? await disciplina.cruceDeFalta(actor, faltaId) : null;
  const admiteJustificacion = paraJustificar && (paraJustificar.estado === "SIN_JUSTIFICAR" || paraJustificar.estado === "RECHAZADA");
  return (
    <section className="mx-auto max-w-5xl space-y-4">
      <Link href="/disciplina/faltas" className="text-purple underline">Volver a faltas</Link>
      <h1 className="text-[28px] font-semibold">{admiteJustificacion ? "Justificar falta" : "Detalle de la falta"}</h1>
      <p>Estado: {estado.toLowerCase().replaceAll("_", " ")}</p>
      {revisionGuardada === "guardada" && (
        <p role="status" className="rounded-lg bg-mint px-4 py-3 text-sm text-green">Revisión guardada.</p>
      )}
      {revision && (
        <section className="space-y-2 rounded-lg border bg-surface p-5">
          <h2 className="font-semibold">{revision.empleado} · {revision.tipo}</h2>
          <p>Período: <time dateTime={revision.desde}>{revision.desde}</time> a <time dateTime={revision.hasta}>{revision.hasta}</time></p>
          {revision.justificacion && <p className="whitespace-pre-wrap">Justificación: {revision.justificacion}</p>}
          {revision.motivo && <p className="whitespace-pre-wrap">Motivo del rechazo: {revision.motivo}</p>}
          {cruce && (
            <div className="space-y-2 border-t pt-3" aria-labelledby="titulo-cruce-falta">
              <h3 id="titulo-cruce-falta" className="font-semibold">Jornada programada de la falta</h3>
              <p className="text-sm">
                Días de trabajo afectados: {cruce.diasDeTrabajo.length} · Minutos de falta: {cruce.minutosFaltados}
                {" · "}Con efecto en el sueldo: {cruce.diasQueDescuentan} {cruce.diasQueDescuentan === 1 ? "día" : "días"} y{" "}
                {cruce.minutosQueDescuentan} minutos (condición guardada, RN-FAL-04)
              </p>
              {cruce.diasDeTrabajo.length > 0 && (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <caption className="sr-only">Jornada programada por fecha de la falta</caption>
                    <thead>
                      <tr className="border-b text-left">
                        <th scope="col" className="py-2">Fecha</th>
                        <th scope="col" className="py-2">Tramos</th>
                        <th scope="col" className="py-2">Minutos</th>
                        <th scope="col" className="py-2">Descuenta</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cruce.diasDeTrabajo.map((dia) => (
                        <tr key={dia.fecha} className="border-b">
                          <td className="py-2">
                            <time dateTime={dia.fecha}>{dia.fecha.split("-").reverse().join("/")}</time>
                          </td>
                          <td className="py-2">
                            {dia.tramos.length
                              ? dia.tramos.map((tramo) => `${hhmm(tramo.desde)}–${hhmm(tramo.hasta)}`).join(", ")
                              : "Minutos heredados de un turno que cruza medianoche"}
                          </td>
                          <td className="py-2">{dia.minutos}</td>
                          <td className="py-2">{dia.descuenta ? "Sí" : "No"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {cruce.diasSinJornada.length > 0 && (
                <p className="text-sm text-text-2">
                  Sin jornada programada (no producen horas faltadas):{" "}
                  {cruce.diasSinJornada.map((fecha) => fecha.split("-").reverse().join("/")).join(", ")}
                </p>
              )}
            </div>
          )}
        </section>
      )}
      {revision?.estado === "PENDIENTE_REVISION" && <FormularioRevision accion={resolverJustificacion.bind(null, id)} />}
      {admiteJustificacion && <FormularioJustificacion exigeCertificado={paraJustificar.exigeCertificado} accion={enviarJustificacion.bind(null, id)} />}
      {detalle && <section aria-labelledby="titulo-certificados" className="space-y-3 rounded-lg border bg-surface p-5">
        <h2 id="titulo-certificados" className="text-xl font-semibold">Certificados</h2>
        {detalle.archivos.length === 0 ? <p>No hay certificados adjuntos.</p> : (
          <ul className="space-y-3">
            {detalle.archivos.map(({ id: adjunto, nombre, borradoPendiente, bloqueadoConservacion }) => {
              const bloqueoActivo = bloqueos.find((bloqueo) =>
                bloqueo.tipo === "CERTIFICADO" && bloqueo.documentoId === Number(adjunto) && bloqueo.levantadoEn === null);
              const ruta = `/disciplina/faltas/${id}/certificados/${adjunto}`;
              return (
                <li key={adjunto} className="flex flex-wrap items-center gap-3">
                  {borradoPendiente ? (
                    <span>
                      <span className="font-medium">{nombre}</span>{" "}
                      <span className="text-sm text-text-2">Borrado pendiente: ya no está disponible para ver ni descargar.</span>
                    </span>
                  ) : (
                    <>
                      <a href={ruta} className="text-purple underline">{`Ver ${nombre}`}</a>
                      <a href={`${ruta}?descargar=1`} className="text-purple underline">{`Descargar ${nombre}`}</a>
                    </>
                  )}
                  {puedeGestionarConservacion && bloqueadoConservacion && (
                    <span className="text-sm font-medium">Bloqueado por conservación.</span>
                  )}
                  {puedeGestionarConservacion && !borradoPendiente && (bloqueoActivo ? (
                    <FormularioConservacionDocumento
                      accion={levantarBloqueo}
                      bloquear={false}
                      nombre={nombre}
                      camposOcultos={{ bloqueoId: String(bloqueoActivo.id), ruta: `/disciplina/faltas/${id}` }}
                    />
                  ) : (
                    <FormularioConservacionDocumento
                      accion={bloquearDocumento}
                      bloquear
                      nombre={nombre}
                      camposOcultos={{ tipoDocumento: "CERTIFICADO", documentoId: adjunto, ruta: `/disciplina/faltas/${id}` }}
                    />
                  ))}
                  {puedeBorrarCertificado && (
                    <FormularioBorrarCertificado
                      accion={borrarCertificado.bind(null, id, adjunto)}
                      documento={adjunto}
                      nombre={nombre}
                      borradoPendiente={borradoPendiente}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>}
      {revision && <FormularioBorrarFalta accion={eliminarFalta.bind(null, id)} />}
    </section>
  );
}

function hhmm(minuto: number): string {
  return `${String(Math.floor(minuto / 60)).padStart(2, "0")}:${String(minuto % 60).padStart(2, "0")}`;
}
