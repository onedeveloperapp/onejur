// Rows of a chapter, the copy on one side and its figure on the other, alternating (parity SP-015): every claim next
// to the object that shows it, and the alternation keeps a long page rhythmic. What is smaller closes the same chapter
// under the rows (three short cards and the main action), one row's gap below them. On a phone the figure follows the
// copy. Server components.
import { CheckIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import type { ReactNode } from "react";
import { buttonClass } from "../../../../ui/button.tsx";
import { cn } from "../../../../ui/cn.ts";
import { Section, SectionHeader } from "../layout.tsx";
import type { HeroAction } from "./hero.tsx";
import { Reveal } from "./reveal.tsx";
import { HUE, type Hue } from "./tone.ts";

export interface FeatureRow {
  title: string;
  body: string;
  bullets?: readonly string[];
  /** The figure: an object of the product, drawn. */
  media: ReactNode;
  /** Under the figure: whose data it is ("Exemplo fictício"). */
  caption: string;
  /** The family's hue on the bullets' checks. */
  hue?: Hue;
  /** The page's main action, repeated as it is. */
  action?: HeroAction;
}

export function FeatureRows({
  id,
  title,
  subtitle,
  items,
  start = "copy",
  children,
}: {
  id?: string;
  title: string;
  subtitle: string;
  items: readonly FeatureRow[];
  /** Which side the first row puts on the left from md: its copy or its figure. */
  start?: "copy" | "media";
  children?: ReactNode;
}) {
  return (
    <Section id={id}>
      <SectionHeader title={title} subtitle={subtitle} />
      <div className="flex flex-col gap-[var(--section-space-sm)]">
        {items.map((item, index) => {
          const mediaLeft = (index % 2 === 1) !== (start === "media");
          return (
            <Reveal key={item.title} className="grid grid-cols-1 items-center gap-8 md:grid-cols-2 md:gap-14">
              <div className={mediaLeft ? "md:order-2" : undefined}>
                <h3 className="font-display text-display-md text-text-primary-dark font-extrabold text-balance">
                  {item.title}
                </h3>
                <p className="text-text-secondary-dark mt-3 leading-7">{item.body}</p>
                {item.bullets && item.bullets.length > 0 ? (
                  <ul className="mt-5 flex flex-col gap-2.5">
                    {item.bullets.map((bullet) => (
                      <li key={bullet} className="text-text-primary flex items-start gap-2.5 leading-6">
                        <CheckIcon
                          size={18}
                          weight="bold"
                          aria-hidden
                          className={cn("mt-0.5 flex-none", HUE[item.hue ?? "primary"].text)}
                        />
                        {bullet}
                      </li>
                    ))}
                  </ul>
                ) : null}
                {item.action ? (
                  <Link href={item.action.href} className={buttonClass("primary", "md", "mt-7")}>
                    {item.action.label}
                  </Link>
                ) : null}
              </div>
              <figure className={cn("m-0 flex min-w-0 flex-col gap-3", mediaLeft ? "md:order-1" : undefined)}>
                {item.media}
                <figcaption className="text-text-secondary text-center text-xs">{item.caption}</figcaption>
              </figure>
            </Reveal>
          );
        })}
        {children}
      </div>
    </Section>
  );
}

export interface SmallCard {
  icon: ReactNode;
  hue: Hue;
  title: string;
  body: string;
}

/** Three short cards, each led by the icon of its idea in its family's hue. */
export function SmallCards({ items }: { items: readonly SmallCard[] }) {
  return (
    <Reveal stagger={0.08} className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((item) => (
        <article
          key={item.title}
          className="border-grey-100 bg-background-paper flex h-full flex-col rounded-3xl border p-7"
        >
          <span
            aria-hidden
            className={cn(
              "mb-5 inline-grid size-12 place-items-center rounded-2xl",
              HUE[item.hue].soft,
              HUE[item.hue].text,
            )}
          >
            {item.icon}
          </span>
          <h3 className="font-display text-text-primary-dark text-xl leading-6 font-bold">{item.title}</h3>
          <p className="text-text-secondary-dark mt-2.5 text-base leading-6">{item.body}</p>
        </article>
      ))}
    </Reveal>
  );
}
