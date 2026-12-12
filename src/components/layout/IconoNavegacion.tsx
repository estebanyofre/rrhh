import {
  ArrowRightLeft,
  Boxes,
  Building2,
  CalendarDays,
  CalendarX,
  ChartColumn,
  Clock,
  ClockPlus,
  FileSpreadsheet,
  Gavel,
  Landmark,
  Layers,
  LayoutDashboard,
  Percent,
  Plane,
  ReceiptText,
  RefreshCw,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  UserCog,
  Users,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import type { IconoNavegacion } from "./navegacion";

const ICONOS: Record<IconoNavegacion, LucideIcon> = {
  inicio: LayoutDashboard,
  indicadores: ChartColumn,
  empleados: Users,
  categorias: Layers,
  depositos: Warehouse,
  articulos: Boxes,
  renovaciones: RefreshCw,
  movimientos: ArrowRightLeft,
  faltas: CalendarX,
  sanciones: Gavel,
  configDisciplina: SlidersHorizontal,
  solicitudes: Plane,
  calendario: CalendarDays,
  configVacaciones: Settings,
  conceptos: Percent,
  horas: Clock,
  horasAdicionales: ClockPlus,
  planillas: FileSpreadsheet,
  recibos: ReceiptText,
  empresa: Landmark,
  unidades: Building2,
  usuarios: UserCog,
  seguridad: ShieldCheck,
};

export function IconoDeNavegacion({ icono, size = 18 }: { readonly icono: IconoNavegacion; readonly size?: number }) {
  const Icono = ICONOS[icono];
  return <Icono size={size} aria-hidden="true" />;
}
