import { describe, expect, it, vi } from "vitest";
import { ApiArgentinaDatosFeriados } from "./ApiArgentinaDatosFeriados";

const respuestaJson = (cuerpo: unknown, estado = 200) => new Response(JSON.stringify(cuerpo), {
  status: estado,
  headers: { "content-type": "application/json" },
});

/** TK-103 · UC-102: adaptador HTTP contra la API pública de feriados (sin red en tests). */
describe("TK-103 · UC-102 (adapter): ApiArgentinaDatosFeriados", () => {
  it("mapea inamovible/trasladable a feriado nacional y puente a día no laborable", async () => {
    const buscar = vi.fn(async () => respuestaJson([
      { fecha: "2027-01-01", nombre: "Año Nuevo", tipo: "inamovible" },
      { fecha: "2027-04-02", nombre: "Malvinas", tipo: "trasladable" },
      { fecha: "2027-06-17", nombre: "Puente turístico", tipo: "puente" },
    ]));
    const fuente = new ApiArgentinaDatosFeriados({
      urlBase: "https://ejemplo.test/v1/feriados", buscar,
    });
    await expect(fuente.obtener(2027)).resolves.toEqual({
      dias: [
        { fecha: "2027-01-01", nombre: "Año Nuevo", tipo: "FERIADO_NACIONAL" },
        { fecha: "2027-04-02", nombre: "Malvinas", tipo: "FERIADO_NACIONAL" },
        { fecha: "2027-06-17", nombre: "Puente turístico", tipo: "DIA_NO_LABORABLE" },
      ],
      avisos: [],
    });
    expect(buscar).toHaveBeenCalledWith(
      "https://ejemplo.test/v1/feriados/2027",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("ignora con aviso los tipos desconocidos y las filas sin fecha o nombre válidos", async () => {
    const fuente = new ApiArgentinaDatosFeriados({
      urlBase: "https://ejemplo.test/v1/feriados",
      buscar: async () => respuestaJson([
        { fecha: "2027-06-20", nombre: "Especial provincial", tipo: "provincial" },
        { fecha: "no-es-fecha", nombre: "Roto", tipo: "inamovible" },
        { fecha: "2027-07-09", nombre: "  ", tipo: "inamovible" },
        { fecha: "2027-05-01", nombre: "Día del Trabajador", tipo: "INAMOVIBLE" },
      ]),
    });
    const resultado = await fuente.obtener(2027);
    expect(resultado.dias).toEqual([
      { fecha: "2027-05-01", nombre: "Día del Trabajador", tipo: "FERIADO_NACIONAL" },
    ]);
    expect(resultado.avisos).toHaveLength(3);
  });

  it("acepta el envoltorio { feriados: [...] } además del arreglo directo", async () => {
    const fuente = new ApiArgentinaDatosFeriados({
      urlBase: "https://ejemplo.test/v1/feriados",
      buscar: async () => respuestaJson({ feriados: [{ fecha: "2027-01-01", nombre: "Año Nuevo", tipo: "inamovible" }] }),
    });
    await expect(fuente.obtener(2027)).resolves.toMatchObject({
      dias: [{ fecha: "2027-01-01" }],
    });
  });

  it.each([
    ["estado HTTP de error", async () => respuestaJson({ error: "no" }, 500)],
    ["JSON que no es un arreglo de días", async () => respuestaJson({ otra: true })],
    ["fecha de red caída", async () => { throw new TypeError("fetch failed"); }],
  ])("%s responde FER-IMPORTACION-NO-DISPONIBLE", async (_titulo, buscar) => {
    const fuente = new ApiArgentinaDatosFeriados({ urlBase: "https://ejemplo.test/v1/feriados", buscar });
    await expect(fuente.obtener(2027))
      .rejects.toMatchObject({ codigo: "FER-IMPORTACION-NO-DISPONIBLE" });
  });

  it("JSON inválido responde FER-IMPORTACION-NO-DISPONIBLE", async () => {
    const fuente = new ApiArgentinaDatosFeriados({
      urlBase: "https://ejemplo.test/v1/feriados",
      buscar: async () => new Response("no es json", { status: 200 }),
    });
    await expect(fuente.obtener(2027))
      .rejects.toMatchObject({ codigo: "FER-IMPORTACION-NO-DISPONIBLE" });
  });

  it("el timeout corta la espera y responde FER-IMPORTACION-NO-DISPONIBLE", async () => {
    const buscar = (_url: string, init?: { signal?: AbortSignal }) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => {
        reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
      });
    });
    const fuente = new ApiArgentinaDatosFeriados({
      urlBase: "https://ejemplo.test/v1/feriados", buscar, timeoutMs: 10,
    });
    await expect(fuente.obtener(2027))
      .rejects.toMatchObject({ codigo: "FER-IMPORTACION-NO-DISPONIBLE" });
  });
});
