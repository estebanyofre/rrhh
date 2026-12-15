"use client";

import { useActionState, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, KeyRound, Plus } from "lucide-react";
import { rotarConexion, type EstadoCrearConexion } from "@/app/(app)/miperfil/conexiones-mcp/acciones";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/DatePicker";
import { Label } from "@/components/ui/label";

/**
 * TK-85: el secreto de una conexión se muestra una sola vez, tal como sale
 * de crear o rotar, y solo vive en el estado de esta pantalla: nunca en la
 * URL, en almacenamiento ni en un registro. Copiarlo es responsabilidad de
 * quien crea la conexión; si se pierde, hay que rotarla.
 */
export function SecretoConexion({ secreto }: { readonly secreto: string }) {
  const idSecreto = useId();
  const [copiado, setCopiado] = useState(false);
  const [falloCopiado, setFalloCopiado] = useState(false);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(secreto);
      setCopiado(true);
      setFalloCopiado(false);
    } catch {
      setFalloCopiado(true);
      setCopiado(false);
    }
  };

  return (
    <div className="space-y-3">
      <Alerta>
        Copiá este secreto ahora y guardalo en el gestor de contraseñas de tu herramienta.
        Es la única vez que se muestra: si lo perdés, rotá la clave de la conexión.
      </Alerta>
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1 space-y-1.5">
          <Label htmlFor={idSecreto}>Secreto de la conexión</Label>
          <Input
            id={idSecreto}
            readOnly
            value={secreto}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className="font-mono"
            onFocus={(evento) => evento.currentTarget.select()}
          />
        </div>
        <Button type="button" variant="outline" size="sm" className="mt-6 min-h-10 gap-1.5" onClick={() => void copiar()}>
          {copiado ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
          {copiado ? "Copiado" : "Copiar"}
        </Button>
      </div>
      <span role="status" className="block text-sm text-text-2">
        {copiado && "Secreto copiado. Pegalo en tu herramienta MCP y conservalo en un lugar seguro."}
        {falloCopiado && "No se pudo copiar automáticamente. Seleccioná el secreto y copialo a mano."}
      </span>
    </div>
  );
}

export function FormularioCrearConexion({ accion, permisosDisponibles = [] }: {
  readonly accion: (estado: EstadoCrearConexion, formData: FormData) => Promise<EstadoCrearConexion>;
  readonly permisosDisponibles?: readonly string[];
}) {
  const [estado, crear, pendiente] = useActionState(accion, {});
  const [secretoDescartado, setSecretoDescartado] = useState(false);
  const router = useRouter();
  const idNombre = useId();
  const idIntegracion = useId();
  const idVencimiento = useId();
  const idAyudaVencimiento = useId();

  if (estado.secreto && !secretoDescartado) {
    return (
      <div className="space-y-4">
        <p role="status" className="text-sm font-medium text-green">La conexión quedó creada.</p>
        <SecretoConexion secreto={estado.secreto} />
        <Button
          type="button"
          size="lg"
          className="h-10"
          onClick={() => {
            setSecretoDescartado(true);
            router.refresh();
          }}
        >
          Ya lo guardé
        </Button>
      </div>
    );
  }

  return (
    <form action={crear} onSubmit={() => setSecretoDescartado(false)} className="space-y-4" aria-labelledby="titulo-crear-conexion">
      <h2 id="titulo-crear-conexion" className="text-lg font-semibold">Nueva conexión</h2>
      <p className="text-sm leading-relaxed text-text-2">
        Elegí solo los permisos de negocio que necesita tu herramienta. La conexión nunca
        supera los permisos que hoy tengas en la empresa activa.
      </p>
      <fieldset className="space-y-2">
        <legend className="font-medium">Permisos concedidos</legend>
        {permisosDisponibles.length === 0 ? (
          <p className="text-sm text-text-2">Tu perfil no tiene permisos operativos para conceder.</p>
        ) : permisosDisponibles.map((permiso) => (
          <label key={permiso} className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              name="permisos"
              value={permiso}
              defaultChecked={permiso === "feriados:administrar"}
            />
            <code className="font-mono">{permiso}</code>
          </label>
        ))}
      </fieldset>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="escritura" value="si" />
        Habilitar escritura
      </label>
      <p className="text-[13px] text-text-3">
        La escritura requiere fecha de vencimiento. Sin escritura, la conexión solo puede leer.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={idNombre}>
            Nombre de la conexión <span aria-hidden="true">*</span>
          </Label>
          <Input id={idNombre} name="nombre" required autoComplete="off" placeholder="Mi asistente" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={idIntegracion}>
            Integración <span aria-hidden="true">*</span>
          </Label>
          <Input id={idIntegracion} name="integracion" required autoComplete="off" placeholder="Claude, ChatGPT…" />
        </div>
      </div>
      <div className="max-w-xs space-y-1.5">
        <Label htmlFor={idVencimiento}>Vencimiento (opcional)</Label>
        <DatePicker
          id={idVencimiento}
          name="expiraEn"
          autoComplete="off"
          aria-describedby={idAyudaVencimiento}
        />
        <p id={idAyudaVencimiento} className="text-[13px] text-text-3">
          Si lo dejás vacío, la conexión no vence. La fecha elegida vence al finalizar ese día.
        </p>
      </div>
      {estado.error && <Alerta>{estado.error}</Alerta>}
      <Button type="submit" size="lg" className="h-10 gap-1.5" disabled={pendiente} aria-busy={pendiente}>
        <Plus size={16} aria-hidden="true" />
        {pendiente ? "Creando…" : "Crear conexión"}
      </Button>
    </form>
  );
}

export function AccionRotarConexion({ conexionId, nombre }: {
  readonly conexionId: string;
  readonly nombre: string;
}) {
  const [estado, rotar, pendiente] = useActionState(rotarConexion, {});
  const [secretoDescartado, setSecretoDescartado] = useState(false);
  const dialogo = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();
  const router = useRouter();
  const secretoVisible = estado.secreto && !secretoDescartado ? estado.secreto : null;

  const descartarSecreto = () => {
    if (!estado.secreto || secretoDescartado) return;
    setSecretoDescartado(true);
    router.refresh();
  };

  const cerrar = () => {
    dialogo.current?.close();
    descartarSecreto();
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="min-h-9 gap-1.5"
        onClick={() => dialogo.current?.showModal()}
      >
        <KeyRound size={16} aria-hidden="true" />
        Rotar clave
      </Button>
      <dialog
        ref={dialogo}
        aria-labelledby={idTitulo}
        onClose={descartarSecreto}
        className="m-auto w-[min(34rem,calc(100vw-2rem))] rounded-xl border border-border bg-surface p-0 text-text shadow-dialog backdrop:bg-dark/30"
      >
        <form action={rotar} onSubmit={() => setSecretoDescartado(false)} className="space-y-4 p-5">
          <input type="hidden" name="conexionId" value={conexionId} />
          <h2 id={idTitulo} className="text-xl font-semibold">Rotar clave de {nombre}</h2>
          <p className="text-sm text-text-2">
            Se genera un secreto nuevo y el actual deja de servir de inmediato. El nuevo se
            muestra una sola vez: guardalo antes de cerrar.
          </p>
          {estado.error && <Alerta>{estado.error}</Alerta>}
          {secretoVisible && <SecretoConexion secreto={secretoVisible} />}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              autoFocus={!secretoVisible}
              disabled={pendiente}
              onClick={cerrar}
            >
              {secretoVisible ? "Ya lo guardé" : "Cancelar"}
            </Button>
            {!secretoVisible && (
              <Button type="submit" variant="outline" className="min-h-11" disabled={pendiente}>
                {pendiente ? "Rotando…" : "Sí, rotar la clave"}
              </Button>
            )}
          </div>
        </form>
      </dialog>
    </>
  );
}
