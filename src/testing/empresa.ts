import type { Empresa } from "@/domain/organizacion/Empresa";
import { empresaId } from "@/domain/shared/Ids";

/** La empresa de prueba, con sus datos comerciales cargados. */
export function unaEmpresa(overrides: Partial<Empresa> = {}): Empresa {
  return {
    id: empresaId(1),
    nombre: "Empresa de prueba S.A.",
    activa: true,
    razonSocial: "Empresa de prueba Sociedad Anónima",
    cuit: "30712345678",
    nombreFantasia: "Empresa de prueba",
    logoPath: null,
    baseDiasMes: 30,
    umbralGrupoKpi: 3,
    umbralSancionesRiesgo: 3,
    ...overrides,
  };
}
