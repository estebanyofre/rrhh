"use client";

import { useActionState, useId } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface EstadoDecisionPresentismo {
  readonly error?: string;
  readonly decidida?: boolean;
}

export type AccionDecisionPresentismo = (
  estado: EstadoDecisionPresentismo, form: FormData,
) => Promise<EstadoDecisionPresentismo>;

/**
 * UC-46 · RN-LIQ-39 y TK-67: RRHH aplica la reducción sugerida, paga el
 * premio íntegro rechazándola, descarta o revierte la propuesta en el
 * borrador, con motivo opcional. La decisión queda auditada en la base.
 */
export function FormularioDecisionPresentismo({ planillaId, periodoId, empleadoId, estado, accion,
  sugeridoCentavos, llenoCentavos, faltasPendientes, datosInsuficientes }: {
  readonly planillaId: number;
  readonly periodoId: number;
  readonly empleadoId: number;
  readonly estado: "PENDIENTE" | "APLICADO" | "DESCARTADO";
  readonly accion: AccionDecisionPresentismo;
  /** Importe sugerido tras la reducción del presentismo. */
  readonly sugeridoCentavos?: number;
  /** Premio completo del período, sin reducción. */
  readonly llenoCentavos?: number;
  readonly faltasPendientes?: number;
  /** Sin datos de jornada para prorratear por horas: se revisa y se paga íntegro. */
  readonly datosInsuficientes?: boolean;
}) {
  const [resultado, decidir, pendiente] = useActionState(accion, {});
  const id = useId();
  const reduccion = sugeridoCentavos !== undefined && llenoCentavos !== undefined &&
    sugeridoCentavos < llenoCentavos;
  const mostrarIntegro = reduccion || (faltasPendientes ?? 0) > 0 || datosInsuficientes === true;
  return (
    <form action={decidir} className="mt-3 flex flex-wrap items-end gap-2">
      <input type="hidden" name="planillaId" value={planillaId} />
      <input type="hidden" name="periodoId" value={periodoId} />
      <input type="hidden" name="empleadoId" value={empleadoId} />
      <div className="space-y-1">
        <Label htmlFor={`${id}-motivo`}>Motivo (opcional)</Label>
        <Input id={`${id}-motivo`} name="motivo" type="text" className="min-h-9" />
      </div>
      {estado === "PENDIENTE" ? (
        <>
          <Button type="submit" name="accion" value="APLICAR" size="sm" variant="outline"
            className="min-h-11" disabled={pendiente}>
            {reduccion ? "Aplicar reducción" : "Aplicar presentismo"}
          </Button>
          {mostrarIntegro && (
            <Button type="submit" name="accion" value="PAGAR_INTEGRO" size="sm" variant="outline"
              className="min-h-11" disabled={pendiente}>
              Pagar íntegro
            </Button>
          )}
          <Button type="submit" name="accion" value="DESCARTAR" size="sm" variant="outline"
            className="min-h-11" disabled={pendiente}>
            Descartar presentismo
          </Button>
        </>
      ) : (
        <Button type="submit" name="accion" value="REVERTIR" size="sm" variant="outline"
          className="min-h-11" disabled={pendiente}>
          Revertir presentismo
        </Button>
      )}
      {resultado.error && <p role="alert" className="basis-full text-sm text-destructive">{resultado.error}</p>}
      {resultado.decidida && (
        <p role="status" className="basis-full text-sm text-text-2">La decisión quedó registrada.</p>
      )}
    </form>
  );
}
