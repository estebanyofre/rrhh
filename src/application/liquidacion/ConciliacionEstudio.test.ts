import { expect, it, vi } from "vitest";
import { idDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import {
  crearExportarConciliacion,
  crearImportarResultadosEstudio,
  crearRegistrarRectificativa,
} from "./ConciliacionEstudio";

const periodoId = idDe<"PeriodoLiquidacion">(3);
const datos = {
  empresaCuit: "30712345678",
  periodo: "2026-03",
  anio: 2026,
  mes: 3,
  estadoPlanilla: "PAGADA" as const,
  lineas: [{
    legajo: "A001", empleado: "Torres, Ana", categoria: "Administrativo",
    porcentajeRd: 10000, porcentajeMt: 0,
    brutaCentavos: 1000000, faltasCentavos: 0, aportesCentavos: 170000,
    ajustesCentavos: 0, netoRdCentavos: 830000, monotributoCentavos: 0, netoCentavos: 830000,
  }],
};

it("TK-76 · UC-94 · RN-CON-01: exportar exige conciliacion:exportar", async () => {
  const obtenerDatos = vi.fn(async () => datos);
  const guardarExportacion = vi.fn(async () => ({ version: 1, huella: "b".repeat(64), repetida: false }));
  await expect(crearExportarConciliacion({ obtenerDatos, guardarExportacion })(unUsuario({ permisos: [] }), periodoId))
    .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  expect(obtenerDatos).not.toHaveBeenCalled();
});

it("TK-76 · UC-94: exporta el CSV v1 y registra la versión", async () => {
  const obtenerDatos = vi.fn(async () => datos);
  const guardarExportacion = vi.fn(async (_actor: unknown, _periodo: unknown, contenido: string) => {
    expect(contenido).toContain("30712345678;2026-03;A001");
    return { version: 2, huella: "a".repeat(64), repetida: true };
  });
  const rrhh = unUsuario({ perfil: "RRHH" });
  const resultado = await crearExportarConciliacion({ obtenerDatos, guardarExportacion })(rrhh, periodoId);
  expect(resultado.nombreArchivo).toBe("conciliacion-2026-03-v2.csv");
  expect(resultado.repetida).toBe(true);
  expect(resultado.contenido).toContain("30712345678;2026-03;A001");
});

const archivoOk = [
  "empresa_cuit;periodo;legajo;neto_oficial_centavos;aportes_oficial_centavos;estado;constancia_numero;observacion",
  "30712345678;2026-03;A001;830000;170000;OK;123456789012;",
].join("\n");

it("TK-76 · UC-95 · RN-CON-02: importar exige conciliacion:importar y valida empresa y período del archivo", async () => {
  const obtenerDatos = vi.fn(async () => datos);
  const registrar = vi.fn(async () => ({ importacionId: 1, repetida: false, filas: 1 }));
  const rrhh = unUsuario({ perfil: "RRHH" });
  await expect(crearImportarResultadosEstudio({ obtenerDatos, registrar })(unUsuario({ permisos: [] }), periodoId, archivoOk))
    .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  await expect(crearImportarResultadosEstudio({ obtenerDatos, registrar })(rrhh, periodoId, archivoOk.replace("30712345678", "30000000007")))
    .rejects.toMatchObject({ codigo: "CON-EMPRESA-INCORRECTA" });
  await expect(crearImportarResultadosEstudio({ obtenerDatos, registrar })(rrhh, periodoId, archivoOk.replace("2026-03", "2026-04")))
    .rejects.toMatchObject({ codigo: "CON-PERIODO-INCORRECTO" });
  expect(registrar).not.toHaveBeenCalled();

  await expect(crearImportarResultadosEstudio({ obtenerDatos, registrar })(rrhh, periodoId, archivoOk))
    .resolves.toMatchObject({ repetida: false, filas: 1 });
  expect(registrar).toHaveBeenCalledTimes(1);
});

it("TK-76 · UC-96 · RN-CON-04: la rectificativa exige permiso y motivo", async () => {
  const registrar = vi.fn(async () => undefined);
  const rrhh = unUsuario({ perfil: "RRHH" });
  await expect(crearRegistrarRectificativa({ registrar })(rrhh, 9, 100, "  "))
    .rejects.toMatchObject({ codigo: "CON-MOTIVO-REQUERIDO" });
  expect(registrar).not.toHaveBeenCalled();
  await crearRegistrarRectificativa({ registrar })(rrhh, 9, -100, " Diferencia de aportes ");
  expect(registrar).toHaveBeenCalledExactlyOnceWith(rrhh, 9, -100, "Diferencia de aportes");
});
