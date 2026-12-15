"use client";

import { useActionState, useState } from "react";
import type {
  PrevisualizacionImportacionFeriados,
  ResultadoImportacionFeriados,
} from "@/application/liquidacion/PagoDiasEspeciales";
import type { TipoCalendario } from "@/application/liquidacion/CalendarioFeriados";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

/**
 * TK-103 · UC-102: importar los feriados de un año desde la fuente externa
 * comunitaria (argentinadatos.com). Primero se previsualiza —las fechas ya
 * cargadas aparecen deshabilitadas y las nuevas vienen seleccionadas—, se
 * revisan los avisos y recién entonces se importan los elegidos. Si la fuente
 * falla, la acción devuelve el mensaje para cargarlos manualmente.
 */
export interface EstadoPrevisualizarImportacion {
  readonly error?: string;
  readonly previsualizacion?: PrevisualizacionImportacionFeriados;
}

export interface EstadoConfirmarImportacion {
  readonly error?: string;
  readonly resultado?: ResultadoImportacionFeriados;
}

const ETIQUETA_TIPO: Record<TipoCalendario, string> = {
  FERIADO_NACIONAL: "Feriado nacional",
  DIA_NO_LABORABLE: "Día no laborable",
};

const textoFecha = (iso: string) => iso.split("-").reverse().join("/");

const claseSelect =
  "min-h-12 w-full rounded-sm border border-border-control bg-surface px-3 text-base";

export function ImportacionFeriados({ anioActual, accionPrevisualizar, accionConfirmar }: {
  readonly anioActual: number;
  readonly accionPrevisualizar: (
    estado: EstadoPrevisualizarImportacion,
    datos: FormData,
  ) => Promise<EstadoPrevisualizarImportacion>;
  readonly accionConfirmar: (
    estado: EstadoConfirmarImportacion,
    datos: FormData,
  ) => Promise<EstadoConfirmarImportacion>;
}) {
  const [estadoPrevia, buscar, pendientePrevia] = useActionState(accionPrevisualizar, {});
  const [anio, setAnio] = useState(anioActual);

  const previsualizacion = estadoPrevia.previsualizacion;
  // Cada búsqueda nueva trae sus días: el formulario de selección se monta
  // con la clave de esa búsqueda y arranca con los días nuevos seleccionados.
  const clavePrevisualizacion = previsualizacion
    ? `${previsualizacion.anio}:${previsualizacion.dias.map((dia) => dia.fecha).join(",")}`
    : "";

  return (
    <section aria-labelledby="titulo-importacion-feriados"
      className="space-y-4 rounded-lg border border-border bg-surface p-5">
      <h2 id="titulo-importacion-feriados" className="text-xl font-semibold">
        Importar feriados del año
      </h2>
      <p className="text-sm text-text-2">
        La fuente es comunitaria (argentinadatos.com): conviene revisar los feriados
        trasladables y los puentes antes de importar, porque pueden no coincidir con lo que
        defina cada convenio o la empresa.
      </p>

      <form action={buscar} aria-label="Buscar feriados del año" className="space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label htmlFor="importacion-anio">Año</Label>
            <select id="importacion-anio" name="anio" required value={anio}
              onChange={(evento) => setAnio(Number(evento.target.value))}
              className={claseSelect}>
              <option value={anioActual}>{anioActual}</option>
              <option value={anioActual + 1}>{anioActual + 1}</option>
            </select>
          </div>
          <Button type="submit" disabled={pendientePrevia} className="min-h-12">
            {pendientePrevia ? "Buscando…" : "Buscar feriados"}
          </Button>
        </div>
      </form>
      {estadoPrevia.error && <Alerta>{estadoPrevia.error}</Alerta>}

      {previsualizacion && (
        <FormularioSeleccionImportacion
          key={clavePrevisualizacion}
          previsualizacion={previsualizacion}
          accionConfirmar={accionConfirmar}
        />
      )}
    </section>
  );
}

/**
 * Tabla de la previsualización y envío de los elegidos. Se monta una vez por
 * búsqueda (clave del padre): los días nuevos arrancan seleccionados y los
 * ya cargados quedan deshabilitados, sin sincronizar estado en un efecto.
 */
function FormularioSeleccionImportacion({ previsualizacion, accionConfirmar }: {
  readonly previsualizacion: PrevisualizacionImportacionFeriados;
  readonly accionConfirmar: (
    estado: EstadoConfirmarImportacion,
    datos: FormData,
  ) => Promise<EstadoConfirmarImportacion>;
}) {
  const [estadoConfirmacion, importar, pendienteImportar] = useActionState(accionConfirmar, {});
  const [seleccionadas, setSeleccionadas] = useState<ReadonlySet<string>>(
    () => new Set(previsualizacion.dias.filter((dia) => !dia.yaExiste).map((dia) => dia.fecha)),
  );

  const marcar = (fecha: string, marcado: boolean) => {
    setSeleccionadas((actuales) => {
      const siguientes = new Set(actuales);
      if (marcado) siguientes.add(fecha);
      else siguientes.delete(fecha);
      return siguientes;
    });
  };

  return (
    <div className="space-y-3">
      {previsualizacion.avisos.length > 0 && (
        <div className="space-y-1 text-sm text-text-2">
          <p className="font-medium text-text">Avisos de la fuente:</p>
          <ul className="list-disc pl-5">
            {previsualizacion.avisos.map((aviso, indice) => (
              <li key={indice}>{aviso}</li>
            ))}
          </ul>
        </div>
      )}
      <form action={importar} aria-label="Importar feriados seleccionados" className="space-y-3">
        <input type="hidden" name="anio" value={previsualizacion.anio} />
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Feriados del año consultados</caption>
            <thead>
              <tr className="border-b text-left">
                <th scope="col" className="py-2">Seleccionar</th>
                <th scope="col" className="py-2">Fecha</th>
                <th scope="col" className="py-2">Nombre</th>
                <th scope="col" className="py-2">Tipo</th>
                <th scope="col" className="py-2">Estado</th>
              </tr>
            </thead>
            <tbody>
              {previsualizacion.dias.map((dia) => (
                <tr key={dia.fecha} className="border-b align-top">
                  <td className="py-2">
                    <input
                      id={`importacion-${dia.fecha}`}
                      name="fechas"
                      type="checkbox"
                      value={dia.fecha}
                      disabled={dia.yaExiste}
                      checked={!dia.yaExiste && seleccionadas.has(dia.fecha)}
                      onChange={(evento) => marcar(dia.fecha, evento.target.checked)}
                      aria-label={`Importar ${dia.nombre} del ${textoFecha(dia.fecha)}`}
                      className="h-5 w-5"
                    />
                  </td>
                  <td className="py-2">
                    <time dateTime={dia.fecha}>{textoFecha(dia.fecha)}</time>
                  </td>
                  <td className="py-2">{dia.nombre}</td>
                  <td className="py-2">{ETIQUETA_TIPO[dia.tipo]}</td>
                  <td className="py-2">
                    {dia.yaExiste ? "Ya cargado" : "Nuevo"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Button type="submit" disabled={pendienteImportar || seleccionadas.size === 0}
          className="min-h-12">
          {pendienteImportar ? "Importando…" : "Importar seleccionados"}
        </Button>
      </form>

      {estadoConfirmacion.error && <Alerta>{estadoConfirmacion.error}</Alerta>}
      {estadoConfirmacion.resultado && (
        <p role="status" className="text-sm text-text-2">
          Se importaron {estadoConfirmacion.resultado.insertados} días
          {estadoConfirmacion.resultado.yaExistentes.length > 0
            ? `; ${estadoConfirmacion.resultado.yaExistentes.length} ya estaban cargados`
            : ""}
          {estadoConfirmacion.resultado.noEncontradas.length > 0
            ? `; ${estadoConfirmacion.resultado.noEncontradas.length} no se encontraron en la fuente`
            : ""}
          .
        </p>
      )}
    </div>
  );
}
