import type { ComponentProps } from "react";
import { cn } from "cn";

export function Input({ className, type = "text", ...props }: ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-10 w-full rounded-[10px] border border-border-control bg-surface px-3 text-sm text-text",
        "placeholder:text-text-3 transition-colors duration-150 outline-none",
        "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30",
        "aria-invalid:border-coral-strong aria-invalid:ring-3 aria-invalid:ring-coral-strong/20",
        "disabled:cursor-not-allowed disabled:opacity-60",
        className,
      )}
      {...props}
    />
  );
}
