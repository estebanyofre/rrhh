import { expect, it, vi } from "vitest";
import { unUsuario } from "@/testing/usuario";
import { DomainError } from "@/domain/shared/DomainError";
import { guardarCatalogo } from "./acciones";

const mocks = vi.hoisted(() => ({ actual: vi.fn(), editarCatalogo: vi.fn(), revalidatePath: vi.fn() }));
vi.mock("@/lib/container", () => ({ crearContenedor: () => ({ sesion: mocks, disciplina: mocks }) }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

const ESTADO = { error: null, guardada: false } as const;

function formulario(campos: Record<string, string>) {
  const form = new FormData();
  for (const [campo, valor] of Object.entries(campos)) form.set(campo, valor);
  return form;
}

it("UC-16: Admin guarda un tipo de falta con ambos indicadores y recorta el nombre", async () => {
  const admin = unUsuario({ perfil: "ADMIN" });
  mocks.actual.mockResolvedValue(admin);
  mocks.editarCatalogo.mockResolvedValue(undefined);

  const resultado = await guardarCatalogo("falta", "2", ESTADO, formulario({
    nombre: "  Enfermedad certificada  ", activo: "on", descuenta: "on", certificado: "on",
  }));

  expect(resultado).toEqual({ error: null, guardada: true });
  expect(mocks.editarCatalogo).toHaveBeenCalledWith(admin, "2", {
    tipo: "falta", nombre: "Enfermedad certificada", activo: true, descuenta: true, certificado: true,
  });
  expect(mocks.revalidatePath).toHaveBeenCalledWith("/disciplina/configuracion");
});

it("UC-16: RRHH guarda las cuatro combinaciones de descuenta y certificado", async () => {
  const rrhh = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(rrhh);
  mocks.editarCatalogo.mockClear();

  for (const descuenta of [true, false]) {
    for (const certificado of [true, false]) {
      const form = formulario({ nombre: "Motivo particular", activo: "on" });
      if (descuenta) form.set("descuenta", "on");
      if (certificado) form.set("certificado", "on");
      const resultado = await guardarCatalogo("falta", "3", ESTADO, form);
      expect(resultado).toEqual({ error: null, guardada: true });
      expect(mocks.editarCatalogo).toHaveBeenLastCalledWith(rrhh, "3", {
        tipo: "falta", nombre: "Motivo particular", activo: true, descuenta, certificado,
      });
    }
  }
});

it("UC-16: RRHH guarda un nivel de sanción con peso y vigencia numéricos", async () => {
  const rrhh = unUsuario({ perfil: "RRHH" });
  mocks.actual.mockResolvedValue(rrhh);
  mocks.editarCatalogo.mockResolvedValue(undefined);

  const resultado = await guardarCatalogo("nivel", "5", ESTADO, formulario({
    nombre: "Media ajustada", activo: "on", peso: "5", meses: "8",
  }));

  expect(resultado).toEqual({ error: null, guardada: true });
  expect(mocks.editarCatalogo).toHaveBeenCalledWith(rrhh, "5", {
    tipo: "nivel", nombre: "Media ajustada", activo: true, peso: 5, meses: 8,
  });
});

it("UC-16: sin disciplina:administrar no guarda y devuelve el motivo", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "JEFE_UNIDAD", unidades: [1] }));
  mocks.editarCatalogo.mockClear();

  const resultado = await guardarCatalogo("falta", "2", ESTADO, formulario({ nombre: "Enfermedad", activo: "on" }));

  expect(resultado).toEqual({ error: "No tenés permiso para editar los catálogos.", guardada: false });
  expect(mocks.editarCatalogo).not.toHaveBeenCalled();
});

it("UC-16: valida nombre, peso y vigencia antes de guardar", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "RRHH" }));
  mocks.editarCatalogo.mockClear();

  await expect(guardarCatalogo("falta", "2", ESTADO, formulario({ nombre: "   ", activo: "on" })))
    .resolves.toEqual({ error: "Completá el nombre del catálogo.", guardada: false });
  for (const peso of ["0", "32768", "1.5", "abc"]) {
    await expect(guardarCatalogo("nivel", "5", ESTADO, formulario({ nombre: "Media", activo: "on", peso, meses: "8" })))
      .resolves.toEqual({ error: "El peso de riesgo y la vigencia en meses deben ser enteros entre 1 y 32767.", guardada: false });
  }
  expect(mocks.editarCatalogo).not.toHaveBeenCalled();
});

it("UC-16: traduce el rechazo de PostgreSQL a un mensaje concreto", async () => {
  mocks.actual.mockResolvedValue(unUsuario({ perfil: "RRHH" }));
  mocks.editarCatalogo.mockRejectedValueOnce(new DomainError("DIS-CATALOGO-INVALIDO"));
  await expect(guardarCatalogo("nivel", "5", ESTADO, formulario({ nombre: "Media", peso: "5", meses: "8" })))
    .resolves.toMatchObject({ guardada: false, error: expect.stringContaining("Revisá el nombre") });

  mocks.editarCatalogo.mockRejectedValueOnce(new DomainError("AUT-FUERA-DE-ALCANCE"));
  await expect(guardarCatalogo("falta", "999", ESTADO, formulario({ nombre: "Enfermedad" })))
    .resolves.toMatchObject({ guardada: false, error: expect.stringContaining("ya no está disponible") });
});
