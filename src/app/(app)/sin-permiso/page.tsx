import type { Metadata } from "next";
import { SinPermiso } from "@/components/acceso/SinPermiso";

export const metadata: Metadata = {
  title: "Sin permiso",
};

export default function SinPermisoPage() {
  return <SinPermiso />;
}
