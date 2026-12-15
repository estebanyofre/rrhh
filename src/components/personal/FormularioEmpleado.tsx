"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { OpcionesAltaEmpleado } from "@/application/personal/ConsultarOpcionesAlta";
import type { CampoOpcionalEmpleado, DatosOpcionalesEmpleado } from "@/application/personal/DatosOpcionalesEmpleado";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/DatePicker";
import { Label } from "@/components/ui/label";

export interface EstadoAltaEmpleado {
  readonly datos?: Record<"nombres" | "apellido" | "dni" | "fechaIngreso" | "unidad" | "categoria" | "formaPago", string>
    & DatosOpcionalesEmpleado;
  readonly error?: string;
  readonly creado?: boolean;
  /** Legajo creado, para continuar directo a configurar su horario (UC-41). */
  readonly creadoId?: number;
}

const gruposOpcionales: readonly {
  titulo: string;
  campos: readonly { nombre: CampoOpcionalEmpleado; etiqueta: string; tipo?: "date" | "email" | "tel"; longitud?: number }[];
}[] = [
  { titulo: "Datos personales adicionales", campos: [
    { nombre: "cuitCuil", etiqueta: "CUIT/CUIL (11 dígitos)", longitud: 11 },
    { nombre: "fechaNacimiento", etiqueta: "Fecha de nacimiento", tipo: "date" },
  ] },
  { titulo: "Domicilio y contacto", campos: [
    { nombre: "calle", etiqueta: "Calle" }, { nombre: "numero", etiqueta: "Número" },
    { nombre: "pisoDepartamento", etiqueta: "Piso o departamento" },
    { nombre: "localidad", etiqueta: "Localidad" }, { nombre: "provincia", etiqueta: "Provincia" },
    { nombre: "codigoPostal", etiqueta: "Código postal" },
    { nombre: "telefono", etiqueta: "Teléfono", tipo: "tel" },
    { nombre: "email", etiqueta: "Correo electrónico", tipo: "email" },
  ] },
  { titulo: "Datos bancarios", campos: [
    { nombre: "banco", etiqueta: "Banco" }, { nombre: "cbu", etiqueta: "CBU (22 dígitos)", longitud: 22 },
    { nombre: "aliasBancario", etiqueta: "Alias bancario" },
  ] },
];

export function FormularioEmpleado({ accion, opciones, inicial }: {
  readonly accion: (estado: EstadoAltaEmpleado, datos: FormData) => Promise<EstadoAltaEmpleado>;
  readonly opciones?: OpcionesAltaEmpleado;
  readonly inicial?: Pick<NonNullable<EstadoAltaEmpleado["datos"]>, "nombres" | "apellido" | "dni"> & DatosOpcionalesEmpleado;
}) {
  const [estado, guardar, pendiente] = useActionState(accion, {});
  const selectores = [
    { campo: "unidad", etiqueta: "Unidad de negocio", lista: opciones?.unidades ?? [] },
    { campo: "categoria", etiqueta: "Categoría", lista: opciones?.categorias ?? [] },
    { campo: "formaPago", etiqueta: "Forma de pago", lista: opciones?.formasPago ?? [] },
  ] as const;
  return (
    <form action={guardar} aria-labelledby="titulo-alta-empleado" className="max-w-2xl space-y-6">
      <fieldset disabled={pendiente} className="space-y-4 rounded-lg border bg-surface p-5">
        <legend className="px-2 font-semibold">Datos personales</legend>
        <div className="space-y-1">
          <Label htmlFor="empleado-nombres">Nombres</Label>
          <Input id="empleado-nombres" name="nombres" required defaultValue={estado.datos?.nombres ?? inicial?.nombres} className="min-h-12 text-base" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="empleado-apellido">Apellido</Label>
          <Input id="empleado-apellido" name="apellido" required defaultValue={estado.datos?.apellido ?? inicial?.apellido} className="min-h-12 text-base" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="empleado-dni">DNI (8 dígitos)</Label>
          <Input id="empleado-dni" name="dni" inputMode="numeric" pattern="[0-9]{8}" maxLength={8}
            required defaultValue={estado.datos?.dni ?? inicial?.dni} className="min-h-12 text-base" />
        </div>
      </fieldset>
      {opciones && <fieldset disabled={pendiente} className="space-y-4 rounded-lg border bg-surface p-5">
        <legend className="px-2 font-semibold">Ingreso y asignaciones iniciales</legend>
        <div className="space-y-1">
          <Label htmlFor="empleado-ingreso">Fecha de ingreso</Label>
          <DatePicker id="empleado-ingreso" name="fechaIngreso" required defaultValue={estado.datos?.fechaIngreso}
            className="min-h-12 text-base" />
        </div>
        {selectores.map(({ campo, etiqueta, lista }) => (
          <div className="space-y-1" key={campo}>
            <Label htmlFor={`empleado-${campo}`}>{etiqueta}</Label>
            <select id={`empleado-${campo}`} name={campo} required defaultValue={estado.datos?.[campo] ?? ""}
              className="min-h-12 w-full rounded-sm border border-border-control bg-surface px-3 text-base">
              <option value="">Seleccioná una opción</option>
              {lista.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
            </select>
          </div>
        ))}
      </fieldset>}
      {gruposOpcionales.map(({ titulo, campos }) => (
        <fieldset key={titulo} disabled={pendiente} className="space-y-4 rounded-lg border bg-surface p-5">
          <legend className="px-2 font-semibold">{titulo} (opcional)</legend>
          {campos.map(({ nombre, etiqueta, tipo, longitud }) => (
            <div key={nombre} className="space-y-1">
              <Label htmlFor={`empleado-${nombre}`}>{etiqueta}</Label>
              <Input id={`empleado-${nombre}`} name={nombre} type={tipo} defaultValue={estado.datos?.[nombre] ?? inicial?.[nombre]}
                inputMode={longitud ? "numeric" : undefined} pattern={longitud ? `[0-9]{${longitud}}` : undefined}
                className="min-h-12 text-base" />
            </div>
          ))}
        </fieldset>
      ))}
      <div className="space-y-1 rounded-lg border bg-surface p-5">
        <Label htmlFor="empleado-observaciones">Observaciones (opcional)</Label>
        <textarea id="empleado-observaciones" name="observaciones" disabled={pendiente}
          defaultValue={estado.datos?.observaciones ?? inicial?.observaciones} className="min-h-24 w-full rounded-sm border border-border-control px-3 py-2" />
      </div>
      {estado.error && <Alerta>{estado.error}</Alerta>}
      <div className="flex flex-wrap items-center gap-3">
        {opciones && <Button type="submit" disabled={pendiente} className="min-h-12">
          {pendiente ? "Guardando…" : "Crear legajo"}
        </Button>}
        {opciones && <Button type="submit" name="continuarHorario" value="1" variant="outline" disabled={pendiente} className="min-h-12">
          {pendiente ? "Guardando…" : "Crear legajo y configurar horario"}
        </Button>}
        {!opciones && <Button type="submit" disabled={pendiente} className="min-h-12">
          {pendiente ? "Guardando…" : "Guardar cambios"}
        </Button>}
      </div>
      <p role="status" className="text-sm text-green">
        {estado.creado ? "Legajo creado con sus asignaciones iniciales. " : ""}
        {estado.creado && estado.creadoId
          ? <Link href={`/personal/empleados/${estado.creadoId}/horario`} className="text-purple underline">
              Configurar horario
            </Link>
          : ""}
      </p>
    </form>
  );
}
