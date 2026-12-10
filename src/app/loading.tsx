export default function Cargando() {
  return (
    <section className="mx-auto my-8 max-w-3xl rounded-lg border border-border bg-surface p-6" aria-label="Cargando página">
      <p role="status" className="font-medium text-text">Cargando…</p>
      <div aria-hidden="true" className="mt-4 space-y-3 motion-safe:animate-pulse">
        <div className="h-5 w-2/5 rounded bg-surface-3" />
        <div className="h-16 rounded bg-surface-2" />
      </div>
    </section>
  );
}
