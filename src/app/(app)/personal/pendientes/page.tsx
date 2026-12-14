import Link from "next/link";
import { SinPermiso } from "@/components/acceso/SinPermiso";
import { EncabezadoListado } from "@/components/ui/encabezado-listado";
import { crearContenedor } from "@/lib/container";

export const metadata = { title: "Pendientes de legajo" };

const fecha = (valor: string) => valor.split("-").reverse().join("/");

/** TK-77 · UC-100 (RN-LEG-06): altas sin registrar y certificados del egreso por vencer o vencidos. */
export default async function PendientesLegajoPage() {
  const { sesion, personal } = crearContenedor();
  const actor = await sesion.actual();
  if (!actor?.permisos.has("personal:escribir")) return <SinPermiso />;
  const hoy = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date());
  const pendientes = await personal.consultarPendientesLegajo(actor, hoy);

  return (
    <section className="mx-auto w-full max-w-6xl space-y-6">
      <EncabezadoListado
        titulo="Pendientes de legajo"
        descripcion="Altas todavía sin constancia de registración ante ARCA y certificados de egreso sin entregar, con sus plazos. Responsable del seguimiento: RRHH."
      />

      <section aria-labelledby="titulo-altas" className="space-y-3">
        <h2 id="titulo-altas" className="text-lg font-semibold text-text">Altas sin registrar</h2>
        {pendientes.altasPendientes.length === 0 ? (
          <p className="text-sm text-text-2">Sin altas pendientes de registración.</p>
        ) : (
          <ul className="divide-y rounded-lg border border-border bg-surface shadow-card">
            {pendientes.altasPendientes.map((alta) => (
              <li key={alta.empleadoId} className="p-4 text-sm text-text">
                <Link href={`/personal/empleados/${alta.empleadoId}`} className="font-medium text-purple underline">
                  {alta.empleado}
                </Link>{" "}
                · legajo {alta.legajo} · ingreso {fecha(alta.fechaIngreso)}
                {alta.finPrueba && <> · fin de prueba {fecha(alta.finPrueba)}</>}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="titulo-certificados" className="space-y-3">
        <h2 id="titulo-certificados" className="text-lg font-semibold text-text">Certificados de egreso sin entregar (45 días hábiles)</h2>
        {pendientes.certificadosPendientes.length === 0 ? (
          <p className="text-sm text-text-2">Sin certificados pendientes de entrega.</p>
        ) : (
          <ul className="divide-y rounded-lg border border-border bg-surface shadow-card">
            {pendientes.certificadosPendientes.map((cert) => (
              <li key={cert.empleadoId} className="p-4 text-sm text-text">
                <Link href={`/personal/empleados/${cert.empleadoId}`} className="font-medium text-purple underline">
                  {cert.empleado}
                </Link>{" "}
                · legajo {cert.legajo} · egreso {fecha(cert.fechaEgreso)} · vence {fecha(cert.venceEl)} ·{" "}
                {cert.diasHabilesRestantes < 0
                  ? <span className="font-semibold text-red-700 dark:text-red-300">vencido hace {-cert.diasHabilesRestantes} día(s) hábil(es)</span>
                  : <>quedan {cert.diasHabilesRestantes} día(s) hábil(es)</>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </section>
  );
}
