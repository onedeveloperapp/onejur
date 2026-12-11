// A person by their photo or, with none, by their initials (docs/PLANO.md 4.6). The name is said to a reader; the
// picture and the initials are only drawn. The initials stay under the photo, so one that does not open leaves them.
import { cn } from "./cn.ts";
import { LOCALE } from "@onejur/content";

export function initials(name: string): string {
  const words = name.trim().split(/\s+/u).filter(Boolean);
  const first = words[0]?.[0] ?? "";
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? "") : "";
  return (first + last).toLocaleUpperCase(LOCALE);
}

export function Avatar({ name, src, className }: { name: string; src?: string | null; className?: string }) {
  return (
    <span
      className={cn(
        "bg-grey-50 text-text-primary relative inline-flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full text-sm font-bold",
        className,
      )}
    >
      <span aria-hidden>{initials(name)}</span>
      {src ? (
        // The photo is a file of the firm, opened by a short signed address: no image optimizer in between.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="absolute inset-0 size-full object-cover" />
      ) : null}
      <span className="sr-only">{name}</span>
    </span>
  );
}
