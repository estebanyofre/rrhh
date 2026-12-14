import { autorizarConexionMcp, type ConexionMcp } from "@/application/shared/AutorizarConexionMcp";
import type { LectorContextoUsuario } from "@/application/shared/ResolverSesion";
import { DomainError } from "@/domain/shared/DomainError";
import { huellaClaveMcp } from "./claveMcp";
import type { TokenOAuthMcpVerificado } from "./tokenOAuthMcp";

export interface ConexionMcpVerificada extends ConexionMcp {
  readonly id: string;
  readonly evidenciaTeniaFactor: boolean;
}

interface Dependencias {
  verificar(token: string): Promise<TokenOAuthMcpVerificado | null>;
  buscarClave(huella: string): Promise<ConexionMcpVerificada | null>;
  buscarOAuth(claims: TokenOAuthMcpVerificado): Promise<ConexionMcpVerificada | null>;
  cargarIdentidad: LectorContextoUsuario["cargar"];
}

export function crearAutenticarPeticionMcp(dependencias: Dependencias) {
  return async (autorizacion: string | null, modo: "LECTURA" | "ESCRITURA") => {
    if (!autorizacion || autorizacion.length > 16_400 || autorizacion.trim() !== autorizacion) return null;
    const token = /^Bearer +([A-Za-z0-9_.-]+)$/i.exec(autorizacion)?.[1];
    if (!token) return null;

    const huella = huellaClaveMcp(token);
    let conexion: ConexionMcpVerificada | null;
    if (huella) {
      conexion = await dependencias.buscarClave(huella);
      if (conexion?.tipo !== "CLAVE") return null;
    } else {
      const credencial = await dependencias.verificar(token);
      if (!credencial) return null;
      conexion = await dependencias.buscarOAuth(credencial);
      if (conexion?.tipo !== "OAUTH" || conexion.usuarioId !== credencial.usuarioId) return null;
    }

    const identidad = await dependencias.cargarIdentidad(conexion.usuarioId, conexion.empresaId);
    if (!identidad || identidad.contexto.tieneDobleFactor !== conexion.evidenciaTeniaFactor) return null;
    try {
      // La consulta de conexión validó la evidencia durable del titular, no una cookie web.
      const actor = autorizarConexionMcp(conexion, {
        ...identidad,
        contexto: { ...identidad.contexto, sesionVerificada: true },
      }, modo, Date.now());
      return { actor, conexionId: conexion.id, puedeEscribir: conexion.escritura };
    } catch (error) {
      if (error instanceof DomainError && error.codigo === "MCP-CONEXION-NO-AUTORIZADA") return null;
      throw error;
    }
  };
}
