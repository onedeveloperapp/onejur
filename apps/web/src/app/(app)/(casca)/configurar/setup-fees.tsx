"use client";

// The firm's fees for every case (FI-041), asked in the setup's step "Assinatura" beside the contract the client signs,
// of who decides for the firm when it keeps its books in OneJur: the entry, the installments and the success share,
// the terms most firms of mass litigation charge. The fields sit in the step's own form, so the step's "Continuar"
// saves them with the rest; the terms this step does not ask (a monthly fee, per hearing, the contract's fine) go with
// them as they are, so saving here never erases what the books' settings said. Nothing is saved while the fields
// say what is already in force.
import { Field } from "../../../../ui/field.tsx";

export const SETUP_FEES = [
  "entry_cents",
  "installments",
  "installment_cents",
  "success_percent",
  "success_min_cents",
] as const;
export type SetupFeeKey = (typeof SETUP_FEES)[number];

export interface SetupFeesData {
  /** Each asked field as the terms in force say it ("1.500,00", "30"), blank where nothing is in force. */
  shown: Record<SetupFeeKey, string>;
  /** The fields of the terms in force this step does not ask, kept as they are. */
  kept: Record<string, string>;
  /** The terms in force for every case, in a line, or null when the firm has none yet. */
  line: string | null;
}

export interface SetupFeesWords {
  title: string;
  lead: string;
  inForce: string;
  none: string;
  labels: Record<SetupFeeKey, string>;
}

const MONEY = new Set<SetupFeeKey>(["entry_cents", "installment_cents", "success_min_cents"]);

/** Whether the step's form says other fees than the ones in force: only then does "Continuar" save them. */
export function feesChanged(form: FormData, data: SetupFeesData): boolean {
  return SETUP_FEES.some((key) => {
    const typed = form.get(key);
    return (typeof typed === "string" ? typed.trim() : "") !== data.shown[key];
  });
}

export function FeesInStep({
  data,
  words,
  error,
}: {
  data: SetupFeesData;
  words: SetupFeesWords;
  /** The field the last save refused, with why. */
  error: { field: string; text: string } | null;
}) {
  return (
    <section className="flex flex-col gap-3" aria-labelledby="passo-honorarios">
      <h3 id="passo-honorarios" className="text-text-primary m-0 text-base font-bold">
        {words.title}
      </h3>
      <p className="text-text-secondary-dark m-0 text-sm">{words.lead}</p>
      <p className="text-text-primary m-0 text-sm">{data.line ? `${words.inForce} ${data.line}` : words.none}</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {SETUP_FEES.map((key) => (
          <Field
            key={key}
            name={key}
            label={words.labels[key]}
            defaultValue={data.shown[key]}
            inputMode={MONEY.has(key) ? "decimal" : key === "installments" ? "numeric" : "decimal"}
            error={error?.field === key ? error.text : null}
          />
        ))}
      </div>
      {Object.entries(data.kept).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
    </section>
  );
}
