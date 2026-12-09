interface Vigencia {
  readonly desde: string;
  readonly hasta: string | null;
}

interface CategoriaVigente extends Vigencia {
  readonly categoriaId: number;
}

interface PrecioVigente extends Vigencia {
  readonly categoriaId: number;
  readonly precioId: number;
}

export function esFechaCalendarioValida(fecha: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
  const instante = Date.parse(`${fecha}T00:00:00Z`);
  return Number.isFinite(instante) && new Date(instante).toISOString().slice(0, 10) === fecha;
}

/** RN-LIQ-06/07: selecciona categoría y precio al primer día activo del período. */
export function seleccionarDatosVigentes(
  periodoDesde: string,
  periodoHasta: string,
  ingreso: string,
  egreso: string | null,
  categorias: readonly CategoriaVigente[],
  precios: readonly PrecioVigente[],
) {
  if (![periodoDesde, periodoHasta, ingreso, ...(egreso === null ? [] : [egreso])].every(esFechaCalendarioValida) ||
      periodoDesde > periodoHasta || (egreso !== null && egreso < ingreso)) {
    throw new RangeError("Las fechas de actividad son inválidas.");
  }
  if ([...categorias, ...precios].some((v) =>
    !esFechaCalendarioValida(v.desde) || (v.hasta !== null && (!esFechaCalendarioValida(v.hasta) || v.hasta < v.desde)))) {
    throw new RangeError("Las fechas de vigencia son inválidas.");
  }
  if (ingreso > periodoHasta || (egreso !== null && egreso < periodoDesde)) return null;
  const primerDiaTrabajado = ingreso > periodoDesde ? ingreso : periodoDesde;
  const vigente = (v: Vigencia) => v.desde <= primerDiaTrabajado && (v.hasta === null || v.hasta >= primerDiaTrabajado);
  const categoriasVigentes = categorias.filter(vigente);
  if (categoriasVigentes.length > 1) throw new RangeError("Hay categorías solapadas al primer día trabajado.");
  const categoria = categoriasVigentes[0];
  const preciosVigentes = categoria
    ? precios.filter((v) => v.categoriaId === categoria.categoriaId && vigente(v))
    : [];
  if (preciosVigentes.length > 1) throw new RangeError("Hay precios solapados al primer día trabajado.");
  const precio = preciosVigentes[0];
  return {
    primerDiaTrabajado,
    categoriaId: categoria?.categoriaId ?? null,
    precioId: precio?.precioId ?? null,
  };
}
