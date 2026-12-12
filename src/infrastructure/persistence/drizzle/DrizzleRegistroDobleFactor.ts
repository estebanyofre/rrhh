import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { DispositivoResumen, RegistroDobleFactor } from "@/application/identidad/DobleFactor";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { normalizarCodigoRespaldo } from "@/domain/identidad/DobleFactor";
import { DomainError } from "@/domain/shared/DomainError";
import type { UsuarioId } from "@/domain/shared/Ids";
import { sha256Hex } from "@/infrastructure/seguridad/dispositivo";

/**
 * TK-56: funciones `private.*` del doble factor. La base resuelve al dueño
 * desde `app.usuario_id` (acá se fija con el id ya verificado de la sesión)
 * y vuelve a comprobar el alcance en el restablecimiento ajeno (UC-71/72).
 * Códigos y tokens se guardan solo como hash (RN-AUT-18, RN-AUT-19).
 */
export class DrizzleRegistroDobleFactor implements RegistroDobleFactor {
  constructor(private readonly db: PostgresJsDatabase) {}

  async reemplazarCodigos(actorId: UsuarioId, codigosEnClaro: readonly string[]): Promise<void> {
    const hashes = codigosEnClaro.map((codigo) => sha256Hex(normalizarCodigoRespaldo(codigo)));
    const valores = sql.join(hashes.map((hash) => sql`${hash}`), sql`, `);
    await this.errorSiHay(actorId, null, sql`
      select private.reemplazar_codigos_respaldo(array[${valores}]) as error
    `);
  }

  async consumirCodigo(actorId: UsuarioId, codigoNormalizado: string, sessionId: string): Promise<boolean> {
    const [fila] = await this.enTransaccion(actorId, null, sql`
      select private.consumir_codigo_respaldo(${sha256Hex(codigoNormalizado)}, ${sessionId}::uuid) as consumido
    `);
    return fila?.consumido === true;
  }

  async registrarDispositivo(actorId: UsuarioId, hashToken: string, nombre: string): Promise<void> {
    await this.errorSiHay(actorId, null, sql`
      select private.registrar_dispositivo(${hashToken}, ${nombre}) as error
    `);
  }

  async validarDispositivo(actorId: UsuarioId, hashToken: string): Promise<boolean> {
    const [fila] = await this.enTransaccion(actorId, null, sql`
      select private.validar_dispositivo(${hashToken}) as valido
    `);
    return fila?.valido === true;
  }

  async registrarSesionVerificada(
    actorId: UsuarioId,
    sessionId: string,
    motivo: "dispositivo" | "respaldo",
  ): Promise<void> {
    await this.enTransaccion(actorId, null, sql`
      select private.registrar_sesion_verificada(${sessionId}::uuid, ${motivo}) as registrada
    `);
  }

  async listarDispositivos(actorId: UsuarioId): Promise<readonly DispositivoResumen[]> {
    const filas = await this.enTransaccion<{
      id: string | number;
      nombre: string;
      creado_en: string;
      expira_en: string;
      ultimo_uso: string | null;
    }>(actorId, null, sql`select * from private.listar_dispositivos()`);
    return filas.map((fila) => ({
      id: Number(fila.id),
      nombre: fila.nombre,
      creadoEn: fila.creado_en,
      expiraEn: fila.expira_en,
      ultimoUso: fila.ultimo_uso,
    }));
  }

  async revocarDispositivo(actorId: UsuarioId, dispositivoId: number): Promise<void> {
    await this.errorSiHay(actorId, null, sql`
      select private.revocar_dispositivo(${dispositivoId}::bigint) as error
    `);
  }

  async revocarDatosPropios(actorId: UsuarioId): Promise<void> {
    await this.enTransaccion(actorId, null, sql`select private.revocar_mis_datos_doble_factor()`);
  }

  async revocarDispositivosYSesionesPropios(actorId: UsuarioId): Promise<void> {
    await this.enTransaccion(actorId, null, sql`select private.revocar_dispositivos_y_sesiones()`);
  }

  async puedeRestablecer(actor: ContextoUsuario, objetivo: UsuarioId): Promise<boolean> {
    const [fila] = await this.enTransaccion(actor.id, actor, sql`
      select private.puede_restablecer_doble_factor(${objetivo}::uuid) as puede
    `);
    return fila?.puede === true;
  }

  async puedeRestablecerPlataforma(actor: ContextoUsuario, objetivo: UsuarioId): Promise<boolean> {
    const [fila] = await this.enTransaccion(actor.id, actor, sql`
      select private.puede_restablecer_doble_factor_plataforma(${objetivo}::uuid) as puede
    `);
    return fila?.puede === true;
  }

  async revocarDatosDe(actor: ContextoUsuario, objetivo: UsuarioId, origen: "empresa" | "plataforma"): Promise<void> {
    await this.errorSiHay(actor.id, actor, sql`
      select private.revocar_datos_doble_factor(${objetivo}::uuid, ${origen}) as error
    `);
  }

  private async errorSiHay(
    actorId: UsuarioId,
    actor: ContextoUsuario | null,
    consulta: ReturnType<typeof sql>,
  ): Promise<void> {
    const [fila] = await this.enTransaccion<{ error: string | null }>(actorId, actor, consulta);
    if (fila?.error) throw new DomainError(fila.error);
  }

  private async enTransaccion<Fila extends Record<string, unknown>>(
    actorId: UsuarioId,
    actor: ContextoUsuario | null,
    consulta: ReturnType<typeof sql>,
  ) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${actorId}, true)`);
      await tx.execute(sql`select set_config('app.empresa_id', ${actor?.empresaId ?? ""}, true)`);
      return tx.execute<Fila>(consulta);
    });
  }
}
