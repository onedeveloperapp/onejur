// The top of the home on the deep band (parity SP-001, SP-015, SP-016): a short pill with what the product is, the
// title in two lines (what the visitor does in white, what OneJur does in a gradient of the logo's blue into its cyan, a
// step lighter so it holds 3:1 as large text on the band), the sentence of what it does, the main action and a second
// one, the court systems it is made for as quiet names (never logos), and the product's window, large, across the edge
// between the dark top and the light page. The page's one orchestrated moment is its entrance, CSS that starts with
// the first paint (`app/(site)/_inicio/home.css`), and the wash behind the title drifts a few times and rests. Server component.
import { ArrowRightIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import type { ReactNode } from "react";
import { buttonClass } from "../../../../ui/button.tsx";
import { Section } from "../layout.tsx";

/** The second action on the deep band: a pastel button would read as a grey slab there, so an outline in the contrast text. */
export const ON_DEEP_OUTLINE =
  "inline-flex h-11 items-center justify-center gap-2 rounded-md border border-text-contrast/35 px-5 text-base font-semibold whitespace-nowrap text-text-contrast no-underline transition-colors hover:border-text-contrast hover:bg-text-contrast/10 hover:text-text-contrast";

export interface HeroAction {
  href: string;
  label: string;
}

export function Hero({
  badge,
  lead,
  rest,
  subtitle,
  primary,
  secondary,
  strip,
  media,
}: {
  badge: string;
  /** The first line of the title, the page's h1 with the second. */
  lead: string;
  rest: string;
  subtitle: string;
  primary: HeroAction;
  secondary?: HeroAction;
  strip: { label: string; items: readonly string[] };
  media: ReactNode;
}) {
  return (
    // isolate: the deep band sits at -z-10 inside this section, over the page's own ground; less room over the copy, so
    // the window starts inside the first screen.
    <Section className="isolate overflow-hidden pt-8 md:pt-10">
      <div data-hero className="flex flex-col items-center">
        <div data-hero-copy className="flex flex-col items-center gap-6 text-center">
          <p className="border-text-contrast/20 bg-text-contrast/5 text-text-contrast/85 rounded-full border px-3.5 py-1.5 text-sm font-semibold">
            {badge}
          </p>
          <h1 className="font-display text-display-xl text-text-contrast max-w-5xl font-extrabold text-balance">
            {lead}{" "}
            <span className="from-primary-light to-secondary-light block bg-linear-to-r [box-decoration-break:clone] bg-clip-text text-transparent">
              {rest}
            </span>
          </h1>
          <p className="text-text-contrast/75 max-w-3xl text-lg leading-7 text-balance md:text-xl md:leading-8">
            {subtitle}
          </p>
          {/* data-hero-actions is what the fixed action of a phone watches: it shows once these left the screen. */}
          <div
            data-hero-actions
            className="flex flex-col items-center gap-2 sm:flex-row sm:flex-wrap sm:justify-center"
          >
            <Link href={primary.href} className={buttonClass("primary")}>
              {primary.label}
            </Link>
            {secondary ? (
              <Link href={secondary.href} className={ON_DEEP_OUTLINE}>
                {secondary.label}
                <ArrowRightIcon size={18} aria-hidden />
              </Link>
            ) : null}
          </div>
          <div className="mt-2 flex flex-col items-center gap-2">
            <p className="text-text-contrast/60 font-eyebrow tracking-eyebrow text-xs uppercase">{strip.label}</p>
            <ul className="flex flex-wrap items-center justify-center gap-x-8 gap-y-2">
              {strip.items.map((item) => (
                <li key={item} className="text-text-contrast/65 text-xl font-bold tracking-tight">
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="relative mt-10 w-full">
          <DeepBackdrop />
          {media}
        </div>
      </div>
    </Section>
  );
}

/**
 * The deep band of the top, drawn from the media's wrapper so it ends where the media is: it reaches up past the
 * section's top and out past both sides (the section clips it) and stops a little below the middle of the window, so
 * the screen sits half on the dark top and half on the page. The wash of the primary and the cyan drifts above the copy.
 */
function DeepBackdrop() {
  return (
    <div
      aria-hidden
      className="bg-background-deep pointer-events-none absolute -inset-x-[100vw] -top-[200vh] -z-10"
      style={{ bottom: "42%" }}
    >
      <div
        className="absolute bottom-0 left-1/2 -translate-x-1/2 overflow-hidden"
        style={{ height: "min(62rem, 180vh)", width: "min(90rem, 180vw)" }}
      >
        <div
          className="mkt-aurora absolute inset-0"
          style={{
            background:
              "radial-gradient(38% 42% at 28% 62%, hsl(var(--primary) / 0.42), transparent 70%), radial-gradient(32% 38% at 74% 48%, hsl(var(--secondary) / 0.2), transparent 70%), radial-gradient(50% 30% at 50% 100%, hsl(var(--primary) / 0.25), transparent 75%)",
          }}
        />
      </div>
    </div>
  );
}
