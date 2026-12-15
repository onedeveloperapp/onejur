// The site's vertical rhythm and bounds (docs/PLANO.md 4.6; parity SP-015): every section of every public page is a
// Section, with the width and the spacing of the marketing tokens, never decided per page; SectionHeader keeps the
// hierarchy of a section's title the same everywhere, and exactly one h1 per page. Server components, no client code.
import type { ReactNode } from "react";
import { cn } from "../../../ui/cn.ts";

const SPACING = {
  default: "py-[var(--section-space)]",
  compact: "py-[var(--section-space-sm)]",
} as const;

const BACKGROUND = {
  default: "",
  paper: "bg-background-paper",
  "primary-soft": "bg-primary/5",
  contrast: "bg-background-paper border-grey-100 border-y",
  /** The deep band (rule 13): dark under any palette, its words in the contrast text. */
  deep: "bg-background-deep text-text-contrast",
} as const;

/** Depth layers that change the background along a page, from the tokens. */
const DECOR: Record<string, ReactNode> = {
  none: null,
  glow: (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden"
      style={{ background: "radial-gradient(ellipse 70% 45% at 50% 8%, hsl(var(--primary) / 0.14), transparent 70%)" }}
    />
  ),
  grid: (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0"
      style={{
        backgroundImage:
          "linear-gradient(hsl(var(--grey-100) / 0.5) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--grey-100) / 0.5) 1px, transparent 1px)",
        backgroundSize: "56px 56px",
        maskImage: "linear-gradient(to bottom, black 0%, transparent 85%)",
      }}
    />
  ),
  dots: (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0"
      style={{
        backgroundImage: "radial-gradient(hsl(var(--grey-200) / 0.55) 1px, transparent 1px)",
        backgroundSize: "22px 22px",
        maskImage: "radial-gradient(ellipse 70% 55% at 50% 0%, black, transparent 78%)",
      }}
    />
  ),
};

export function Container({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("mx-auto w-full max-w-[var(--container-max)] px-[var(--container-px)]", className)}>
      {children}
    </div>
  );
}

export function Section({
  id,
  spacing = "default",
  background = "default",
  decor = "none",
  bleed = false,
  className,
  children,
}: {
  id?: string;
  spacing?: keyof typeof SPACING;
  background?: keyof typeof BACKGROUND;
  decor?: keyof typeof DECOR;
  /** Skip the inner Container (full-bleed content manages its own bounds). */
  bleed?: boolean;
  className?: string;
  children: ReactNode;
}) {
  // overflow-x-clip: a decorative layer may reach past the container but never widens the page at 375 px.
  return (
    <section
      className={cn("relative w-full overflow-x-clip", SPACING[spacing], BACKGROUND[background], className)}
      id={id}
    >
      {DECOR[decor]}
      <div className="relative">{bleed ? children : <Container>{children}</Container>}</div>
    </section>
  );
}

/** The heading of a section: eyebrow, display title and lead; `as="h1"` only where the page's title is. */
export function SectionHeader({
  eyebrow,
  title,
  subtitle,
  align = "center",
  as: Heading = "h2",
  className,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  align?: "start" | "center";
  as?: "h1" | "h2";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mb-10 flex max-w-2xl flex-col gap-3 md:mb-14",
        align === "center" ? "mx-auto items-center text-center" : "items-start text-left",
        className,
      )}
    >
      {eyebrow ? <p className="text-primary font-eyebrow tracking-eyebrow text-xs uppercase">{eyebrow}</p> : null}
      <Heading className="font-display text-display-lg text-text-primary-dark font-extrabold text-balance">
        {title}
      </Heading>
      {subtitle ? <p className="text-text-secondary-dark text-lg leading-7">{subtitle}</p> : null}
    </div>
  );
}
