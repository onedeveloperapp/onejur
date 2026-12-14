// A count (docs/PLANO.md 4.6): white on the primary, as a tag beside a word or on the corner of an icon button; on the
// red of risk when something it counts is past its time (TR-012). The number is said by the label of what it rides on,
// so the badge itself is hidden from a reader there.
import { cn } from "./cn.ts";

export function Badge({
  count,
  corner = false,
  late = false,
  className,
}: {
  count: number;
  corner?: boolean;
  late?: boolean;
  className?: string;
}) {
  if (count <= 0) return null;
  return (
    <span
      aria-hidden={corner || undefined}
      className={cn(
        late ? "bg-error" : "bg-primary-fill",
        "text-text-contrast inline-flex items-center justify-center text-xs leading-none font-bold tabular-nums",
        corner
          ? "absolute -top-1.5 -right-1.5 h-5 min-w-5 rounded-full px-1.5"
          : "rounded-2xs h-[22px] min-w-[22px] px-2",
        className,
      )}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}
