"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface EstadoEmpresa {
  readonly nombre?: string;
  readonly razonSocial?: string;
  readonly cuit?: string;
  readonly nombreFantasia?: string;
  readonly errorNombre?: string;
  readonly errorCuit?: string;
  readonly error?: string;
  readonly guardado?: boolean;
}

export interface DatosDeEmpresa {
  readonly nombre: string;
  readonly razonSocial: string | null;
  readonly cuit: string | null;
  readonly nombreFantasia: string | null;
}

const CAMPO = "min-h-12 text-base";

/**
 * Datos comerciales de la única empresa (UC-40). Con `empresa` carga los
 * valores vigentes; sin ella, crea la primera empresa del sistema.
 */
export function FormularioEmpresa({ accion, empresa }: {
  readonly accion: (estado: EstadoEmpresa, datos: FormData) => Promise<EstadoEmpresa>;
  readonly empresa: DatosDeEmpresa | null;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  const campoNombre = useRef<HTMLInputElement>(null);
  const campoCuit = useRef<HTMLInputElement>(null);

  // Al validar en el servidor, el foco va al primer campo con error.
  useEffect(() => {
    if (estado.errorNombre) campoNombre.current?.focus();
    else if (estado.errorCuit) campoCuit.current?.focus();
  }, [estado.errorNombre, estado.errorCuit]);

  return (
    <form action={guardar} aria-label="Datos de la empresa"
      className="max-w-xl space-y-4 rounded-lg border border-border bg-surface p-5 shadow-card">
      <fieldset disabled={pendiente} className="space-y-4">
        <legend className="font-semibold">{empresa ? "Datos de la empresa" : "Crear la empresa"}</legend>
        {!empresa && (
          <p className="text-sm text-text-2">
            Todavía no hay una empresa configurada. Con estos datos queda creada, y las unidades,
            categorías y formas de pago se asocian a ella.
          </p>
        )}
        <div className="space-y-1">
          <Label htmlFor="nombre-empresa">Nombre * </Label>
          <Input id="nombre-empresa" name="nombre" required autoComplete="organization"
            ref={campoNombre} defaultValue={estado.nombre ?? empresa?.nombre}
            className={CAMPO} aria-invalid={Boolean(estado.errorNombre)}
            aria-describedby={estado.errorNombre ? "error-nombre-empresa" : undefined} />
          {estado.errorNombre && <p id="error-nombre-empresa" role="alert" className="text-sm text-coral-strong">{estado.errorNombre}</p>}
        </div>
        <div className="space-y-1">
          <Label htmlFor="nombre-fantasia">Nombre de fantasía</Label>
          <Input id="nombre-fantasia" name="nombreFantasia" autoComplete="organization"
            defaultValue={estado.nombreFantasia ?? empresa?.nombreFantasia ?? ""}
            className={CAMPO} aria-describedby="ayuda-nombre-fantasia" />
          <p id="ayuda-nombre-fantasia" className="text-sm text-text-2">Con el que se conoce al negocio, si difiere de la razón social.</p>
        </div>
        <div className="space-y-1">
          <Label htmlFor="razon-social">Razón social</Label>
          <Input id="razon-social" name="razonSocial" autoComplete="organization"
            defaultValue={estado.razonSocial ?? empresa?.razonSocial ?? ""}
            className={CAMPO} aria-describedby="ayuda-razon-social" />
          <p id="ayuda-razon-social" className="text-sm text-text-2">La denominación legal completa.</p>
        </div>
        <div className="space-y-1">
          <Label htmlFor="cuit-empresa">CUIT</Label>
          <Input id="cuit-empresa" name="cuit" inputMode="numeric" pattern="\d{11}" maxLength={11}
            autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            ref={campoCuit} defaultValue={estado.cuit ?? empresa?.cuit ?? ""} className={CAMPO}
            aria-invalid={Boolean(estado.errorCuit)}
            aria-describedby={estado.errorCuit ? "error-cuit-empresa ayuda-cuit-empresa" : "ayuda-cuit-empresa"} />
          <p id="ayuda-cuit-empresa" className="text-sm text-text-2">11 dígitos, sin guiones.</p>
          {estado.errorCuit && <p id="error-cuit-empresa" role="alert" className="text-sm text-coral-strong">{estado.errorCuit}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={pendiente} className="min-h-12">
            {pendiente ? "Guardando…" : "Guardar"}
          </Button>
          <Link href="/administracion/empresa" className="inline-flex min-h-11 items-center text-sm text-purple underline">
            Cancelar
          </Link>
        </div>
      </fieldset>
      {estado.error && <Alerta>{estado.error}</Alerta>}
      <p role="status" className="text-sm text-green">{estado.guardado ? "Los datos de la empresa quedaron guardados." : ""}</p>
    </form>
  );
}
