import { describe, expect, it } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { idDe } from "@/domain/shared/Ids";
import {
  crearDarDeBajaEquipo,
  crearEditarDeposito,
  crearGuardarArticulo,
  crearRegistrarDeposito,
  crearRegistrarEntrega,
  crearRegistrarDevolucion,
  type ComandoEntrega,
  type RegistroEntregas,
} from "./GestionarEntregas";

class RegistroFalso implements RegistroEntregas {
  depositos: unknown[] = [];
  articulos: unknown[] = [];
  entregas: ComandoEntrega[] = [];
  entregaId = 0;

  async crearDeposito(_actor: never, comando: unknown) { this.depositos.push(comando); }
  async editarDeposito(_actor: never, comando: unknown) { this.depositos.push(comando); }
  async guardarArticulo(_actor: never, comando: unknown) { this.articulos.push(comando); }
  async desactivarArticulo() {}
  async desactivarDeposito() {}
  async registrarEquipo() {}
  async darDeBajaEquipo(_actor: never, equipoId: number) { this.depositos.push({ bajaEquipo: equipoId }); }
  async moverStock() {}
  async registrarEntrega(_actor: never, comando: ComandoEntrega) {
    this.entregas.push(comando);
    return ++this.entregaId;
  }
  async registrarDevolucion() {}
}

const entrega = (): ComandoEntrega => ({
  empleadoId: idDe<"Empleado">(7),
  fecha: "2026-03-10",
  claveIdempotencia: "clave-1",
  lineas: [{
    articuloId: 3, varianteId: 11, depositoId: 1, equipoId: null, cantidad: 1,
    tipo: "INICIAL" as const, motivo: null, reiniciaPlazo: false,
  }],
});

describe("UC-49: registrar una entrega exige equipos:operar", () => {
  it("Admin y RRHH registran; Finanzas y Jefe no", async () => {
    const registro = new RegistroFalso();
    const caso = crearRegistrarEntrega(registro as never);
    await expect(caso(unUsuario({ perfil: "FINANZAS" }), entrega())).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    await expect(caso(unUsuario({ perfil: "JEFE_UNIDAD" }), entrega())).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    await caso(unUsuario({ perfil: "RRHH" }), entrega());
    expect(registro.entregas).toHaveLength(1);
  });

  it("RN-EQU-02: valida las líneas antes de persistir", async () => {
    const registro = new RegistroFalso();
    const caso = crearRegistrarEntrega(registro as never);
    const invalida: ComandoEntrega = { ...entrega(), lineas: [{ ...entrega().lineas[0]!, cantidad: 0 }] };
    await expect(caso(unUsuario({ perfil: "ADMIN" }), invalida)).rejects.toMatchObject({ codigo: "EQU-CANTIDAD-INVALIDA" });
    expect(registro.entregas).toHaveLength(0);
  });
});

describe("UC-47: administrar depósitos y artículos exige equipos:administrar", () => {
  it("el empleado no puede crear un depósito", async () => {
    const registro = new RegistroFalso();
    const caso = crearRegistrarDeposito(registro as never);
    await expect(caso(unUsuario({ perfil: "EMPLEADO" }), { codigo: "CEN", nombre: "Central" }))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    await caso(unUsuario({ perfil: "RRHH" }), { codigo: "CEN", nombre: "Central" });
    expect(registro.depositos).toHaveLength(1);
  });

  it("el jefe no puede guardar artículos", async () => {
    const registro = new RegistroFalso();
    const caso = crearGuardarArticulo(registro as never);
    await expect(caso(unUsuario({ perfil: "JEFE_UNIDAD" }), {
      codigo: "REM", nombre: "Remera", unidadMedida: "UNIDADES" as const, seguimiento: "CANTIDAD" as const,
      requiereDevolucion: false, renovacionMeses: null, variantes: ["M", "L"],
    })).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  });
});

describe("UC-47: editar un depósito exige equipos:administrar", () => {
  it("RRHH edita; el empleado no", async () => {
    const registro = new RegistroFalso();
    const caso = crearEditarDeposito(registro as never);
    await expect(caso(unUsuario({ perfil: "EMPLEADO" }), { id: 1, codigo: "CEN", nombre: "Central" }))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    await caso(unUsuario({ perfil: "RRHH" }), { id: 1, codigo: "CEN", nombre: "Central nueva" });
    expect(registro.depositos).toHaveLength(1);
  });
});

describe("UC-47: dar de baja un equipo exige equipos:administrar", () => {
  it("RRHH da de baja; quien solo opera no", async () => {
    const registro = new RegistroFalso();
    const caso = crearDarDeBajaEquipo(registro as never);
    await expect(caso(unUsuario({ perfil: "JEFE_UNIDAD" }), 3, "obsoleto"))
      .rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
    await caso(unUsuario({ perfil: "RRHH" }), 3, "obsoleto");
    expect(registro.depositos).toHaveLength(1);
  });
});

describe("UC-50: la devolución exige equipos:operar", () => {
  it("Finanzas no puede registrar devoluciones", async () => {
    const registro = new RegistroFalso();
    const caso = crearRegistrarDevolucion(registro as never);
    await expect(caso(unUsuario({ perfil: "FINANZAS" }), {
      lineaId: 5, fecha: "2026-04-01", cantidad: 1, estado: "APTA" as const, depositoId: 1, motivo: null,
    })).rejects.toMatchObject({ codigo: "AUT-SIN-PERMISO" });
  });
});
