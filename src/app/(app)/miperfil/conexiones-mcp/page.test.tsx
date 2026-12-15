import { render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { DomainError } from "@/domain/shared/DomainError";
import { unUsuario } from "@/testing/usuario";
import ConexionesMcpPage from "./page";

/**
 * TK-85 · conexiones MCP propias: la pantalla lista solo las del actor,
 * ofrece crear con el único permiso piloto de lectura, muestra el endpoint
 * público configurado y queda cerrada sin configuración o sin permiso.
 */

const mocks = vi.hoisted(() => ({
  actual: vi.fn(),
  listarPropias: vi.fn(),
  listarEmpresa: vi.fn(),
  listarConfirmaciones: vi.fn(),
  configuracion: vi.fn(),
  refresh: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock("@/lib/container", () => ({
  crearContenedor: () => ({
    sesion: { actual: mocks.actual },
    conexionesMcp: {
      configuracion: mocks.configuracion, listarPropias: mocks.listarPropias,
      listarEmpresa: mocks.listarEmpresa,
      listarConfirmaciones: mocks.listarConfirmaciones,
    },
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
  useRouter: () => ({ refresh: mocks.refresh }),
}));

const conexionClave = {
  id: "9",
  nombre: "Mi asistente",
  integracion: "Claude",
  tipo: "CLAVE" as const,
  permite_escritura: false,
  permisos: ["feriados:administrar"],
  expira_en: new Date("2027-01-31T23:59:59.999Z"),
  ultimo_uso_en: null,
  creado_en: new Date("2026-12-01T12:00:00.000Z"),
};

beforeEach(() => {
  vi.resetAllMocks();
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "RRHH" }));
  mocks.configuracion.mockReturnValue({
    urlPublica: "https://mcp.rrhh.local/mcp",
    emisorSupabase: "https://proyecto.supabase.co/auth/v1",
    urlMetadata: "https://mcp.rrhh.local/.well-known/oauth-protected-resource/mcp",
  });
  mocks.listarPropias.mockResolvedValue([conexionClave]);
  mocks.listarEmpresa.mockResolvedValue([]);
  mocks.listarConfirmaciones.mockResolvedValue([]);
});

it("TK-85: RRHH ve sus conexiones, el endpoint configurado y el alta con solo feriados:administrar en lectura", async () => {
  render(await ConexionesMcpPage());

  expect(screen.getByRole("heading", { name: "Conexiones MCP" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Volver a Seguridad" }))
    .toHaveAttribute("href", "/miperfil/seguridad");
  expect(screen.getByText("https://mcp.rrhh.local/mcp")).toBeInTheDocument();
  expect(mocks.listarPropias).toHaveBeenCalledTimes(1);

  expect(screen.getByText("Mi asistente")).toBeInTheDocument();
  expect(screen.getAllByText("feriados:administrar").length).toBeGreaterThan(0);
  expect(screen.getByText("Solo lectura")).toBeInTheDocument();
  expect(screen.getByText("31/01/2027")).toBeInTheDocument();
  expect(screen.queryByLabelText("Secreto de la conexión")).not.toBeInTheDocument();

  // Alta: solo permisos operativos actuales del actor; escritura desmarcada por defecto.
  expect(screen.getByLabelText(/Nombre de la conexión/)).toBeInTheDocument();
  expect(screen.getByLabelText(/Integración/)).toBeInTheDocument();
  const vencimiento = screen.getByLabelText(/Vencimiento \(opcional\)/);
  expect(vencimiento).toHaveAttribute("type", "text");
  expect(vencimiento).toHaveAttribute("placeholder", "DD/MM/AAAA");
  expect(screen.getByText(/personal:leer/)).toBeInTheDocument();
  expect(screen.getByLabelText(/Habilitar escritura/)).not.toBeChecked();
  expect(screen.getByRole("button", { name: /Rotar clave/ })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Revocar/ })).toBeInTheDocument();
});

it("TK-85: una conexión OAuth se lista y se puede revocar, pero no rotar", async () => {
  mocks.listarPropias.mockResolvedValue([{
    ...conexionClave,
    id: "10",
    nombre: "Cliente OAuth",
    tipo: "OAUTH" as const,
    expira_en: null,
  }]);
  render(await ConexionesMcpPage());

  expect(screen.getByText("Cliente OAuth")).toBeInTheDocument();
  expect(screen.getByText("Sin vencimiento")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Rotar clave/ })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Revocar/ })).toBeInTheDocument();
});

it("TK-85: sin configuración explícita del transporte no se listan ni se ofrece el alta", async () => {
  mocks.configuracion.mockReturnValue(null);
  render(await ConexionesMcpPage());

  expect(screen.getByRole("heading", { name: "Conexiones MCP" })).toBeInTheDocument();
  expect(screen.getByText(/no están habilitadas/i)).toBeInTheDocument();
  expect(mocks.listarPropias).not.toHaveBeenCalled();
  expect(screen.queryByLabelText(/Nombre de la conexión/)).not.toBeInTheDocument();
});

it("TK-89 · RN-MCP-03: ADMIN ve conexiones ajenas de su empresa para revocar, sin rotar", async () => {
  const actor = unUsuario({ perfil: "ADMIN" });
  mocks.actual.mockResolvedValue(actor);
  mocks.listarEmpresa.mockResolvedValue([{
    ...conexionClave, id: "10", nombre: "Asistente de Ana", titular: "Ana Paz",
    usuario_id: "00000000-0000-4000-8000-000000000105",
  }]);
  render(await ConexionesMcpPage());

  expect(screen.getByRole("heading", { name: "Conexiones de la empresa" })).toBeInTheDocument();
  expect(screen.getByText(/Ana Paz/)).toBeInTheDocument();
  expect(screen.getByText("Asistente de Ana")).toBeInTheDocument();
  expect(mocks.listarEmpresa).toHaveBeenCalledExactlyOnceWith(actor);
});

it("TK-89 · RN-MCP-03: RRHH ve una confirmación pendiente con su resumen para aprobar o rechazar", async () => {
  mocks.listarConfirmaciones.mockResolvedValue([{
    id: 7,
    conexionId: 9,
    usuarioId: "00000000-0000-4000-8000-000000000104",
    solicitante: "Ana Paz",
    operacion: "registrar_baja",
    estado: "PENDIENTE",
    resumen: {
      empleadoId: 12, nombreCompleto: "Luis Ruiz", fechaEgreso: "2026-12-31", motivo: "Fin de contrato",
    },
    creadaEn: new Date("2026-12-13T12:00:00Z"),
    expiraEn: new Date("2026-12-13T12:30:00Z"),
    confirmadaEn: null,
  }]);
  render(await ConexionesMcpPage());

  expect(screen.getByRole("heading", { name: "Confirmaciones solicitadas por MCP" })).toBeInTheDocument();
  expect(screen.getByText("Baja de empleado")).toBeInTheDocument();
  expect(screen.getByText("Luis Ruiz")).toBeInTheDocument();
  expect(screen.getByText("Fin de contrato")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Aprobar/ })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Rechazar/ })).toBeInTheDocument();
});

it("TK-89 · RN-MCP-02: sin permisos operativos lista las propias pero no muestra alta", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "JEFE_UNIDAD", permisos: [] }));
  render(await ConexionesMcpPage());

  expect(screen.getByRole("heading", { name: "Mis conexiones" })).toBeInTheDocument();
  expect(screen.queryByLabelText(/Nombre de la conexión/)).not.toBeInTheDocument();
  expect(mocks.listarPropias).toHaveBeenCalledOnce();
});

it("TK-85 · RN-AUT-22: con la sesión pendiente redirige a verificar el doble factor", async () => {
  mocks.listarPropias.mockRejectedValue(new DomainError("AUT-SESION-PENDIENTE"));
  await expect(ConexionesMcpPage()).rejects.toThrowError("redirect:/login/verificar");
});

it("TK-85: sin sesión redirige al login", async () => {
  mocks.actual.mockResolvedValue(null);
  await expect(ConexionesMcpPage()).rejects.toThrowError("redirect:/login");
  expect(mocks.listarPropias).not.toHaveBeenCalled();
});
