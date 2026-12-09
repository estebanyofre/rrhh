import type { ReactNode } from "react";
import { CircleAlert } from "lucide-react";

export function Alerta({ children }: { readonly children: ReactNode }) {
  return (
    <p
      role="alert"
      className="flex items-start gap-2 rounded-[10px] bg-coral/40 px-3 py-2 text-[13px] leading-relaxed text-coral-strong"
    >
      <CircleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}
