"use client";

import { useActionState, useEffect, useId, useRef } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck, Ban, Trash2 } from "lucide-react";
import { Alerta } from "./alerta";
import { Button } from "./button";

export interface EstadoConfirmacion {
  readonly error?: string;
  readonly [clave: string]: unknown;
}

const ICONOS = {
  eliminar: Trash2,
  anular: Ban,
  activar: CircleCheck,
} as const;

/**
 * Acción destructiva de una fila con confirmación (docs/05-diseno-de-interfaz.md, 5.3).
 * El diálogo explica la consecuencia y, si el caso de uso lo exige, pide los
 * datos adicionales que recibe como hijos (por ejemplo, el motivo de anulación).
 */
export function BotonConfirmacion({
  accion,
  etiqueta,
  titulo,
  descripcion,
  etiquetaConfirmar,
  camposOcultos,
  children,
  variant = "destructive",
  icono = "eliminar",
}: {
  readonly accion: (estado: EstadoConfirmacion, form: FormData) => Promise<EstadoConfirmacion>;
  readonly etiqueta: string;
  readonly titulo: string;
  readonly descripcion: string;
  readonly etiquetaConfirmar: string;
  readonly camposOcultos?: Readonly<Record<string, string>>;
  readonly children?: React.ReactNode;
  readonly variant?: "destructive" | "outline";
  readonly icono?: keyof typeof ICONOS;
}) {
  const [estado, confirmar, pendiente] = useActionState(accion, {});
  const dialogo = useRef<HTMLDialogElement>(null);
  const abierto = useRef(false);
  const advertenciaVista = useRef(false);
  const router = useRouter();
  const idTitulo = useId();
  const Icono = ICONOS[icono];

  useEffect(() => {
    if (!abierto.current) return;
    if (Object.keys(estado).length > 0 && !estado.error) {
      if (estado.advertencia) {
        // M3.1 · RN-VAC-15: la advertencia se muestra sin bloquear; el
        // refresco del listado recién ocurre al cerrar el diálogo, para que
        // la fila no se desmonte debajo de la advertencia.
        advertenciaVista.current = true;
        return;
      }
      abierto.current = false;
      dialogo.current?.close();
      router.refresh();
    }
  }, [estado, router]);

  const cerrarDialogo = () => {
    abierto.current = false;
    dialogo.current?.close();
    if (advertenciaVista.current) {
      advertenciaVista.current = false;
      router.refresh();
    }
  };
  return (
    <>
      <Button type="button" variant={variant} size="sm" className="min-h-9 gap-1.5"
        onClick={() => {
          abierto.current = true;
          dialogo.current?.showModal();
        }}>
        <Icono size={16} aria-hidden="true" />
        {etiqueta}
      </Button>
      <dialog ref={dialogo} aria-labelledby={idTitulo}
        onClose={() => { abierto.current = false; }}
        className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-xl border border-border bg-surface p-0 text-text shadow-dialog backdrop:bg-dark/30">
        <form action={confirmar} className="space-y-4 p-5">
          <h2 id={idTitulo} className="text-xl font-semibold">{titulo}</h2>
          <p className="text-sm text-text-2">{descripcion}</p>
          {Object.entries(camposOcultos ?? {}).map(([nombre, valor]) => (
            <input key={nombre} type="hidden" name={nombre} value={valor} />
          ))}
          {children}
          {estado.error && <Alerta>{estado.error}</Alerta>}
          {typeof estado.advertencia === "string" && estado.advertencia !== "" && (
            <p role="status" className="rounded-lg border border-amber-600/40 bg-amber-500/10 p-3 text-sm text-amber-800 dark:text-amber-200">
              {estado.advertencia}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" className="min-h-11" autoFocus disabled={pendiente}
              onClick={cerrarDialogo}>
              Cancelar
            </Button>
            <Button type="submit" variant={variant} className="min-h-11" disabled={pendiente}>
              {pendiente ? "Procesando…" : etiquetaConfirmar}
            </Button>
          </div>
        </form>
      </dialog>
    </>
  );
}
