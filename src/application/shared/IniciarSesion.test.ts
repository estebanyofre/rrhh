import { beforeEach, describe, expect, it, vi } from "vitest";
import { uuidDe } from "@/domain/shared/Ids";
import { unUsuario } from "@/testing/usuario";
import type { Autenticacion } from "./Autenticacion";
import { crearIniciarSesion } from "./IniciarSesion";

const id = uuidDe<"Usuario">("11111111-1111-4111-8111-111111111111");

function preparar() {
  const autenticacion: Autenticacion = {
    iniciarSesion: vi.fn(),
    cerrarSesion: vi.fn(),
    verificarInvitacion: vi.fn(),
    actualizarPassword: vi.fn(),
    actualizarPasswordRecuperada: vi.fn(),
    solicitarRecuperacion: vi.fn(),
  };
  const lector = { cargar: vi.fn() };
  return { iniciar: crearIniciarSesion(autenticacion, lector), autenticacion, lector };
}

beforeEach(() => vi.clearAllMocks());

describe("iniciar sesión", () => {
  it("UC-01: normaliza el correo y devuelve el contexto vigente del usuario", async () => {
    const { iniciar, autenticacion, lector } = preparar();
    vi.mocked(autenticacion.iniciarSesion).mockResolvedValue(id);
    const usuario = unUsuario({ perfil: "RRHH" });
    vi.mocked(lector.cargar).mockResolvedValue({ contexto: usuario, activo: true, perfilActivo: true });

    await expect(iniciar("  Persona@RRHH.Local ", "secreto")).resolves.toEqual({ tipo: "ok", usuario });
    expect(autenticacion.iniciarSesion).toHaveBeenCalledWith("persona@rrhh.local", "secreto");
    expect(lector.cargar).toHaveBeenCalledWith(id, null);
  });

  it("UC-01: con credenciales incorrectas no carga el contexto", async () => {
    const { iniciar, autenticacion, lector } = preparar();
    vi.mocked(autenticacion.iniciarSesion).mockResolvedValue(null);

    await expect(iniciar("persona@rrhh.local", "mala")).resolves.toEqual({ tipo: "credenciales" });
    expect(lector.cargar).not.toHaveBeenCalled();
  });

  it("UC-01: sin correo o sin contraseña no consulta al proveedor", async () => {
    const { iniciar, autenticacion } = preparar();

    await expect(iniciar("", "")).resolves.toEqual({ tipo: "datos" });
    expect(autenticacion.iniciarSesion).not.toHaveBeenCalled();
  });

  it("RN-AUT-02: una cuenta inactiva no entra y cierra la sesión recién abierta", async () => {
    const { iniciar, autenticacion, lector } = preparar();
    vi.mocked(autenticacion.iniciarSesion).mockResolvedValue(id);
    vi.mocked(lector.cargar).mockResolvedValue({
      contexto: unUsuario(),
      activo: false,
      perfilActivo: true,
    });

    await expect(iniciar("persona@rrhh.local", "secreto")).resolves.toEqual({ tipo: "sin-acceso" });
    expect(autenticacion.cerrarSesion).toHaveBeenCalledOnce();
  });
});
