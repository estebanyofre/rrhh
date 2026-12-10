"use client";

import { useActionState, useEffect, useId, useState } from "react";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type ResultadoEdicionCatalogo = { readonly error: string | null; readonly guardada: boolean };

export interface DatosTipoFaltaCatalogo {
  readonly id: string;
  readonly codigo: string;
  readonly nombre: string;
  readonly activo: boolean;
  readonly descuenta: boolean;
  readonly certificado: boolean;
}

export interface DatosNivelSancionCatalogo {
  readonly id: string;
  readonly codigo: string;
  readonly nombre: string;
  readonly activo: boolean;
  readonly peso: number;
  readonly meses: number;
}

type AccionCatalogo = (estado: ResultadoEdicionCatalogo, form: FormData) => Promise<ResultadoEdicionCatalogo>;

const INICIAL: ResultadoEdicionCatalogo = { error: null, guardada: false };

function EditorTipoFalta({ datos, accion, alGuardar, alCancelar }: {
  readonly datos: DatosTipoFaltaCatalogo;
  readonly accion: AccionCatalogo;
  readonly alGuardar: () => void;
  readonly alCancelar: () => void;
}) {
  const [nombre, setNombre] = useState(datos.nombre);
  const [activo, setActivo] = useState(datos.activo);
  const [descuenta, setDescuenta] = useState(datos.descuenta);
  const [certificado, setCertificado] = useState(datos.certificado);
  const [estado, guardar, pendiente] = useActionState(accion, INICIAL);
  useEffect(() => {
    if (estado.guardada) alGuardar();
  }, [estado.guardada, alGuardar]);
  return (
    <form action={guardar} className="rounded-lg border bg-surface p-4">
      <fieldset disabled={pendiente} className="space-y-3">
        <legend className="font-medium">{datos.codigo}</legend>
        <label className="block">Nombre <Input name="nombre" required value={nombre} onChange={(evento) => setNombre(evento.target.value)} /></label>
        <label className="block"><input type="checkbox" name="activo" checked={activo} onChange={(evento) => setActivo(evento.target.checked)} /> Activo</label>
        <label className="block"><input type="checkbox" name="descuenta" checked={descuenta} onChange={(evento) => setDescuenta(evento.target.checked)} /> Descuenta sueldo si la falta no está justificada</label>
        <label className="block"><input type="checkbox" name="certificado" checked={certificado} onChange={(evento) => setCertificado(evento.target.checked)} /> Exige certificado al justificar</label>
        <div className="flex flex-wrap gap-2">
          <Button type="submit">{pendiente ? "Guardando…" : "Guardar"}</Button>
          <Button type="button" variant="outline" onClick={alCancelar}>Cancelar</Button>
        </div>
      </fieldset>
      {estado.error && <Alerta>{estado.error}</Alerta>}
    </form>
  );
}

function EditorNivelSancion({ datos, accion, alGuardar, alCancelar }: {
  readonly datos: DatosNivelSancionCatalogo;
  readonly accion: AccionCatalogo;
  readonly alGuardar: () => void;
  readonly alCancelar: () => void;
}) {
  const [nombre, setNombre] = useState(datos.nombre);
  const [activo, setActivo] = useState(datos.activo);
  const [peso, setPeso] = useState(String(datos.peso));
  const [meses, setMeses] = useState(String(datos.meses));
  const [estado, guardar, pendiente] = useActionState(accion, INICIAL);
  useEffect(() => {
    if (estado.guardada) alGuardar();
  }, [estado.guardada, alGuardar]);
  return (
    <form action={guardar} className="rounded-lg border bg-surface p-4">
      <fieldset disabled={pendiente} className="space-y-3">
        <legend className="font-medium">{datos.codigo}</legend>
        <label className="block">Nombre <Input name="nombre" required value={nombre} onChange={(evento) => setNombre(evento.target.value)} /></label>
        <label className="block"><input type="checkbox" name="activo" checked={activo} onChange={(evento) => setActivo(evento.target.checked)} /> Activo</label>
        <label className="block">Peso de riesgo <Input type="number" name="peso" min={1} max={32767} required value={peso} onChange={(evento) => setPeso(evento.target.value)} /></label>
        <label className="block">Vigencia en meses <Input type="number" name="meses" min={1} max={32767} required value={meses} onChange={(evento) => setMeses(evento.target.value)} /></label>
        <div className="flex flex-wrap gap-2">
          <Button type="submit">{pendiente ? "Guardando…" : "Guardar"}</Button>
          <Button type="button" variant="outline" onClick={alCancelar}>Cancelar</Button>
        </div>
      </fieldset>
      {estado.error && <Alerta>{estado.error}</Alerta>}
    </form>
  );
}

type PropsCatalogo =
  | { readonly tipo: "falta"; readonly datos: DatosTipoFaltaCatalogo }
  | { readonly tipo: "nivel"; readonly datos: DatosNivelSancionCatalogo };

function resumenDe({ tipo, datos }: PropsCatalogo): string {
  if (tipo === "falta") {
    return `${datos.nombre} · ${datos.activo ? "Activo" : "Inactivo"} · ${datos.descuenta ? "Descuenta sueldo si no está justificada" : "No descuenta sueldo"} · ${datos.certificado ? "Exige certificado al justificar" : "No exige certificado"}`;
  }
  return `${datos.nombre} · ${datos.activo ? "Activo" : "Inactivo"} · Peso de riesgo ${datos.peso} · Vigencia ${datos.meses} ${datos.meses === 1 ? "mes" : "meses"}`;
}

export function FormularioCatalogo(props: PropsCatalogo & { readonly accion: AccionCatalogo }) {
  const [editando, setEditando] = useState(false);
  const [confirmado, setConfirmado] = useState(false);
  const [sesion, setSesion] = useState(0);
  const editorId = useId();
  const { accion, datos } = props;

  if (editando) {
    return (
      <div id={editorId}>
        {props.tipo === "falta" ? (
          <EditorTipoFalta
            key={sesion}
            datos={datos as DatosTipoFaltaCatalogo}
            accion={accion}
            alGuardar={() => { setEditando(false); setConfirmado(true); }}
            alCancelar={() => setEditando(false)}
          />
        ) : (
          <EditorNivelSancion
            key={sesion}
            datos={datos as DatosNivelSancionCatalogo}
            accion={accion}
            alGuardar={() => { setEditando(false); setConfirmado(true); }}
            alCancelar={() => setEditando(false)}
          />
        )}
      </div>
    );
  }

  return (
    <div id={editorId} className="flex flex-wrap items-center gap-3 rounded-lg border bg-surface p-4">
      <span className="font-medium">{datos.codigo}</span>
      <span className="text-sm text-muted-foreground">{resumenDe(props)}</span>
      <span className="ms-auto flex items-center gap-3">
        {confirmado && <span role="status" className="text-sm">Cambios guardados.</span>}
        <Button
          type="button"
          variant="outline"
          aria-label={`Editar ${datos.codigo}`}
          aria-expanded={editando}
          aria-controls={editorId}
          onClick={() => { setSesion((actual) => actual + 1); setConfirmado(false); setEditando(true); }}
        >
          Editar
        </Button>
      </span>
    </div>
  );
}
