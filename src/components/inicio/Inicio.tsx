import Link from "next/link";
import { ArrowRight, Building2 } from "lucide-react";
import type { ContextoUsuario } from "@/application/shared/ContextoUsuario";
import { ESTILO_PERFIL, ETIQUETA_PERFIL } from "@/components/layout/perfil";
import { cn } from "cn";

interface Props {
  readonly usuario: ContextoUsuario;
}

/**
 * Inicio provisorio del Hito 1. No inventa indicadores: saluda, muestra el
 * perfil y ofrece las secciones que ya existen y que el usuario puede abrir.
 * Las tarjetas de indicadores llegan en T6.2.
 */
export function Inicio({ usuario }: Props) {
  const primerNombre = usuario.nombre.trim().split(/\s+/)[0] ?? usuario.nombre;
  const accesos = usuario.permisos.has("organizacion:administrar")
    ? [
        {
          href: "/administracion/unidades",
          titulo: "Unidades de negocio",
          descripcion: "Consultá las unidades de la empresa y su estado.",
          Icono: Building2,
          color: "bg-lavender text-purple",
        },
      ]
    : [];

  return (
    <section aria-labelledby="titulo-inicio" className="space-y-8">
      <header className="space-y-2">
        <p className="text-xs font-medium uppercase tracking-wide text-text-3">Inicio</p>
        <h1 id="titulo-inicio" className="text-[28px] font-[650] leading-tight text-text">
          Hola, {primerNombre}
        </h1>
        <div className="flex flex-wrap items-center gap-2 text-sm text-text-2">
          <span
            className={cn(
              "inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium",
              ESTILO_PERFIL[usuario.perfil],
            )}
          >
            {ETIQUETA_PERFIL[usuario.perfil]}
          </span>
          <span>El menú muestra solo las secciones habilitadas para tu perfil.</span>
        </div>
      </header>

      {accesos.length === 0 ? (
        <div className="rounded-lg border border-border bg-surface p-8 shadow-card">
          <h2 className="text-[15px] font-semibold text-text">Tu espacio de trabajo</h2>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-text-2">
            Las secciones de autogestión se habilitan a medida que avanzan los módulos del sistema.
            Mientras tanto, podés usar el menú para volver a este inicio.
          </p>
        </div>
      ) : (
        <div>
          <h2 className="text-[20px] font-semibold text-text">Accesos rápidos</h2>
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {accesos.map(({ href, titulo, descripcion, Icono, color }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="group flex h-full flex-col gap-4 rounded-lg border border-border bg-surface p-5 shadow-card transition-[border-color,box-shadow] duration-150 hover:border-accent-strong/40 hover:shadow-card-hover"
                >
                  <span className={cn("flex size-11 items-center justify-center rounded-lg", color)}>
                    <Icono size={20} aria-hidden="true" />
                  </span>
                  <span className="flex-1 space-y-1">
                    <span className="block text-[15px] font-semibold text-text">{titulo}</span>
                    <span className="block text-sm leading-relaxed text-text-2">{descripcion}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-sm font-medium text-purple">
                    Abrir
                    <ArrowRight
                      size={16}
                      aria-hidden="true"
                      className="transition-transform duration-150 group-hover:translate-x-0.5"
                    />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
