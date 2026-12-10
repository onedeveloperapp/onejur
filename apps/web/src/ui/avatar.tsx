// A person by their initials (docs/PLANO.md 4.6). The name is said to a reader; the initials are only drawn.
import { cn } from "./cn.ts";

export function initials(name: string): string {
  const words = name.trim().split(/\s+/u).filter(Boolean);
  const first = words[0]?.[0] ?? "";
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? "") : "";
  return (first + last).toLocaleUpperCase("pt-BR");
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      className={cn(
        "bg-grey-50 text-text-primary inline-flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-bold",
        className,
      )}
    >
      <span aria-hidden>{initials(name)}</span>
      <span className="sr-only">{name}</span>
    </span>
  );
}
