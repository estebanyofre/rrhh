import { sql, type SQL } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { exigirEmpresaActiva } from "@/application/shared/Autorizacion";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { DomainError } from "@/domain/shared/DomainError";
import type { CodigoPermiso } from "@/domain/identidad/Permiso";
import { emitirClaveMcp } from "@/infrastructure/mcp/claveMcp";

interface DatosConexion {
  readonly nombre: string;
  readonly integracion: string;
  readonly permisos: readonly CodigoPermiso[];
  readonly escritura: boolean;
  readonly expiraEn: Date | null;
}

export type ConexionEmpresaListada = {
  readonly id: string;
  readonly usuario_id: string;
  readonly titular: string;
  readonly nombre: string;
  readonly integracion: string;
  readonly tipo: "CLAVE" | "OAUTH";
  readonly permite_escritura: boolean;
  readonly permisos: string[];
  readonly expira_en: Date | null;
  readonly ultimo_uso_en: Date | null;
  readonly creado_en: Date;
};

type ConexionListada = {
  readonly id: string;
  readonly nombre: string;
  readonly integracion: string;
  readonly tipo: "CLAVE" | "OAUTH";
  readonly permite_escritura: boolean;
  readonly permisos: string[];
  readonly expira_en: Date | null;
  readonly ultimo_uso_en: Date | null;
  readonly creado_en: Date;
};

export class DrizzleGestionConexionesMcp {
  constructor(private readonly db: Pick<PostgresJsDatabase, "transaction">) {}

  async listarPropias(actor: ContextoUsuario): Promise<ConexionListada[]> {
    const filas = await this.ejecutar<ConexionListada>(actor, sql`
      select id::text, nombre, integracion, tipo, permite_escritura, permisos, expira_en, ultimo_uso_en, creado_en
      from private.listar_conexiones_mcp_propias()
    `);
    return [...filas];
  }

  async listarEmpresa(actor: ContextoUsuario): Promise<ConexionEmpresaListada[]> {
    const filas = await this.ejecutar<ConexionEmpresaListada>(actor, sql`
      select id::text, usuario_id::text, titular, nombre, integracion, tipo, permite_escritura,
        permisos, expira_en, ultimo_uso_en, creado_en
      from private.listar_conexiones_mcp_empresa()
    `);
    return [...filas];
  }

  async crearClave(actor: ContextoUsuario, sesionWeb: string, datos: DatosConexion) {
    exigirEmpresaActiva(actor);
    const clave = emitirClaveMcp();
    const id = await this.ejecutarAlta(actor, sql`private.crear_conexion_mcp_clave_propia(
      ${datos.nombre}, ${datos.integracion}, ${clave.huella}, ${listaPermisos(datos.permisos)},
      ${datos.escritura}, ${datos.expiraEn?.toISOString() ?? null}::timestamptz, ${sesionWeb}::uuid
    )`);
    return { id, secreto: clave.secreto };
  }

  autorizarOAuth(actor: ContextoUsuario, sesionWeb: string, clientId: string, datos: DatosConexion) {
    return this.ejecutarAlta(actor, sql`private.crear_o_reautorizar_conexion_mcp_oauth_propia(
      ${datos.nombre}, ${datos.integracion}, ${clientId}, ${listaPermisos(datos.permisos)},
      ${datos.escritura}, ${datos.expiraEn?.toISOString() ?? null}::timestamptz, ${sesionWeb}::uuid
    )`);
  }

  async rotarClave(actor: ContextoUsuario, sesionWeb: string, conexionId: string) {
    exigirEmpresaActiva(actor);
    const clave = emitirClaveMcp();
    const id = await this.ejecutarAlta(actor, sql`private.rotar_clave_conexion_mcp_propia(
      ${conexionId}::bigint, ${clave.huella}, ${sesionWeb}::uuid
    )`);
    return { id, secreto: clave.secreto };
  }

  async revocar(actor: ContextoUsuario, conexionId: string): Promise<void> {
    const [fila] = await this.ejecutar<{ error: string | null }>(actor, sql`
      select private.revocar_conexion_mcp(${conexionId}::bigint) as error
    `);
    if (!fila) throw new Error("No se obtuvo el resultado de revocar la conexión MCP.");
    if (fila.error) throw new DomainError(fila.error);
  }

  private async ejecutarAlta(actor: ContextoUsuario, funcion: SQL) {
    const [fila] = await this.ejecutar<{ id: string | null; error: string | null }>(actor, sql`
      select id::text, error from ${funcion}
    `);
    if (fila?.error) throw new DomainError(fila.error);
    if (!fila?.id) throw new Error("No se obtuvo el identificador de la conexión MCP.");
    return fila.id;
  }

  private ejecutar<Fila extends Record<string, unknown>>(actor: ContextoUsuario, consulta: SQL) {
    exigirEmpresaActiva(actor);
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actor.id}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor.empresaId ?? ""}, true)`);
      return tx.execute<Fila>(consulta);
    });
  }
}

function listaPermisos(permisos: readonly CodigoPermiso[]) {
  return sql`array[${sql.join(permisos.map((permiso) => sql`${permiso}`), sql`, `)}]::text[]`;
}
