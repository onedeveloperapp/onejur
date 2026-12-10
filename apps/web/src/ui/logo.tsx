// The product's mark (docs/PLANO.md 4.6): the provisional tile in the primary and the name, until the official art
// comes with F8 (rule 9). The name is the BRAND's, never written here.
import { BRAND } from "@onejur/content";
import { cn } from "./cn.ts";

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span aria-hidden className="bg-primary size-8 shrink-0 rounded-[9px]" />
      <span className="text-text-primary-dark text-xl font-extrabold">{BRAND.name}</span>
    </span>
  );
}
