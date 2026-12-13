import { DomainError } from "@/domain/shared/DomainError";
import type { CodigoPermiso } from "@/domain/identidad/Permiso";
import type { EmpresaId, UsuarioId } from "@/domain/shared/Ids";
import type { ContextoUsuario } from "./ContextoUsuario";

export interface ConexionMcp {
  readonly usuarioId: UsuarioId;
  readonly empresaId: EmpresaId;
  readonly tipo: "OAUTH" | "CLAVE";
  readonly permisos: ReadonlySet<CodigoPermiso>;
  readonly escritura: boolean;
  readonly revocada: boolean;
  readonly venceEnMs: number | null;
}

interface IdentidadVigente {
  readonly contexto: ContextoUsuario;
  readonly activo: boolean;
  readonly perfilActivo: boolean;
}

function exigirMembresia(identidad: IdentidadVigente, empresa: EmpresaId): ContextoUsuario {
  const { contexto, activo, perfilActivo } = identidad;
  if (!activo || !perfilActivo || contexto.esSuperAdmin || contexto.perfil === null ||
      !contexto.sesionVerificada || contexto.empresaId !== empresa) {
    throw new DomainError("MCP-CONEXION-NO-AUTORIZADA");
  }
  return contexto;
}

// El adaptador debe autenticar la credencial y cargar ambos registros en cada llamada.
export function autorizarConexionMcp(
  conexion: ConexionMcp,
  identidad: IdentidadVigente,
  modo: "LECTURA" | "ESCRITURA",
  ahoraMs: number,
): ContextoUsuario {
  const actor = exigirMembresia(identidad, conexion.empresaId);
  const vence = conexion.venceEnMs;
  if (actor.id !== conexion.usuarioId || conexion.revocada || !Number.isFinite(ahoraMs) ||
      (vence !== null && (!Number.isFinite(vence) || vence <= ahoraMs)) ||
      (conexion.tipo === "CLAVE" && conexion.escritura && vence === null)) {
    throw new DomainError("MCP-CONEXION-NO-AUTORIZADA");
  }
  if (modo === "ESCRITURA" && !conexion.escritura) {
    throw new DomainError("MCP-ESCRITURA-NO-AUTORIZADA");
  }

  return {
    ...actor,
    permisos: new Set([...actor.permisos].filter((permiso) => conexion.permisos.has(permiso))),
  };
}

export function autorizarGestionConexionMcp(
  conexion: Pick<ConexionMcp, "usuarioId" | "empresaId">,
  identidad: IdentidadVigente,
): void {
  const actor = exigirMembresia(identidad, conexion.empresaId);
  if (actor.id !== conexion.usuarioId && actor.perfil !== "ADMIN") {
    throw new DomainError("MCP-CONEXION-NO-AUTORIZADA");
  }
}
