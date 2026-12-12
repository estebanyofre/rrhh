"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Alerta } from "@/components/ui/alerta";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface EstadoVerificacionDobleFactor {
  readonly error?: string;
}

type AccionDeVerificacion = (
  estado: EstadoVerificacionDobleFactor,
  formData: FormData,
) => Promise<EstadoVerificacionDobleFactor>;

const INICIAL: EstadoVerificacionDobleFactor = {};

/**
 * UC-66/UC-67 (TK-56): la sesión pendiente se verifica con el código de la
 * app autenticadora o, si no está disponible, con un código de respaldo. El
 * estado de la verificación lo resuelve el servidor; acá solo se elige el
 * modo y si este dispositivo queda recordado por 30 días.
 */
export function FormularioVerificarDobleFactor({ accionCodigo, accionRespaldo, next }: {
  readonly accionCodigo: AccionDeVerificacion;
  readonly accionRespaldo: AccionDeVerificacion;
  readonly next: string;
}) {
  const [modo, setModo] = useState<"app" | "respaldo">("app");
  return modo === "app" ? (
    <Formulario
      accion={accionCodigo}
      next={next}
      tituloCampo="Código de la app"
      ayuda="Los seis dígitos que muestra tu app autenticadora."
      nombreCampo="codigo"
      autoComplete="one-time-code"
      enlace={{ texto: "Usar un código de respaldo", alPulsar: () => setModo("respaldo") }}
    />
  ) : (
    <Formulario
      accion={accionRespaldo}
      next={next}
      tituloCampo="Código de respaldo"
      ayuda="Uno de los diez códigos que guardaste al activar el doble factor. Cada uno sirve una sola vez."
      nombreCampo="codigoRespaldo"
      autoComplete="off"
      enlace={{ texto: "Usar el código de la app", alPulsar: () => setModo("app") }}
    />
  );
}

function Formulario({ accion, next, tituloCampo, ayuda, nombreCampo, autoComplete, enlace }: {
  readonly accion: AccionDeVerificacion;
  readonly next: string;
  readonly tituloCampo: string;
  readonly ayuda: string;
  readonly nombreCampo: string;
  readonly autoComplete: string;
  readonly enlace: { texto: string; alPulsar: () => void };
}) {
  const [estado, enviar, pendiente] = useActionState(accion, INICIAL);
  const idCampo = `verificar-${nombreCampo}`;
  return (
    <form action={enviar} className="space-y-4" noValidate>
      <input type="hidden" name="next" value={next} />
      <fieldset disabled={pendiente} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor={idCampo}>{tituloCampo}</Label>
          <Input
            id={idCampo}
            name={nombreCampo}
            type="text"
            inputMode={nombreCampo === "codigo" ? "numeric" : "text"}
            autoComplete={autoComplete}
            required
            aria-describedby={`${idCampo}-ayuda`}
          />
          <p id={`${idCampo}-ayuda`} className="text-[13px] leading-relaxed text-text-3">{ayuda}</p>
        </div>

        <div className="flex items-start gap-2.5">
          <input
            id={`${idCampo}-recordar`}
            name="recordar"
            type="checkbox"
            className="mt-0.5 size-4 shrink-0 accent-purple"
          />
          <Label htmlFor={`${idCampo}-recordar`} className="font-normal">
            Recordar este dispositivo por 30 días
          </Label>
        </div>

        {estado.error && <Alerta>{estado.error}</Alerta>}

        <Button type="submit" size="lg" className="h-10 w-full" aria-busy={pendiente}>
          {pendiente ? "Verificando…" : "Verificar"}
        </Button>
      </fieldset>
      <p>
        <button
          type="button"
          className="text-sm text-purple underline"
          onClick={enlace.alPulsar}
        >
          {enlace.texto}
        </button>
      </p>
    </form>
  );
}
