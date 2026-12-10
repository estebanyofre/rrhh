import type { FiltrosIndicadores } from "./ConsultarIndicadores";

export function leerFiltrosIndicadores(parametros: Record<string, string | string[] | undefined>, mesActual: string): FiltrosIndicadores {
  const mes = typeof parametros.mes === "string" && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(parametros.mes)
    ? parametros.mes : mesActual;
  const periodo = parametros.periodo === "anio" || parametros.periodo === "trimestre" ? parametros.periodo : "mes";
  const [anio, mensual] = mes.split("-").map(Number) as [number, number];
  const cantidad = periodo === "anio" ? 12 : periodo === "trimestre" ? 3 : 1;
  const inicio = Math.floor((mensual - 1) / cantidad) * cantidad;
  const id = (valor: string | string[] | undefined) => {
    const numero = typeof valor === "string" && /^[1-9]\d*$/.test(valor) ? Number(valor) : null;
    return Number.isSafeInteger(numero) ? numero : null;
  };
  const fecha = (mesCero: number) => new Date(Date.UTC(anio, mesCero, 1)).toISOString().split("T")[0]!;
  // El último año admitido termina con un límite válido para PostgreSQL.
  const hastaExclusivo = anio === 9999 && inicio + cantidad === 12 ? "10000-01-01" : fecha(inicio + cantidad);
  return {
    periodo, mes, desde: fecha(inicio), hastaExclusivo,
    unidad: id(parametros.unidad), categoria: id(parametros.categoria), formaPago: id(parametros.formaPago),
    nivel: id(parametros.nivel), tipo: id(parametros.tipo),
  };
}

export function filtrosPeriodoAnterior(filtros: FiltrosIndicadores): FiltrosIndicadores {
  const cantidad = filtros.periodo === "anio" ? 12 : filtros.periodo === "trimestre" ? 3 : 1;
  const [anio, mes] = filtros.desde.split("-").map(Number) as [number, number];
  const desde = new Date(Date.UTC(anio, mes - 1 - cantidad, 1)).toISOString().split("T")[0]!;
  return { ...filtros, desde, hastaExclusivo: filtros.desde };
}
