// The drawings of a section with nothing in it (the owner's yes of 2026-12-17, option A of the canvas "OneJur ·
// Desenhos das telas vazias"): twelve line drawings made for OneJur, in one hue, the palette's primary, so they change
// with it when the official identity arrives. Each is picked by the subject of the region it fills, one per region of a
// screen, and drawn by `EmptyState` (its `illustration`), never alone. The colours are the tokens' own: the line is the
// primary, the round ground its lightest tint, the shapes the paper and a deeper tint, so the dark mode draws them on
// its own card with no second set.
import type { CSSProperties, ReactNode } from "react";
import { cn } from "./cn.ts";

// The colours go on the drawing itself, from the tokens, never as utilities: the stylesheet is shared with the public
// site and measured there (budgets.json), and a utility of the logged area would cost every public page. The scan of
// the stylesheet reads every word of this file, attributes and comments included: the book that leans is written as its
// four corners, since the attribute that rotates a shape is also the name of a utility, and it put that rule and its
// variables on every page.
const TINTS = {
  "--drawing-ground": "color-mix(in srgb, hsl(var(--primary)) 7%, hsl(var(--background-paper)))",
  "--drawing-wash": "color-mix(in srgb, hsl(var(--primary)) 12%, hsl(var(--background-paper)))",
  "--drawing-paper": "hsl(var(--background-paper))",
} as CSSProperties;

/** The lightest tint, the round ground every drawing stands on. */
const GROUND: CSSProperties = { fill: "var(--drawing-ground)", stroke: "none" };
/** A deeper tint: the part of the drawing that carries the subject, and the dots around it. */
const WASH: CSSProperties = { fill: "var(--drawing-wash)" };
const SPOT: CSSProperties = { fill: "var(--drawing-wash)", stroke: "none" };
/** The paper a sheet, a card or a column is drawn on. */
const PAPER: CSSProperties = { fill: "var(--drawing-paper)" };
/** The line's own colour, filled: a point that marks. */
const INK: CSSProperties = { fill: "currentColor", stroke: "none" };

const DRAWINGS = {
  /** The cases, the import of a portfolio and a person with no case yet. */
  casos: (
    <>
      <circle cx="60" cy="62" r="48" style={GROUND} />
      <circle cx="102" cy="26" r="4" style={SPOT} />
      <circle cx="18" cy="34" r="6" style={SPOT} />
      <rect x="40" y="22" width="40" height="50" rx="3" style={PAPER} />
      <path d="M48 34h24M48 42h24M48 50h14" />
      <path d="M20 52a4 4 0 0 1 4-4h22l6 6h44a4 4 0 0 1 4 4v32a4 4 0 0 1-4 4H24a4 4 0 0 1-4-4z" style={WASH} />
      <path d="M52 74h16" />
    </>
  ),
  /** The conversations, the team's rooms and the attendant's page. */
  conversas: (
    <>
      <circle cx="60" cy="60" r="48" style={GROUND} />
      <circle cx="104" cy="38" r="5" style={SPOT} />
      <path
        d="M28 26H68A10 10 0 0 1 78 36V52A10 10 0 0 1 68 62H40L26 74L30 62H28A10 10 0 0 1 18 52V36A10 10 0 0 1 28 26Z"
        style={PAPER}
      />
      <path d="M28 38h34M28 48h22" />
      <path
        d="M56 58H92A10 10 0 0 1 102 68V80A10 10 0 0 1 92 90L96 102L84 90H56A10 10 0 0 1 46 80V68A10 10 0 0 1 56 58Z"
        style={WASH}
      />
      <circle cx="62" cy="74" r="2.5" style={INK} />
      <circle cx="74" cy="74" r="2.5" style={INK} />
      <circle cx="86" cy="74" r="2.5" style={INK} />
    </>
  ),
  /** The deadlines, the agenda and a case's hearings. */
  prazos: (
    <>
      <circle cx="56" cy="60" r="48" style={GROUND} />
      <circle cx="104" cy="28" r="5" style={SPOT} />
      <rect x="18" y="28" width="64" height="58" rx="6" style={PAPER} />
      <path d="M18 34a6 6 0 0 1 6-6h52a6 6 0 0 1 6 6v10H18z" style={WASH} />
      <path d="M34 22v12M66 22v12" />
      <path d="M30 57h6M44 57h6M58 57h6M30 71h6M44 71h6" strokeWidth={3} />
      <circle cx="84" cy="80" r="20" style={WASH} />
      <path d="M84 70v10l7 5" />
    </>
  ),
  /** The publications, the filing and a case that has not reached the court. */
  tribunal: (
    <>
      <circle cx="60" cy="62" r="48" style={GROUND} />
      <circle cx="16" cy="30" r="5" style={SPOT} />
      <path d="M20 46L60 24l40 22z" style={WASH} />
      <rect x="24" y="46" width="72" height="7" rx="1" style={PAPER} />
      <rect x="32" y="53" width="8" height="30" style={PAPER} />
      <rect x="48" y="53" width="8" height="30" style={PAPER} />
      <rect x="64" y="53" width="8" height="30" style={PAPER} />
      <rect x="80" y="53" width="8" height="30" style={PAPER} />
      <rect x="22" y="83" width="76" height="7" rx="1" style={WASH} />
      <rect x="16" y="90" width="88" height="7" rx="1" style={PAPER} />
      <circle cx="60" cy="38" r="3" style={INK} />
    </>
  ),
  /** The library and the models of a piece. */
  biblioteca: (
    <>
      <circle cx="60" cy="60" r="48" style={GROUND} />
      <circle cx="104" cy="34" r="5" style={SPOT} />
      <rect x="22" y="34" width="14" height="54" rx="2" style={WASH} />
      <rect x="38" y="26" width="14" height="62" rx="2" style={PAPER} />
      <rect x="54" y="40" width="12" height="48" rx="2" style={WASH} />
      <path d="M82.34 28.56L95.06 31.27L83 88L70.28 85.30z" style={PAPER} />
      <path d="M27 46h4M43 38h4M58 52h4" />
      <path d="M14 88h92" />
    </>
  ),
  /** The approvals and OneJur's work that waits for somebody. */
  aprovacoes: (
    <>
      <circle cx="58" cy="60" r="48" style={GROUND} />
      <circle cx="18" cy="28" r="5" style={SPOT} />
      <path d="M34 18h34l16 16v60a4 4 0 0 1-4 4H34a4 4 0 0 1-4-4V22a4 4 0 0 1 4-4z" style={PAPER} />
      <path d="M68 18v16h16" />
      <path d="M40 44h30M40 54h36M40 64h22" />
      <circle cx="84" cy="84" r="17" style={WASH} />
      <path d="M76 84l6 6 10-12" />
    </>
  ),
  /** The tasks and the controladoria's board. */
  tarefas: (
    <>
      <circle cx="60" cy="62" r="48" style={GROUND} />
      <circle cx="102" cy="30" r="5" style={SPOT} />
      <rect x="28" y="24" width="64" height="76" rx="6" style={PAPER} />
      <rect x="44" y="17" width="32" height="13" rx="4" style={WASH} />
      <rect x="38" y="42" width="10" height="10" rx="2" style={WASH} />
      <rect x="38" y="60" width="10" height="10" rx="2" style={WASH} />
      <rect x="38" y="78" width="10" height="10" rx="2" style={PAPER} />
      <path d="M40.5 47l2.5 2.5 4-5M40.5 65l2.5 2.5 4-5" strokeWidth={2} />
      <path d="M56 47h26M56 65h20M56 83h24" />
    </>
  ),
  /** The books: entries, bills, the bank's lines, the shares and the reports. */
  financeiro: (
    <>
      <circle cx="58" cy="60" r="48" style={GROUND} />
      <circle cx="104" cy="30" r="5" style={SPOT} />
      <path d="M28 18h46v76l-5.75-4-5.75 4-5.75-4-5.75 4-5.75-4-5.75 4-5.75-4L28 94z" style={PAPER} />
      <path d="M36 32h30M36 42h30M36 52h20" />
      <path d="M36 68h30" strokeWidth={3} />
      <path d="M72 78v12c0 3 6 5 14 5s14-2 14-5V78" style={WASH} />
      <path d="M72 84c0 3 6 5 14 5s14-2 14-5" />
      <ellipse cx="86" cy="78" rx="14" ry="5" style={PAPER} />
    </>
  ),
  /** The team, the people, the payroll and the vacancies. */
  equipe: (
    <>
      <circle cx="60" cy="62" r="48" style={GROUND} />
      <circle cx="104" cy="28" r="5" style={SPOT} />
      <circle cx="30" cy="63" r="9" style={PAPER} />
      <path d="M14 92a16 16 0 0 1 32 0z" style={PAPER} />
      <circle cx="90" cy="63" r="9" style={PAPER} />
      <path d="M74 92a16 16 0 0 1 32 0z" style={PAPER} />
      <circle cx="60" cy="50" r="12" style={WASH} />
      <path d="M36 94a24 24 0 0 1 48 0z" style={WASH} />
    </>
  ),
  /** The funnel, the segments, the remarketing and the marketing's content. */
  funil: (
    <>
      <circle cx="60" cy="64" r="46" style={GROUND} />
      <circle cx="44" cy="20" r="4" style={INK} />
      <circle cx="60" cy="13" r="4" style={INK} />
      <circle cx="76" cy="22" r="4" style={INK} />
      <path d="M20 36h80L72 68v28H48V68z" style={WASH} />
      <path d="M31 48h58M40 58h40" />
      <circle cx="60" cy="108" r="4" style={INK} />
    </>
  ),
  /** The numbers, the goals and the results by channel. */
  numeros: (
    <>
      <circle cx="60" cy="60" r="48" style={GROUND} />
      <circle cx="16" cy="32" r="5" style={SPOT} />
      <rect x="18" y="24" width="84" height="70" rx="6" style={PAPER} />
      <rect x="30" y="64" width="11" height="18" rx="2" style={WASH} />
      <rect x="47" y="52" width="11" height="30" rx="2" style={WASH} />
      <rect x="64" y="58" width="11" height="24" rx="2" style={WASH} />
      <rect x="81" y="44" width="11" height="38" rx="2" style={WASH} />
      <path d="M28 82h66" />
      <path d="M35.5 52l17-12 17 6 17-14" />
      <circle cx="86.5" cy="32" r="3" style={INK} />
    </>
  ),
  /** The operator's consoles and every queue with nothing waiting. */
  fila: (
    <>
      <circle cx="60" cy="60" r="48" style={GROUND} />
      <circle cx="102" cy="28" r="5" style={SPOT} />
      <path d="M34 30h52l16 36v22a4 4 0 0 1-4 4H22a4 4 0 0 1-4-4V66z" style={PAPER} />
      <path d="M18 66h24l5 9h26l5-9h24v22a4 4 0 0 1-4 4H22a4 4 0 0 1-4-4z" style={WASH} />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type Drawing = keyof typeof DRAWINGS;

export const DRAWING_NAMES = Object.keys(DRAWINGS) as Drawing[];

/** One drawing of the set, at the size given in pixels (96 in a band, 120 above the words); always beside words. */
export function Illustration({ name, size = 120, className }: { name: Drawing; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
      className={cn("text-primary flex-none", className)}
      style={TINTS}
    >
      {DRAWINGS[name]}
    </svg>
  );
}
