declare const marca: unique symbol;

/**
 * Identificador numérico de un agregado. Cada tipo es distinto: un
 * `EmpleadoId` no se pasa donde se espera un `CategoriaId`.
 */
export type IdDe<T extends string> = number & { readonly [marca]: T };

/** Identificador UUID. En la base son `uuid`; los numéricos son `bigint`. */
export type UuidDe<T extends string> = string & { readonly [marca]: T };

export type EmpresaId = IdDe<"Empresa">;
export type UnidadNegocioId = IdDe<"UnidadNegocio">;
export type EstablecimientoId = IdDe<"Establecimiento">;
export type EmpleadoId = IdDe<"Empleado">;
export type TipoLicenciaId = IdDe<"TipoLicencia">;
export type LicenciaId = IdDe<"Licencia">;
export type UsuarioId = UuidDe<"Usuario">;

export function idDe<T extends string>(valor: number): IdDe<T> {
  return valor as IdDe<T>;
}

export function uuidDe<T extends string>(valor: string): UuidDe<T> {
  return valor as UuidDe<T>;
}

/** La única empresa del sistema. Todos los agregados cuelgan de ella. */
export function empresaId(valor: number): EmpresaId {
  return idDe<"Empresa">(valor);
}

export function esUuid(valor: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(valor);
}
