export function leerCentavos(importe: string): number {
  const monto = /^(\d{1,10})(?:[,.](\d{1,2}))?$/.exec(importe.trim());
  return monto ? Number(monto[1]) * 100 + Number((monto[2] ?? "").padEnd(2, "0")) : 0;
}
