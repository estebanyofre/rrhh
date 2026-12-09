import Link from "next/link";
import { notFound } from "next/navigation";
import { FormularioJustificacion } from "@/components/disciplina/FormularioJustificacion";
import { FormularioRevision } from "@/components/disciplina/FormularioRevision";
import { FormularioBorrarFalta } from "@/components/disciplina/FormularioBorrarFalta";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import { enviarJustificacion } from "./acciones";
import { resolverJustificacion } from "./revision";
import { eliminarFalta } from "./eliminar";

export default async function DetalleFaltaPage({ params }: PageProps<"/disciplina/faltas/[id]">) {
  const { id } = await params;
  const { sesion, disciplina } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("disciplina:leer") || !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) notFound();
  const faltaId = idDe<"Falta">(Number(id));
  const [detalle, propia, revision] = await Promise.all([
    disciplina.listarCertificados(actor, faltaId),
    actor.permisos.has("faltas:justificar") ? disciplina.consultarFaltaParaJustificar(actor, faltaId) : null,
    actor.permisos.has("faltas:revisar") ? disciplina.detalleRevisionFalta(actor, faltaId) : null,
  ]);
  const estado = revision?.estado ?? detalle?.estado;
  if (!estado) notFound();
  const admiteJustificacion = propia && (propia.estado === "SIN_JUSTIFICAR" || propia.estado === "RECHAZADA");
  return (
    <section className="mx-auto max-w-5xl space-y-4">
      <Link href="/disciplina/faltas" className="text-purple underline">Volver a faltas</Link>
      <h1 className="text-[28px] font-semibold">{admiteJustificacion ? "Justificar falta" : "Detalle de la falta"}</h1>
      <p>Estado: {estado.toLowerCase().replaceAll("_", " ")}</p>
      {revision && (
        <section className="space-y-2 rounded-lg border bg-surface p-5">
          <h2 className="font-semibold">{revision.empleado} · {revision.tipo}</h2>
          <p>Período: <time dateTime={revision.desde}>{revision.desde}</time> a <time dateTime={revision.hasta}>{revision.hasta}</time></p>
          {revision.justificacion && <p className="whitespace-pre-wrap">Justificación: {revision.justificacion}</p>}
          {revision.motivo && <p className="whitespace-pre-wrap">Motivo del rechazo: {revision.motivo}</p>}
        </section>
      )}
      {revision?.estado === "PENDIENTE_REVISION" && <FormularioRevision accion={resolverJustificacion.bind(null, id)} />}
      {admiteJustificacion && <FormularioJustificacion exigeCertificado={propia.exigeCertificado} accion={enviarJustificacion.bind(null, id)} />}
      {detalle && <section aria-labelledby="titulo-certificados" className="space-y-3 rounded-lg border bg-surface p-5">
        <h2 id="titulo-certificados" className="text-xl font-semibold">Certificados</h2>
        {detalle.archivos.length === 0 ? <p>No hay certificados adjuntos.</p> : (
          <ul className="space-y-3">
            {detalle.archivos.map(({ id: adjunto, nombre }) => {
              const ruta = `/disciplina/faltas/${id}/certificados/${adjunto}`;
              return (
                <li key={adjunto} className="flex flex-wrap gap-3">
                  <a href={ruta} className="text-purple underline">{`Ver ${nombre}`}</a>
                  <a href={`${ruta}?descargar=1`} className="text-purple underline">{`Descargar ${nombre}`}</a>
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
