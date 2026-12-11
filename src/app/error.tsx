"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";

function digestDe(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const digest = (error as Record<string, unknown>).digest;
  return typeof digest === "string" && digest ? digest : undefined;
}

export default function ErrorPagina({ error, reset }: { error?: unknown; reset: () => void }) {
  const digest = digestDe(error);
  return (
    <section className="mx-auto my-8 max-w-3xl rounded-lg border border-border bg-surface p-6">
      <div role="alert">
        <h1 className="text-xl font-semibold">No se pudo cargar la página</h1>
        <p className="mt-2 text-text-2">Volvé a intentar o regresá a Inicio.</p>
        {digest ? <p className="mt-2 text-sm text-text-2">Código de error: {digest}</p> : null}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button type="button" onClick={reset} className="min-h-11">Volver a intentar</Button>
        <Link href="/" className="inline-flex min-h-11 items-center text-purple underline">Ir a Inicio</Link>
      </div>
    </section>
  );
}
