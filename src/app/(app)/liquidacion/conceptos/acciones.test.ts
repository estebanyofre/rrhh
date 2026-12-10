import { beforeEach, expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { cargarTasa } from "./acciones";

const mocks = vi.hoisted(() => ({
  actual: vi.fn(),
  cargarTasaConcepto: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/container", () => ({
  crearContenedor: () => ({ sesion: mocks, liquidacion: mocks }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "FINANZAS" }));
});

function formulario(tasa: string) {
  const form = new FormData();
  form.set("conceptoId", "7");
  form.set("tasa", tasa);
  form.set("vigencia", "2027-01");
  return form;
}

it("RN-LIQ-05: la acción informa la vigencia retroactiva después de guardar", async () => {
  mocks.cargarTasaConcepto.mockResolvedValueOnce(true);
  await expect(cargarTasa({}, formulario("11"))).resolves.toEqual({ guardada: true, retroactiva: true });
});

it.each([["11,125", 11125], ["0.001", 1], ["100", 100000]])(
  "UC-28: convierte el porcentaje %s a %i milésimas en el límite de presentación",
  async (texto, milésimas) => {
    await expect(cargarTasa({}, formulario(texto))).resolves.toEqual({ guardada: true });
    expect(mocks.cargarTasaConcepto).toHaveBeenCalledWith(expect.anything(), 7, milésimas, "2027-01-01");
  },
);

it.each(["", "10,1234", "1e2", "-1"])(
  "UC-28: rechaza la tasa textual inválida %s antes de acceder al registro",
  async (texto) => {
    await expect(cargarTasa({}, formulario(texto))).resolves.toMatchObject({ error: expect.any(String) });
    expect(mocks.cargarTasaConcepto).not.toHaveBeenCalled();
  },
);
