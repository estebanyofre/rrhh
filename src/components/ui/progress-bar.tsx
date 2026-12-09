export function ProgressBar({ valor, total, etiqueta }: {
  readonly valor: number;
  readonly total: number;
  readonly etiqueta: string;
}) {
  const usado = Math.min(Math.max(valor, 0), Math.max(total, 0));
  const porcentaje = total > 0 ? Math.round((usado / total) * 100) : 0;
  return (
    <div className="flex items-center gap-2">
      <div role="progressbar" aria-label={etiqueta} aria-valuemin={0} aria-valuemax={total}
        aria-valuenow={usado} aria-valuetext={`${usado} de ${total} días`}
        className="h-2 w-20 overflow-hidden rounded-full bg-surface-3">
        <div className="h-full rounded-full bg-soft-green" style={{ width: `${porcentaje}%` }} />
      </div>
      <span className="text-xs tabular-nums text-text-2">{usado}/{total}</span>
    </div>
  );
}
