// One chapter of the home as a pair (parity SP-015): the copy on one side (its eyebrow on a bar of the family's hue,
// its title, then what backs it: a row of chips or a list with checks, and its actions) and the product working on the
// other, with the caption that says whose data it is. On the deep band it is the page's dark moment after the top: the
// words in the contrast text, the chips a faint veil of it, the second action an outline; a drawn screen keeps its own
// paper card, so it reads as the product on a dark table. On a phone the media follows the copy. Server component.
import { ArrowRightIcon, CheckIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import type { ReactNode } from "react";
import { buttonClass } from "../../../../ui/button.tsx";
import { cn } from "../../../../ui/cn.ts";
import { Section } from "../layout.tsx";
import { ON_DEEP_OUTLINE, type HeroAction } from "./hero.tsx";
import { Reveal } from "./reveal.tsx";
import { HUE, type Hue } from "./tone.ts";

export function Showcase({
  id,
  eyebrow,
  eyebrowHue = "primary",
  title,
  subtitle,
  chips,
  bullets,
  actions,
  media,
  caption,
  mediaSide = "end",
  deep = false,
  paper = false,
}: {
  id?: string;
  eyebrow: string;
  eyebrowHue?: Hue;
  title: string;
  subtitle: string;
  chips?: readonly { icon: ReactNode; label: string; hue: Hue }[];
  bullets?: readonly string[];
  /** The page's main action repeated as it is, and at most a second one. */
  actions?: { primary: HeroAction; secondary?: HeroAction };
  media: ReactNode;
  /** Under the media, when the media does not say it itself: "Exemplo fictício". */
  caption?: string;
  /** The media's side from md; on a phone it always follows the copy. */
  mediaSide?: "start" | "end";
  deep?: boolean;
  paper?: boolean;
}) {
  return (
    <Section id={id} background={deep ? "deep" : paper ? "contrast" : "default"}>
      <Reveal className="grid grid-cols-1 items-center gap-10 md:grid-cols-2 md:gap-14">
        <div className={cn("flex flex-col items-start", mediaSide === "start" && "md:order-2")}>
          <p
            className={cn(
              "font-eyebrow tracking-eyebrow mb-3 flex items-center gap-2.5 text-xs uppercase",
              deep ? "text-text-contrast/70" : "text-text-secondary-dark",
            )}
          >
            <span aria-hidden className={cn("h-1 w-6 flex-none rounded-full", HUE[eyebrowHue].dot)} />
            {eyebrow}
          </p>
          <h2
            className={cn(
              "font-display text-display-lg font-extrabold text-balance",
              deep ? "text-text-contrast" : "text-text-primary-dark",
            )}
          >
            {title}
          </h2>
          <p className={cn("mt-4 text-lg leading-7", deep ? "text-text-contrast/75" : "text-text-secondary-dark")}>
            {subtitle}
          </p>

          {chips && chips.length > 0 ? (
            <ul className="mt-7 flex flex-wrap gap-2">
              {chips.map((chip) => (
                <li
                  key={chip.label}
                  className={cn(
                    "flex items-center gap-2 rounded-full border py-1.5 pr-3.5 pl-1.5 text-sm font-semibold",
                    deep
                      ? "border-text-contrast/15 bg-text-contrast/5 text-text-contrast"
                      : "border-grey-100 bg-background-paper text-text-primary",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "flex size-7 items-center justify-center rounded-full",
                      HUE[chip.hue].soft,
                      HUE[chip.hue].text,
                    )}
                  >
                    {chip.icon}
                  </span>
                  {chip.label}
                </li>
              ))}
            </ul>
          ) : null}

          {bullets && bullets.length > 0 ? (
            <ul className="mt-7 flex flex-col gap-2.5">
              {bullets.map((bullet) => (
                <li
                  key={bullet}
                  className={cn(
                    "flex items-start gap-2.5 leading-6",
                    deep ? "text-text-contrast/85" : "text-text-primary",
                  )}
                >
                  <CheckIcon
                    size={18}
                    weight="bold"
                    aria-hidden
                    className={cn("mt-0.5 flex-none", deep ? "text-secondary-light" : "text-primary")}
                  />
                  {bullet}
                </li>
              ))}
            </ul>
          ) : null}

          {actions ? (
            <div className="mt-8 flex flex-col items-start gap-2 sm:flex-row sm:flex-wrap">
              <Link href={actions.primary.href} className={buttonClass("primary")}>
                {actions.primary.label}
              </Link>
              {actions.secondary ? (
                <Link href={actions.secondary.href} className={deep ? ON_DEEP_OUTLINE : buttonClass("outline")}>
                  {actions.secondary.label}
                  {deep ? <ArrowRightIcon size={18} aria-hidden /> : null}
                </Link>
              ) : null}
            </div>
          ) : null}
        </div>

        <figure className={cn("m-0 flex min-w-0 flex-col gap-3", mediaSide === "start" && "md:order-1")}>
          {media}
          {caption ? (
            <figcaption className={cn("text-center text-xs", deep ? "text-text-contrast/65" : "text-text-secondary")}>
              {caption}
            </figcaption>
          ) : null}
        </figure>
      </Reveal>
    </Section>
  );
}
