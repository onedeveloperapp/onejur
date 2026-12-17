"use client";

// What a person reads before turning on a way that files on a court's screen (parity TB-087; the review of the setup,
// settings-setup-1): OneJur's browser and the extension file there with each lawyer's login, a court may change its
// screen or limit the automated access, and OneJur never works around a court's restriction. Who decides for the firm
// says the firm is aware as they turn a way on; each lawyer says it as they choose one in a system; one box where the
// same person does both at once. The terms in force, once the operator published them, are folded below; the database
// refuses the way without the box ticked (filing_risk_unaware) and keeps who, when and the term's version.
import { WarningIcon } from "@phosphor-icons/react/ssr";
import type { FilingTerm } from "../../../../domains/tribunais/index.ts";
import { cn } from "../../../../ui/cn.ts";
import { Prose } from "../../../../ui/prose.tsx";
import { ICON, TINT } from "../../../../ui/tone.ts";

export interface RiskWords {
  title: string;
  screen: string;
  court: string;
  firm: string;
  lawyer: string;
  awareFirm: string;
  awareLawyer: string;
  awareBoth: string;
}

export function FilingRisk({
  parts,
  name,
  terms,
  aware,
  onAware,
  error,
  words,
}: {
  /** The firm's ways, said by who decides, the lawyer's own, or both by the same person. */
  parts: readonly ("firm" | "lawyer")[];
  /** The checkbox's name, one per place on the page. */
  name: string;
  /** The terms in force of those parts. */
  terms: readonly FilingTerm[];
  aware: boolean;
  onAware: (aware: boolean) => void;
  /** The refusal said under the box. */
  error?: string | null;
  words: RiskWords;
}) {
  return (
    <div className={cn("flex flex-col gap-3 rounded-md px-4 py-3.5", TINT.warning)}>
      <p className="text-text-primary m-0 flex items-center gap-2 text-sm font-semibold">
        <span aria-hidden className={cn("flex shrink-0", ICON.warning)}>
          <WarningIcon size={18} />
        </span>
        {words.title}
      </p>
      <ul className="text-text-primary m-0 flex list-disc flex-col gap-1 pl-5 text-sm">
        <li>{words.screen}</li>
        <li>{words.court}</li>
        {parts.includes("firm") ? <li>{words.firm}</li> : null}
        {parts.includes("lawyer") ? <li>{words.lawyer}</li> : null}
      </ul>
      {terms.map((term) => (
        <details key={term.title} className="text-sm">
          <summary className="text-text-primary cursor-pointer font-semibold">{term.title}</summary>
          <div className="mt-2 max-h-64 overflow-y-auto pr-1" tabIndex={0} role="region" aria-label={term.title}>
            <Prose text={term.body} className="text-sm" />
          </div>
        </details>
      ))}
      <label className="text-text-primary flex items-start gap-2 text-sm font-semibold">
        <input
          type="checkbox"
          name={name}
          checked={aware}
          onChange={(event) => onAware(event.target.checked)}
          aria-invalid={error ? true : undefined}
          className="accent-primary mt-0.5 size-4 shrink-0"
        />
        {parts.length > 1 ? words.awareBoth : parts.includes("firm") ? words.awareFirm : words.awareLawyer}
      </label>
      {error ? (
        <p className="text-text-primary m-0 flex items-center gap-1.5 text-sm">
          <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** The ways that file on a court's screen, the ones this acknowledgment is about. */
export const automated = (way: string): boolean => way === "browser" || way === "extension";
