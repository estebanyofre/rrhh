import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";

export async function GET(_: Request, { params }: RouteContext<"/personal/empleados/[id]/documentos/[documento]">) {
  const { id, documento } = await params;
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
  if (!actor?.permisos.has("personal:leer") || !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id)) ||
      !/^[1-9]\d{0,18}$/.test(documento) || BigInt(documento) > 9223372036854775807n) {
    return new Response(null, { status: 404, headers });
  }
  const enlace = await personal.descargarDocumentoLegajo(actor, idDe<"Empleado">(Number(id)), documento);
  return enlace
    ? new Response(null, { status: 302, headers: { ...headers, Location: enlace } })
    : new Response(null, { status: 404, headers });
}
