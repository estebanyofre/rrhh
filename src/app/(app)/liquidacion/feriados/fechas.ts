/** Conversores de fechas del calendario de feriados: DD/MM/AAAA en la interfaz, ISO en el backend. */

/** Convierte DD/MM/AAAA (o el ISO de un enlace ya armado) a ISO; devuelve vacío si no es una fecha real. */
export function fechaISOdeTexto(valor: string): string {
  const isoDirecto = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor.trim())?.[0];
  if (isoDirecto) {
    const fecha = new Date(`${isoDirecto}T00:00:00Z`);
    return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === isoDirecto ? isoDirecto : "";
  }
  const coincidencia = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(valor.trim());
  if (!coincidencia) return "";
  const [, dia, mes, anio] = coincidencia;
  const iso = `${anio}-${mes}-${dia}`;
  const fecha = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(fecha.getTime()) || fecha.toISOString().slice(0, 10) !== iso) return "";
  return iso;
}

/** Convierte ISO a DD/MM/AAAA para mostrar y precargar los controles de texto. */
export function textoDeFechaISO(valor: string): string {
  return valor.split("-").reverse().join("/");
}
