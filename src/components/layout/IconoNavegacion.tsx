import { Building2, Layers, Landmark, LayoutDashboard, UserCog, UserPlus, type LucideIcon } from "lucide-react";
import type { IconoNavegacion } from "./navegacion";

const ICONOS: Record<IconoNavegacion, LucideIcon> = {
  inicio: LayoutDashboard,
  unidades: Building2,
  usuarios: UserCog,
  categorias: Layers,
  empleados: UserPlus,
  empresa: Landmark,
};

export function IconoDeNavegacion({ icono, size = 18 }: { readonly icono: IconoNavegacion; readonly size?: number }) {
  const Icono = ICONOS[icono];
  return <Icono size={size} aria-hidden="true" />;
}
