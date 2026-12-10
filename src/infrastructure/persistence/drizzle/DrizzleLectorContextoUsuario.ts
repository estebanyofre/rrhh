import { sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import type { LectorContextoUsuario } from "@/application/shared/ResolverSesion";
import { esCodigoPermiso, type CodigoPermiso } from "@/domain/identidad/Permiso";
import { esCodigoDePerfil } from "@/domain/identidad/Perfil";
import { idDe, uuidDe, type UnidadNegocioId } from "@/domain/shared/Ids";

interface FilaContexto {
  id: string;
  email: string;
  nombres: string;
  apellido: string;
  perfil: string;
  perfil_activo: boolean;
  usuario_activo: boolean;
  permisos: string[];
  unidades: string[];
  legajo_recibos: string | null;
}

/**
 * Lee el contexto con `private.contexto_usuario()`, que devuelve solo la fila
 * del usuario fijado en `app.usuario_id`. `rrhh_app` no puede leer las tablas
 * de identidad directamente.
 */
export class DrizzleLectorContextoUsuario implements LectorContextoUsuario {
  constructor(private readonly db: PostgresJsDatabase) {}

  async cargar(id: ContextoUsuario["id"]) {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.usuario_id', ${id}, true)`);
      const resultado = (await tx.execute(
        sql`select a.*, private.legajo_para_recibos()::text as legajo_recibos from private.contexto_usuario() a`,
      )) as unknown as FilaContexto[];
      const fila = resultado[0];
      if (!fila || fila.id !== id || !esCodigoDePerfil(fila.perfil)) return null;

      // Un permiso que no existe en el código no otorga nada: se ignora.
      const permisos = new Set<CodigoPermiso>();
      for (const codigo of fila.permisos) {
        if (esCodigoPermiso(codigo)) permisos.add(codigo);
      }
      const empleadoId = fila.legajo_recibos ? idDe<"Empleado">(Number(fila.legajo_recibos)) : null;
      if (empleadoId !== null) permisos.add("planilla:leer");

      const unidades: UnidadNegocioId[] = fila.unidades.map((unidad) =>
        idDe<"UnidadNegocio">(Number(unidad)),
      );

      return {
        contexto: {
          id: uuidDe<"Usuario">(fila.id),
          email: fila.email,
          nombre: `${fila.nombres} ${fila.apellido}`.trim() || fila.email,
          perfil: fila.perfil,
          permisos,
          alcance:
            fila.perfil === "JEFE_UNIDAD"
              ? { tipo: "UNIDADES" as const, unidades }
              : { tipo: "TODAS" as const },
          empleadoId,
        },
        activo: fila.usuario_activo,
        perfilActivo: fila.perfil_activo,
      };
    });
  }
}
