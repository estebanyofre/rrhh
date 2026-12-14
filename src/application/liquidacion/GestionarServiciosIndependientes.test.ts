import { expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import {
  crearGuardarValidacionServicio,
  crearRegistrarPagoServicio,
} from "./GestionarServiciosIndependientes";

const empleadoId = idDe<"Empleado">(7);

it("TK-75 · UC-92 · RN-MIX-01: la validación exige personal:escribir y fuente registrada", async () => {
  const guardar = vi.fn(async () => undefined);
  await expect(crearGuardarValidacionServicio({ guardar })(unUsuario({ permisos: [] }), empleadoId, {
    vigenteDesde: "2026-01-01", fuente: "Estudio", validadoPor: null, motivo: null,
  })).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  expect(guardar).not.toHaveBeenCalled();

  await expect(crearGuardarValidacionServicio({ guardar })(unUsuario({ perfil: "RRHH" }), empleadoId, {
    vigenteDesde: "2026-01-01", fuente: "  ", validadoPor: null, motivo: null,
  })).rejects.toMatchObject({ codigo: "MIX-FUENTE-REQUERIDA" });
  expect(guardar).not.toHaveBeenCalled();
});

it("TK-75 · UC-92: RRHH guarda la validación con la fuente del estudio", async () => {
  const guardar = vi.fn(async () => undefined);
  const rrhh = unUsuario({ perfil: "RRHH" });
  await crearGuardarValidacionServicio({ guardar })(rrhh, empleadoId, {
    vigenteDesde: "2026-01-01", fuente: " Dictamen estudio 2026-01 ", validadoPor: "Estudio LP", motivo: " Servicio genuino ",
  });
  expect(guardar).toHaveBeenCalledExactlyOnceWith(rrhh, empleadoId, {
    vigenteDesde: "2026-01-01", fuente: "Dictamen estudio 2026-01", validadoPor: "Estudio LP", motivo: "Servicio genuino",
  });
});

it("TK-75 · UC-93 · RN-MIX-03: el pago de servicio exige servicios:registrar, importe positivo y comprobante", async () => {
  const registrar = vi.fn(async () => undefined);
  const rrhh = unUsuario({ perfil: "RRHH" });
  const datos = {
    empleadoId, fecha: "2026-03-05", importeCentavos: 150000,
    comprobanteTipo: "FACTURA_C", comprobanteNumero: "00001-00000042", concepto: "Desarrollo",
  };
  await expect(crearRegistrarPagoServicio({ registrar })(unUsuario({ permisos: [] }), datos))
    .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  await expect(crearRegistrarPagoServicio({ registrar })(rrhh, { ...datos, importeCentavos: 0 }))
    .rejects.toMatchObject({ codigo: "MIX-IMPORTE-INVALIDO" });
  await expect(crearRegistrarPagoServicio({ registrar })(rrhh, { ...datos, comprobanteNumero: " " }))
    .rejects.toMatchObject({ codigo: "SER-COMPROBANTE-REQUERIDO" });
  expect(registrar).not.toHaveBeenCalled();

  await crearRegistrarPagoServicio({ registrar })(rrhh, datos);
  expect(registrar).toHaveBeenCalledExactlyOnceWith(rrhh, datos);
});
