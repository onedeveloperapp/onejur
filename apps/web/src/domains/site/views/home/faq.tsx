// The firm's questions before it changes systems (parity SP-001, SP-015): each one opens in place (`details`, no
// script), the list on the left and, beside it, a card for who did not find their question, with the way to ask. The
// same items are the page's FAQPage structured data, so nothing is said twice by hand. Server component.
import Link from "next/link";
import { buttonClass } from "../../../../ui/button.tsx";
import { JsonLd } from "../json-ld.tsx";
import { Section, SectionHeader } from "../layout.tsx";
import type { HeroAction } from "./hero.tsx";
import { Reveal } from "./reveal.tsx";

export interface FaqItem {
  question: string;
  answer: string;
}

export function Faq({
  id,
  title,
  subtitle,
  items,
  aside,
}: {
  id?: string;
  title: string;
  subtitle: string;
  items: readonly FaqItem[];
  aside: { title: string; body: string; action: HeroAction };
}) {
  return (
    <Section id={id}>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: items.map((item) => ({
            "@type": "Question",
            name: item.question,
            acceptedAnswer: { "@type": "Answer", text: item.answer },
          })),
        }}
      />
      <SectionHeader title={title} subtitle={subtitle} />
      <div className="grid grid-cols-1 items-start gap-6 md:grid-cols-[1.6fr_1fr] md:gap-8">
        <Reveal className="flex w-full flex-col gap-2">
          {items.map((item) => (
            <details key={item.question} className="group border-grey-100 bg-background-paper rounded-2xl border">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-4 [&::-webkit-details-marker]:hidden">
                <h3 className="text-text-primary text-base font-bold">{item.question}</h3>
                {/* A chevron of two borders, turned up when the answer is open. */}
                <span
                  aria-hidden
                  className="border-text-secondary mr-1 size-2 flex-none rotate-45 border-r-2 border-b-2 transition-transform group-open:rotate-[225deg]"
                />
              </summary>
              <p className="text-text-secondary-dark px-6 pb-6 leading-6">{item.answer}</p>
            </details>
          ))}
        </Reveal>
        <div className="bg-grey-50 flex flex-col items-center gap-3 rounded-4xl px-8 py-12 text-center md:sticky md:top-28">
          <h3 className="text-text-primary-dark text-xl font-bold">{aside.title}</h3>
          <p className="text-text-secondary-dark max-w-xs leading-6">{aside.body}</p>
          <Link href={aside.action.href} className={buttonClass("outline", "md", "mt-2")}>
            {aside.action.label}
          </Link>
        </div>
      </div>
    </Section>
  );
}
