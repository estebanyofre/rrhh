"use client";

import Link from "next/link";

function digestDe(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const digest = (error as Record<string, unknown>).digest;
  return typeof digest === "string" && digest ? digest : undefined;
}

export default function GlobalError({ error, reset }: { error?: unknown; reset: () => void }) {
  const digest = digestDe(error);
  return (
    <html lang="es-AR">
      <body style={{ fontFamily: "system-ui, sans-serif", margin: 0, padding: "2rem 1rem" }}>
        <main
          role="alert"
          style={{ maxWidth: "42rem", margin: "2rem auto", padding: "1.5rem", border: "1px solid #999", borderRadius: "0.5rem" }}
        >
          <h1 style={{ fontSize: "1.25rem", fontWeight: 600 }}>No se pudo cargar la página</h1>
          <p>Volvé a intentar o regresá a Inicio.</p>
          {digest ? <p>Código de error: {digest}</p> : null}
          <button
            type="button"
            onClick={reset}
            style={{ minHeight: "2.75rem", padding: "0 1rem", cursor: "pointer" }}
          >
            Volver a intentar
          </button>
          {" "}
          <Link href="/">Ir a Inicio</Link>
        </main>
      </body>
    </html>
  );
}
