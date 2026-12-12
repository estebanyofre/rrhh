import { crearContenedor } from "@/lib/container";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { crearEmpresa } from "../../acciones";

export const metadata = { title: "Nueva empresa" };
export const dynamic = "force-dynamic";

const ERRORES: Record<string, string> = {
  "PLT-NOMBRE-VACIO": "La empresa necesita un nombre.",
  "PLT-DATOS-INVALIDOS": "Revisá los datos cargados e intentá de nuevo.",
  "ORG-EMPRESA-CUIT-INVALIDO": "El CUIT debe tener once dígitos.",
  "USR-EMAIL-DUPLICADO": "Ese correo ya tiene una cuenta y no se pudo registrar como administrador nuevo.",
};

/** UC-53 (TK-39): alta minima; el ADMIN de la empresa la completa despues (UC-40). */
export default async function NuevaEmpresaPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const parametros = await searchParams;
  const codigoError = Array.isArray(parametros.error) ? parametros.error[0] : parametros.error;
  const usuario = await crearContenedor().sesion.actual();
  if (!usuario?.esSuperAdmin) return null;

  return (
    <section aria-labelledby="titulo-nueva" className="mx-auto max-w-2xl space-y-6">
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-text-3">Plataforma · Empresas</p>
        <h1 id="titulo-nueva" className="mt-1 text-3xl font-semibold">Nueva empresa</h1>
        <p className="mt-2 text-sm text-text-2">
          Se crea con sus catálogos iniciales. El primer administrador recibe la invitación y
          completa los datos comerciales desde la configuración de su empresa.
        </p>
      </div>

      {codigoError && <Alerta>{ERRORES[codigoError] ?? "No se pudo crear la empresa."}</Alerta>}

      <form action={crearEmpresa} className="space-y-5 rounded-[18px] border border-border bg-surface p-6">
        <fieldset className="space-y-4">
          <legend className="text-base font-semibold">La empresa</legend>
          <div className="space-y-1.5">
            <Label htmlFor="nombre">Nombre *</Label>
            <Input id="nombre" name="nombre" required placeholder="Razón social o nombre principal" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="nombreFantasia">Nombre de fantasía</Label>
              <Input id="nombreFantasia" name="nombreFantasia" placeholder="Opcional" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cuit">CUIT</Label>
              <Input id="cuit" name="cuit" inputMode="numeric" placeholder="11 dígitos, opcional" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="razonSocial">Razón social</Label>
            <Input id="razonSocial" name="razonSocial" placeholder="Opcional" />
          </div>
        </fieldset>

        <fieldset className="space-y-4 border-t border-border pt-5">
          <legend className="text-base font-semibold">Primer administrador</legend>
          <p className="text-sm text-text-2">
            Si el correo ya tiene una cuenta en otra empresa, se le ofrece sumarse como
            administrador de esta; acepta al entrar.
          </p>
          <div className="space-y-1.5">
            <Label htmlFor="email">Correo *</Label>
            <Input id="email" name="email" type="email" required autoComplete="off" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="nombres">Nombres *</Label>
              <Input id="nombres" name="nombres" required autoComplete="off" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="apellido">Apellido *</Label>
              <Input id="apellido" name="apellido" required autoComplete="off" />
            </div>
          </div>
        </fieldset>

        <div className="flex justify-end gap-2 border-t border-border pt-5">
          <a
            href="/plataforma"
            className="flex min-h-11 items-center rounded-lg border border-border px-4 text-sm font-medium hover:bg-surface-2"
          >
            Cancelar
          </a>
          <Button type="submit" className="min-h-11 px-4">
            Crear empresa e invitar
          </Button>
        </div>
      </form>
    </section>
  );
}
