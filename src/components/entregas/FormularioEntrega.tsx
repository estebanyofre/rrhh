"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import type { OpcionesEntrega } from "@/application/entregas/ConsultarEntregas";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fechaISOdeTexto, sumarMesesTexto, textoDeISO } from "./fechas";

export interface EstadoEntrega {
  readonly error?: string;
  readonly guardado?: boolean;
}

interface LineaFormulario {
  articuloId: string;
  varianteId: string;
  depositoId: string;
  equipoId: string;
  cantidad: string;
  tipo: string;
  motivo: string;
  reiniciaPlazo: boolean;
}

const lineaVacia = (opciones: OpcionesEntrega): LineaFormulario => ({
  articuloId: opciones.articulos[0] ? String(opciones.articulos[0].id) : "",
  varianteId: "",
  depositoId: opciones.depositos[0] ? String(opciones.depositos[0].id) : "",
  equipoId: "",
  cantidad: "1",
  tipo: "INICIAL",
  motivo: "",
  reiniciaPlazo: false,
});

/**
 * Registro de entrega desde el legajo (UC-49). Precarga empleado y fecha de
 * hoy; muestra saldo del depósito elegido, unidad y devolución por línea, y
 * la fecha de renovación resultante antes de confirmar (RN-EQU-09).
 */
export function FormularioEntrega({ accion, opciones, claveIdempotencia, fechaHoy, cancelarHref }: {
  readonly accion: (estado: EstadoEntrega, datos: FormData) => Promise<EstadoEntrega>;
  readonly opciones: OpcionesEntrega;
  readonly claveIdempotencia: string;
  readonly fechaHoy: string;
  readonly cancelarHref: string;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  const [fecha, setFecha] = useState(fechaHoy);
  const [lineas, setLineas] = useState<LineaFormulario[]>(() => [lineaVacia(opciones)]);

  const actualizar = (indice: number, cambios: Partial<LineaFormulario>) =>
    setLineas((previas) => previas.map((linea, i) => (i === indice ? { ...linea, ...cambios } : linea)));

  const articuloDe = (linea: LineaFormulario) => opciones.articulos.find((a) => String(a.id) === linea.articuloId);
  const saldoDe = (linea: LineaFormulario): number | null => {
    const articulo = articuloDe(linea);
    if (!articulo || !linea.depositoId) return null;
    if (articulo.seguimiento === "UNIDAD") {
      return opciones.equiposDisponibles.filter(
        (e) => String(e.articuloId) === linea.articuloId && String(e.depositoId) === linea.depositoId,
      ).length;
    }
    const varianteId = linea.varianteId ? Number(linea.varianteId) : null;
    return articulo.saldos.find(
      (s) => String(s.depositoId) === linea.depositoId && s.varianteId === varianteId,
    )?.cantidad ?? 0;
  };

  const resultanteDe = (linea: LineaFormulario): string | null => {
    const articulo = articuloDe(linea);
    const iso = fechaISOdeTexto(fecha);
    if (!articulo || articulo.renovacionMeses === null || !iso) return null;
    if (linea.tipo === "REEMPLAZO_ANTICIPADO" && !linea.reiniciaPlazo && articulo.proximaRenovacionAnterior) {
      return articulo.proximaRenovacionAnterior;
    }
    return sumarMesesTexto(iso, articulo.renovacionMeses);
  };

  const payload = JSON.stringify(lineas.map((linea) => ({
    articuloId: Number(linea.articuloId),
    varianteId: linea.varianteId ? Number(linea.varianteId) : null,
    depositoId: Number(linea.depositoId),
    equipoId: linea.equipoId ? Number(linea.equipoId) : null,
    cantidad: articuloDe(linea)?.seguimiento === "UNIDAD" ? 1 : Number(linea.cantidad),
    tipo: linea.tipo,
    motivo: linea.motivo || null,
    reiniciaPlazo: linea.reiniciaPlazo,
  })));

  return (
    <form action={guardar} aria-labelledby="titulo-entrega" className="max-w-3xl space-y-6">
      {estado.error && <Alerta><strong>No se pudo registrar la entrega:</strong> {estado.error}</Alerta>}
      {estado.guardado && <Alerta><strong>Entrega registrada:</strong> La entrega quedó guardada en el legajo y las existencias se actualizaron.</Alerta>}
      <input type="hidden" name="claveIdempotencia" value={claveIdempotencia} />
      <input type="hidden" name="lineas" value={payload} />
      <fieldset disabled={pendiente} className="space-y-4 rounded-lg border bg-surface p-5">
        <legend className="px-2 font-semibold">Entrega a {opciones.nombreCompleto}</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="entrega-fecha">Fecha</Label>
            <Input id="entrega-fecha" name="fecha" required value={fecha} onChange={(e) => setFecha(e.target.value)}
              className="min-h-12 text-base" inputMode="numeric" placeholder="DD/MM/AAAA" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="entrega-constancia">Constancia (documento del legajo)</Label>
            <select id="entrega-constancia" name="constanciaDocumentoId" className="min-h-12 w-full rounded-md border bg-surface px-3 text-base">
              <option value="">Sin constancia adjunta</option>
              {opciones.documentos.map((doc) => <option key={doc.id} value={doc.id}>{doc.titulo}</option>)}
            </select>
          </div>
        </div>
        <div className="space-y-1">
          <Label htmlFor="entrega-observacion">Observación</Label>
          <Input id="entrega-observacion" name="observacion" className="min-h-12 text-base" />
        </div>
      </fieldset>

      {lineas.map((linea, indice) => {
        const articulo = articuloDe(linea);
        const saldo = saldoDe(linea);
        const resultante = resultanteDe(linea);
        const esReemplazo = linea.tipo === "REEMPLAZO_ANTICIPADO";
        const equipos = opciones.equiposDisponibles.filter(
          (e) => String(e.articuloId) === linea.articuloId && String(e.depositoId) === linea.depositoId,
        );
        return (
          <fieldset key={indice} disabled={pendiente} className="space-y-4 rounded-lg border bg-surface p-5">
            <legend className="px-2 font-semibold">Línea {indice + 1}</legend>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor={`linea-${indice}-articulo`}>Artículo</Label>
                <select id={`linea-${indice}-articulo`} required value={linea.articuloId}
                  onChange={(e) => actualizar(indice, { articuloId: e.target.value, varianteId: "", equipoId: "" })}
                  className="min-h-12 w-full rounded-md border bg-surface px-3 text-base">
                  {opciones.articulos.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
                </select>
                {articulo && (
                  <p className="text-sm text-text-2">
                    {articulo.unidadMedida === "PARES" ? "En pares" : "En unidades"}
                    {articulo.requiereDevolucion ? " · requiere devolución" : " · entrega definitiva"}
                    {saldo !== null && <> · Saldo en el depósito: <strong>{saldo}</strong></>}
                  </p>
                )}
              </div>
              <div className="space-y-1">
                <Label htmlFor={`linea-${indice}-deposito`}>Depósito</Label>
                <select id={`linea-${indice}-deposito`} required value={linea.depositoId}
                  onChange={(e) => actualizar(indice, { depositoId: e.target.value, equipoId: "" })}
                  className="min-h-12 w-full rounded-md border bg-surface px-3 text-base">
                  {opciones.depositos.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
                </select>
              </div>
              {articulo && articulo.variantes.length > 0 && (
                <div className="space-y-1">
                  <Label htmlFor={`linea-${indice}-variante`}>Talle o número</Label>
                  <select id={`linea-${indice}-variante`} required value={linea.varianteId}
                    onChange={(e) => actualizar(indice, { varianteId: e.target.value })}
                    className="min-h-12 w-full rounded-md border bg-surface px-3 text-base">
                    <option value="">Elegir…</option>
                    {articulo.variantes.map((v) => <option key={v.id} value={v.id}>{v.codigo}</option>)}
                  </select>
                </div>
              )}
              {articulo?.seguimiento === "UNIDAD" ? (
                <div className="space-y-1">
                  <Label htmlFor={`linea-${indice}-equipo`}>Equipo disponible</Label>
                  <select id={`linea-${indice}-equipo`} required value={linea.equipoId}
                    onChange={(e) => actualizar(indice, { equipoId: e.target.value })}
                    className="min-h-12 w-full rounded-md border bg-surface px-3 text-base">
                    <option value="">Elegir…</option>
                    {equipos.map((eq) => (
                      <option key={eq.id} value={eq.id}>{eq.codigoInterno}{eq.detalle ? ` · ${eq.detalle}` : ""}</option>
                    ))}
                  </select>
                  {equipos.length === 0 && <p className="text-sm text-text-2">No hay unidades asignables en este depósito.</p>}
                </div>
              ) : (
                <div className="space-y-1">
                  <Label htmlFor={`linea-${indice}-cantidad`}>Cantidad</Label>
                  <Input id={`linea-${indice}-cantidad`} type="number" min={1} required value={linea.cantidad}
                    onChange={(e) => actualizar(indice, { cantidad: e.target.value })} className="min-h-12 text-base" inputMode="numeric" />
                </div>
              )}
              <div className="space-y-1">
                <Label htmlFor={`linea-${indice}-tipo`}>Tipo de entrega</Label>
                <select id={`linea-${indice}-tipo`} value={linea.tipo}
                  onChange={(e) => actualizar(indice, { tipo: e.target.value })}
                  className="min-h-12 w-full rounded-md border bg-surface px-3 text-base">
                  <option value="INICIAL">Inicial</option>
                  <option value="RENOVACION_PROGRAMADA">Renovación programada</option>
                  <option value="REEMPLAZO_ANTICIPADO">Reemplazo anticipado</option>
                </select>
              </div>
            </div>
            {esReemplazo && (
              <div className="space-y-3 rounded-md border p-3">
                <div className="space-y-1">
                  <Label htmlFor={`linea-${indice}-motivo`}>Motivo del reemplazo</Label>
                  <Input id={`linea-${indice}-motivo`} required value={linea.motivo}
                    onChange={(e) => actualizar(indice, { motivo: e.target.value })} className="min-h-12 text-base" />
                </div>
                {articulo?.proximaRenovacionAnterior && (
                  <p className="text-sm text-text-2">
                    Renovación vigente: <time dateTime={articulo.proximaRenovacionAnterior}>{textoDeISO(articulo.proximaRenovacionAnterior)}</time>
                  </p>
                )}
                <label className="flex min-h-11 items-center gap-2 text-sm">
                  <input type="checkbox" checked={linea.reiniciaPlazo}
                    onChange={(e) => actualizar(indice, { reiniciaPlazo: e.target.checked })} className="size-5" />
                  Reiniciar plazo desde la fecha de esta entrega
                </label>
              </div>
            )}
            {resultante && (
              <p className="text-sm text-text-2">
                Próxima renovación: <time dateTime={resultante}>{textoDeISO(resultante)}</time>
                {esReemplazo && !linea.reiniciaPlazo ? " (se conserva la fecha original)" : ""}
              </p>
            )}
            {lineas.length > 1 && (
              <Button type="button" variant="outline" onClick={() => setLineas((previas) => previas.filter((_, i) => i !== indice))}>
                Quitar línea
              </Button>
            )}
          </fieldset>
        );
      })}

      <div className="flex flex-wrap gap-3">
        <Button type="button" variant="outline" disabled={pendiente}
          onClick={() => setLineas((previas) => [...previas, lineaVacia(opciones)])}>
          Agregar línea
        </Button>
        <Button type="submit" disabled={pendiente}>{pendiente ? "Guardando…" : "Registrar entrega"}</Button>
        <Link href={cancelarHref} className="inline-flex min-h-11 items-center text-sm text-purple underline">Cancelar</Link>
      </div>
    </form>
  );
}
