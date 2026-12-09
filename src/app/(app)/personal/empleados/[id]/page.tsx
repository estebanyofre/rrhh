import Link from "next/link";
import { notFound } from "next/navigation";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";
import { FormularioBajaEmpleado } from "@/components/personal/FormularioBajaEmpleado";
import { adjuntarDocumento, guardarBajaEmpleado } from "./acciones";
import { FormularioDocumentoLegajo } from "@/components/personal/FormularioDocumentoLegajo";
import type { EventoLegajo } from "@/application/personal/ConsultarLegajo";

export const metadata = { title: "Legajo" };

const vistas = [
  { clave: "resumen", titulo: "Resumen" },
  { clave: "datos", titulo: "Datos" },
  { clave: "historia", titulo: "Historia" },
  { clave: "documentos", titulo: "Documentos" },
  { clave: "faltas", titulo: "Faltas" },
  { clave: "sanciones", titulo: "Sanciones" },
] as const;

export default async function LegajoPage({ params, searchParams }: PageProps<"/personal/empleados/[id]">) {
  const { sesion, personal, disciplina } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("personal:leer")) return <SinPermiso />;
  const { id: valor } = await params;
  const id = Number(valor);
  if (!/^[1-9]\d*$/.test(valor) || !Number.isSafeInteger(id)) notFound();
  const { vista: solicitada } = await searchParams;
  const vista = vistas.find(({ clave }) => clave === solicitada)?.clave ?? "resumen";
  const esVistaDisciplina = vista === "faltas" || vista === "sanciones";
  const puedeLeerDisciplina = actor.permisos.has("disciplina:leer");
  if (esVistaDisciplina && !puedeLeerDisciplina) return <SinPermiso />;
  const legajo = await personal.consultarLegajo(actor, idDe<"Empleado">(id), vista === "historia");
  if (!legajo) notFound();
  const registros = esVistaDisciplina ? await disciplina.consultarLegajo(actor, idDe<"Empleado">(id), vista) : null;
  if (esVistaDisciplina && registros === null) notFound();
  const documentos = vista === "documentos" ? await personal.listarDocumentosLegajo(actor, idDe<"Empleado">(id)) : null;
  if (vista === "documentos" && documentos === null) return <SinPermiso />;
  const ruta = `/personal/empleados/${id}`;

  const campos = [
    ...(vista === "datos" ? [["DNI", legajo.dni] as const] : []),
    ["Ingreso", <Fecha key="ingreso" valor={legajo.fechaIngreso} />],
    ["Egreso", legajo.fechaEgreso ? <Fecha key="egreso" valor={legajo.fechaEgreso} /> : "—"],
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
        </div>
      )}
      <nav aria-label="Secciones del legajo" className="border-b">
        <ul className="flex flex-wrap gap-2">
          {vistas.filter(({ clave }) => {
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
      {(vista === "resumen" || vista === "historia") && (
        <HistoriaAsignaciones
          titulo={vista === "resumen" ? "Historia reciente" : "Historial de asignaciones"}
          historia={vista === "resumen" ? legajo.historia.slice(0, 3) : legajo.historia}
        />
      )}
      {documentos !== null && (
        <section aria-labelledby="documentos-legajo" className="space-y-4 rounded-lg border bg-surface p-5">
          <h2 id="documentos-legajo" className="text-xl font-semibold">Documentos del legajo</h2>
          {documentos.length ? (
            <ul className="space-y-2">
              {documentos.map(({ id: documento, nombre }) => (
                <li key={documento}>
                  <a href={`${ruta}/documentos/${documento}`} className="text-purple underline">{`Descargar ${nombre}`}</a>
                </li>
              ))}
            </ul>
          ) : <p>No hay documentos adjuntos.</p>}
          {actor.permisos.has("personal:escribir") && <FormularioDocumentoLegajo accion={adjuntarDocumento.bind(null, id)} />}
        </section>
      )}
      {vista === "resumen" && !legajo.fechaEgreso && actor.permisos.has("personal:escribir") && (
        <FormularioBajaEmpleado accion={guardarBajaEmpleado.bind(null, id)} />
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
              <p className="font-medium">{tipo === "UNIDAD" ? "Unidad de negocio" : "Categoría"}: {nombre}</p>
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
