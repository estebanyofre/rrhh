import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { actualizarSesion } from "./actualizarSesion";

const { crearClienteSesion } = vi.hoisted(() => ({ crearClienteSesion: vi.fn() }));
vi.mock("./clienteSesion", () => ({ crearClienteSesion }));

function cliente(claims: { sub?: string } | null) {
  return {
    auth: {
      getClaims: async () => ({ data: claims ? { claims } : null, error: null }),
    },
  };
}

describe("renovación de sesión por petición", () => {
  it("propaga cookies y cabeceras de todas las escrituras y actualiza la petición", async () => {
    crearClienteSesion.mockImplementation((_url, _key, cookies) => ({
      auth: {
        getClaims: async () => {
          cookies.setAll([{ name: "primera", value: "uno", options: { httpOnly: true } }], {
            "Cache-Control": "private, no-store",
          });
          cookies.setAll([{ name: "segunda", value: "dos", options: { path: "/" } }], {});
          return { data: { claims: { sub: "11111111-1111-4111-8111-111111111111" } }, error: null };
        },
      },
    }));
    const solicitud = new NextRequest("http://localhost/administracion");
    const { respuesta, autenticado } = await actualizarSesion(
      solicitud,
      "http://localhost:54321",
      "publicable",
    );
    expect(respuesta.cookies.get("primera")?.value).toBe("uno");
    expect(respuesta.cookies.get("segunda")?.value).toBe("dos");
    expect(respuesta.headers.get("cache-control")).toBe("private, no-store");
    expect(solicitud.cookies.get("primera")?.value).toBe("uno");
    expect(solicitud.cookies.get("segunda")?.value).toBe("dos");
    expect(autenticado).toBe(true);
  });

  it("informa que no hay sesión cuando Auth no devuelve usuario", async () => {
    crearClienteSesion.mockReturnValue(cliente(null));
    const solicitud = new NextRequest("http://localhost/login");
    const { autenticado } = await actualizarSesion(solicitud, "http://localhost:54321", "publicable");
    expect(autenticado).toBe(false);
  });
});
