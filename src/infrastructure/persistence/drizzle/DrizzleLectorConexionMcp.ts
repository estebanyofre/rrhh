import { sql, type SQL } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { esCodigoPermiso } from "@/domain/identidad/Permiso";
import { empresaId, esUuid, uuidDe } from "@/domain/shared/Ids";
import type { ConexionMcpVerificada } from "@/infrastructure/mcp/autenticarPeticionMcp";
import type { TokenOAuthMcpVerificado } from "@/infrastructure/mcp/tokenOAuthMcp";

export class DrizzleLectorConexionMcp {
  constructor(private readonly db: Pick<PostgresJsDatabase, "execute">) {}

  buscarClave(huella: string): Promise<ConexionMcpVerificada | null> {
    return this.buscar(sql`private.resolver_conexion_mcp_clave(${huella})`);
  }

  buscarOAuth({ usuarioId, clientId, sessionId }: TokenOAuthMcpVerificado): Promise<ConexionMcpVerificada | null> {
    return this.buscar(sql`private.resolver_conexion_mcp_oauth(${usuarioId}::uuid, ${clientId}, ${sessionId}::uuid)`);
  }

  private async buscar(funcion: SQL): Promise<ConexionMcpVerificada | null> {
    const [fila] = await this.db.execute<{
      id: string;
      usuario_id: string;
      empresa_id: string;
      tipo: string;
      permisos: string[];
      permite_escritura: boolean;
      expira_ms: string | null;
      evidencia_tenia_factor: boolean;
    }>(sql`
      select id::text, usuario_id::text, empresa_id::text, tipo, permisos, permite_escritura,
        (extract(epoch from expira_en) * 1000)::text as expira_ms, evidencia_tenia_factor
      from ${funcion}
    `);
    if (!fila || !esUuid(fila.usuario_id) || (fila.tipo !== "CLAVE" && fila.tipo !== "OAUTH")) return null;
    const empresa = Number(fila.empresa_id);
    if (!Number.isSafeInteger(empresa) || empresa <= 0) return null;
    return {
      id: fila.id,
      usuarioId: uuidDe<"Usuario">(fila.usuario_id),
      empresaId: empresaId(empresa),
      tipo: fila.tipo,
      permisos: new Set(fila.permisos.filter(esCodigoPermiso)),
      escritura: fila.permite_escritura,
      revocada: false,
      venceEnMs: fila.expira_ms === null ? null : Number(fila.expira_ms),
      evidenciaTeniaFactor: fila.evidencia_tenia_factor,
    };
  }
}
