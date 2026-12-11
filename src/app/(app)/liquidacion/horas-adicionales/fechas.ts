/** Conversores del formulario de horas adicionales: fechas DD/MM/AAAA y horas HH:MM. */

/** Convierte DD/MM/AAAA a ISO; devuelve vacío si no es una fecha real. */
export function fechaISOdeTexto(valor: string): string {
  // El selector de fecha del navegador entrega ISO; se acepta también el texto DD/MM/AAAA.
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

/** Convierte HH:MM a minutos desde la medianoche; NaN si no es una hora válida. */
export function minutosDeHHMM(valor: string): number {
  const coincidencia = /^(\d{1,2}):(\d{2})$/.exec(valor.trim());
  if (!coincidencia) return Number.NaN;
  const horas = Number(coincidencia[1]);
  const minutos = Number(coincidencia[2]);
  if (horas > 23 || minutos > 59) return Number.NaN;
  return horas * 60 + minutos;
}

/** Convierte ISO a DD/MM/AAAA para mostrar. */
export function textoDeFechaISO(valor: string): string {
  return valor.split("-").reverse().join("/");
}
