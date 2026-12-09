import { idDe } from "@/domain/shared/Ids";
import { crearContenedor } from "@/lib/container";

export async function GET(req: Request, { params }: RouteContext<"/disciplina/faltas/[id]/certificados/[adjunto]">) {
  const { id, adjunto } = await params;
  const { sesion, disciplina } = crearContenedor();
  const actor = await sesion.actual();
  const headers = { "Cache-Control": "private, no-store" };
  if (!actor?.permisos.has("disciplina:leer") || !/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id)) ||
      !/^[1-9]\d{0,18}$/.test(adjunto) || BigInt(adjunto) > 9223372036854775807n) {
    return new Response(null, { status: 404, headers });
  }
  const descargar = new URL(req.url).searchParams.get("descargar") === "1";
  const enlace = await disciplina.enlazarCertificado(actor, idDe<"Falta">(Number(id)), adjunto, descargar);
  return enlace
    ? new Response(null, { status: 302, headers: { ...headers, Location: enlace, "Referrer-Policy": "no-referrer" } })
    : new Response(null, { status: 404, headers });
}
