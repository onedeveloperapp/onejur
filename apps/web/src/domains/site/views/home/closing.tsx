// The last call of the home (parity SP-001, SP-015): the deep band as a rounded panel inside the page, plain, with the
// page's main action as it is everywhere and, when there is one, the second as a quiet link. The button is light on
// the band, its words in the band's own colour. Server component.
import Link from "next/link";
import { Section } from "../layout.tsx";
import type { HeroAction } from "./hero.tsx";
import { Reveal } from "./reveal.tsx";

export function Closing({
  title,
  subtitle,
  action,
  secondary,
}: {
  title: string;
  subtitle: string;
  action: HeroAction;
  secondary?: HeroAction;
}) {
  return (
    <Section>
      <Reveal>
        <div className="bg-background-deep text-text-contrast flex flex-col items-start gap-4 rounded-4xl px-6 py-14 md:px-14 md:py-20">
          <h2 className="font-display text-display-lg max-w-3xl font-extrabold text-balance">{title}</h2>
          <p className="text-text-contrast/75 max-w-2xl text-lg leading-7">{subtitle}</p>
          <div className="mt-2 flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <Link
              href={action.href}
              className="bg-text-contrast text-background-deep hover:bg-text-contrast/90 hover:text-background-deep shadow-darker-sm inline-flex h-11 items-center justify-center rounded-md px-5 text-base font-semibold whitespace-nowrap no-underline transition-colors"
            >
              {action.label}
            </Link>
            {secondary ? (
              <Link
                href={secondary.href}
                className="text-text-contrast/85 border-text-contrast/40 hover:border-text-contrast hover:text-text-contrast border-b pb-0.5 text-sm font-semibold no-underline transition-colors"
              >
                {secondary.label}
              </Link>
            ) : null}
          </div>
        </div>
      </Reveal>
    </Section>
  );
}
