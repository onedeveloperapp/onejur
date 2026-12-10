// A line that tells the person something about the screen (docs/PLANO.md 4.6; the canvas's "o OneJur está atrasado"):
// the hue on the tint and the icon, the words in the text colour. An error is said at once to a reader (alert); the
// others when the reader is free (status).
import type { ReactNode } from "react";
import { cn } from "./cn.ts";
import { ICON, TINT, type Tone } from "./tone.ts";

export function Notice({
  tone = "info",
  icon,
  className,
  children,
}: {
  tone?: Exclude<Tone, "neutral">;
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "text-text-primary flex items-center gap-2.5 rounded-md px-3.5 py-3 text-sm",
        TINT[tone],
        className,
      )}
    >
      {icon ? (
        <span aria-hidden className={cn("flex shrink-0", ICON[tone])}>
          {icon}
        </span>
      ) : null}
      <span className="min-w-0">{children}</span>
    </div>
  );
}
