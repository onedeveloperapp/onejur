// The client's side of OneJur on the home (parity SP-001, SP-015): the pain answered in the object it happens in, a
// large phone in the centre with the client's question answered on the firm's WhatsApp, two short dark cards on each
// side and the client's own words as the title, so the point lands before a word is read. On a phone the phone comes
// first and the cards follow it. The phone is drawn with tokens (a bezel of the deep band, the island, the status
// line) around real words, and its messages arrive one after the other when it reaches the screen. Server components.
import { BatteryFullIcon, BriefcaseIcon, CellSignalFullIcon, PaperPlaneRightIcon } from "@phosphor-icons/react/ssr";
import type { ReactNode } from "react";
import { cn } from "../../../../ui/cn.ts";
import { Section, SectionHeader } from "../layout.tsx";
import { Reveal } from "./reveal.tsx";
import { HUE, type Hue } from "./tone.ts";

export interface StageCard {
  icon: ReactNode;
  hue: Hue;
  title: string;
  body: string;
}

export interface ChatMessage {
  /** The firm on the left, the client on the right, as on the client's own phone. */
  from: "firm" | "client";
  text: string;
  time: string;
}

function Card({ card }: { card: StageCard }) {
  return (
    <li className="bg-background-deep flex flex-col gap-2.5 rounded-2xl p-5">
      <span
        aria-hidden
        className={cn("bg-text-contrast/10 flex size-10 items-center justify-center rounded-xl", HUE[card.hue].text)}
      >
        {card.icon}
      </span>
      <h3 className="text-text-contrast text-base leading-5 font-bold">{card.title}</h3>
      <p className="text-text-contrast/75 text-sm leading-5">{card.body}</p>
    </li>
  );
}

export function PhoneStage({
  id,
  eyebrow,
  title,
  subtitle,
  phone,
  caption,
  left,
  right,
}: {
  id?: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  phone: ReactNode;
  /** Under the phone: whose data it is. */
  caption: string;
  left: readonly StageCard[];
  right: readonly StageCard[];
}) {
  return (
    // The top's "Ver como funciona" leads here: room for the sticky bar above it.
    <Section id={id} className="scroll-mt-20">
      <SectionHeader eyebrow={eyebrow} title={title} subtitle={subtitle} />
      <Reveal className="grid grid-cols-1 items-center gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,21rem)_minmax(0,1fr)] md:gap-8">
        <figure className="m-0 flex min-w-0 flex-col gap-3 md:order-2">
          {phone}
          <figcaption className="text-text-secondary text-center text-xs">{caption}</figcaption>
        </figure>
        <ul className="m-0 flex list-none flex-col gap-4 p-0 md:order-1">
          {left.map((card) => (
            <Card key={card.title} card={card} />
          ))}
        </ul>
        <ul className="m-0 flex list-none flex-col gap-4 p-0 md:order-3">
          {right.map((card) => (
            <Card key={card.title} card={card} />
          ))}
        </ul>
      </Reveal>
    </Section>
  );
}

/** A phone around the client's screen: the bezel in the deep band's neutral, the island and the status line. */
export function PhoneFrame({ time, children }: { time: string; children: ReactNode }) {
  return (
    <div className="bg-background-deep shadow-darker-md mx-auto w-full max-w-80 rounded-4xl p-2">
      <div className="bg-background relative flex flex-col overflow-hidden rounded-3xl">
        <div
          aria-hidden
          className="text-text-primary relative flex h-9 items-center justify-between px-6 text-xs font-bold"
        >
          <span>{time}</span>
          <span className="bg-background-deep absolute top-2 left-1/2 h-5 w-20 -translate-x-1/2 rounded-full" />
          <span className="flex items-center gap-1">
            <CellSignalFullIcon size={12} weight="fill" />
            <BatteryFullIcon size={14} weight="fill" />
          </span>
        </div>
        {children}
      </div>
    </div>
  );
}

/** The client's conversation with the firm's WhatsApp number: who the client talks to is always the firm. */
export function ClientChat({
  firm,
  status,
  inputLabel,
  messages,
}: {
  firm: string;
  status: string;
  inputLabel: string;
  messages: readonly ChatMessage[];
}) {
  return (
    <div className="flex flex-col">
      <div className="border-grey-100 flex items-center gap-3 border-b px-4 pb-3">
        <span className="bg-primary-fill text-text-contrast flex size-9 flex-none items-center justify-center rounded-full">
          <BriefcaseIcon size={16} />
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="text-text-primary truncate text-sm font-bold">{firm}</span>
          <span className="text-text-secondary text-xs">{status}</span>
        </span>
      </div>
      <Reveal stagger={0.45} className="bg-grey-25 flex flex-col gap-2 px-3 py-4">
        {messages.map((message, index) => (
          <div
            key={index}
            className={cn(
              "flex flex-col gap-1.5 rounded-2xl px-3 py-2 text-sm leading-5 shadow-2xs",
              message.from === "firm"
                ? "bg-background-paper text-text-primary mr-8 self-start rounded-tl-md"
                : "bg-primary-fill text-text-contrast ml-8 self-end rounded-tr-md",
            )}
          >
            <span>{message.text}</span>
            {/* The client's time keeps the bubble's own white: a dimmed white reads 3.4:1 on the blue. */}
            <span className={cn("self-end text-xs", message.from === "firm" && "text-text-secondary")}>
              {message.time}
            </span>
          </div>
        ))}
      </Reveal>
      <div aria-hidden className="flex items-center gap-2 px-3 py-3">
        <span className="border-grey-100 text-text-secondary flex-1 rounded-full border px-4 py-2 text-xs">
          {inputLabel}
        </span>
        <span className="bg-primary-fill text-text-contrast flex size-8 flex-none items-center justify-center rounded-full">
          <PaperPlaneRightIcon size={14} weight="fill" />
        </span>
      </div>
    </div>
  );
}
