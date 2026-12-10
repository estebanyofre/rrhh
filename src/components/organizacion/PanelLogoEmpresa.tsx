"use client";

import { useActionState } from "react";
import { ImageOff } from "lucide-react";
import { Alerta } from "@/components/ui/alerta";
import { BotonConfirmacion, type EstadoConfirmacion } from "@/components/ui/boton-confirmacion";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

export interface EstadoLogo {
  readonly error?: string;
  readonly cambiado?: boolean;
}

/**
 * Logo de la empresa (UC-40): vista previa, carga o reemplazo y quitado con
 * confirmación, porque el archivo se borra del almacenamiento.
 */
export function PanelLogoEmpresa({ logoUrl, accionSubir, accionQuitar }: {
  readonly logoUrl: string | null;
  readonly accionSubir: (estado: EstadoLogo, datos: FormData) => Promise<EstadoLogo>;
  readonly accionQuitar: (estado: EstadoConfirmacion, datos: FormData) => Promise<EstadoConfirmacion>;
}) {
  const [estadoSubida, subir, subiendo] = useActionState(accionSubir, {});
  return (
    <section aria-label="Logo de la empresa" className="max-w-xl space-y-4 rounded-lg border border-border bg-surface p-5 shadow-card">
      <h2 className="font-semibold">Logo</h2>
      <div className="flex items-center gap-4">
        {logoUrl ? (
          // URL firmada de corta vida y preview fija de 96 px: la optimización de
          // next/image no aporta acá y exigiría configurar el dominio remoto.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl} alt="Logo de la empresa" width={96} height={96}
            className="h-24 w-24 rounded-[12px] border border-border object-contain p-2" />
        ) : (
          <span className="flex h-24 w-24 items-center justify-center rounded-[12px] border border-dashed border-border bg-surface-2 text-text-3">
            <ImageOff size={24} aria-hidden="true" />
          </span>
        )}
        <p className="text-sm text-text-2">
          Se usa para identificar a la empresa en el sistema. PNG, JPG o WEBP, hasta 2 MB.
        </p>
      </div>
      <form action={subir} className="space-y-3" aria-label="Subir logo">
        <fieldset disabled={subiendo} className="space-y-3">
          <legend className="sr-only">Subir logo</legend>
          <div className="space-y-1">
            <Label htmlFor="logo-empresa">{logoUrl ? "Reemplazar logo" : "Subir logo"}</Label>
            <input id="logo-empresa" name="logo" type="file" required
              accept="image/png,image/jpeg,image/webp" className="block max-w-full text-sm" />
          </div>
          <Button type="submit" variant="outline" disabled={subiendo} className="min-h-11">
            {subiendo ? "Subiendo…" : logoUrl ? "Reemplazar" : "Subir"}
          </Button>
        </fieldset>
        {estadoSubida.error && <Alerta>{estadoSubida.error}</Alerta>}
        <p role="status" className="text-sm text-green">{estadoSubida.cambiado ? "El logo quedó actualizado." : ""}</p>
      </form>
      {logoUrl && (
        <BotonConfirmacion
          accion={accionQuitar}
          etiqueta="Quitar logo"
          titulo="Quitar el logo de la empresa"
          descripcion="El archivo se borra del almacenamiento y la pantalla vuelve a mostrar el marcador. Podés volver a cargarlo cuando quieras."
          etiquetaConfirmar="Quitar"
        />
      )}
    </section>
  );
}
