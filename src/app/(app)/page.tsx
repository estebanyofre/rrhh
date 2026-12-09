import type { Metadata } from "next";
import { Inicio } from "@/components/inicio/Inicio";
import { SesionRequerida } from "@/components/acceso/SesionRequerida";
import { crearContenedor } from "@/lib/container";

export const metadata: Metadata = {
  title: "Inicio",
};

export const dynamic = "force-dynamic";

export default async function InicioPage() {
  const usuario = await crearContenedor().sesion.actual();
  if (!usuario) return <SesionRequerida />;

  return <Inicio usuario={usuario} />;
}
