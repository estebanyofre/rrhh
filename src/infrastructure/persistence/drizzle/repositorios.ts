import type { Repositorios } from "@/application/shared/UnitOfWork";
import { DrizzleOrganizacionRepository } from "./DrizzleOrganizacionRepository";
import type { Transaccion } from "./transaccion";

/** Arma los repositorios que comparten una misma transacción. */
export function crearRepositoriosDrizzle(tx: Transaccion): Repositorios {
  return { organizacion: new DrizzleOrganizacionRepository(tx) };
}
