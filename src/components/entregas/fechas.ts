/** Conversiones de fechas DD/MM/AAAA para los formularios de entregas (ADR 0008). */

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

export function textoDeISO(iso: string): string {
  return iso.split("-").reverse().join("/");
}

/** Hoy en ISO, para el valor de los selectores de fecha (`type="date"`). */
export function hoyISO(): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
}

export function hoyTexto(): string {
  return new Intl.DateTimeFormat("fr-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date()).split("-").reverse().join("/");
}

/** Suma meses calendario con fin de mes válido, para la vista previa. */
export function sumarMesesTexto(fechaISO: string, meses: number): string {
  const [anio = 0, mes = 1, dia = 1] = fechaISO.split("-").map(Number);
  const total = mes - 1 + meses;
  const anioDestino = anio + Math.floor(total / 12);
  const mesDestino = (total % 12) + 1;
  const ultimoDia = new Date(Date.UTC(anioDestino, mesDestino, 0)).getUTCDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${anioDestino}-${pad(mesDestino)}-${pad(Math.min(dia, ultimoDia))}`;
}
