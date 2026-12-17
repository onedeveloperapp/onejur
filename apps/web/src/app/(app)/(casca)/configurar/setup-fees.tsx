"use client";

// The firm's fees for every case (FI-041), asked in the setup's step "Assinatura" beside the contract the client signs,
// of who decides for the firm when it keeps its books in OneJur: the entry, the installments and the success share,
// the terms most firms of mass litigation charge. The fields sit in the step's own form, so the step's "Continuar"
// saves them with the rest; the terms this step does not ask (a monthly fee, per hearing, the contract's fine) go with
// them as they are, so saving here never erases what the books' settings said. Nothing is saved while the fields
// say what is already in force. Where OneJur read the fees of the firm's contract (FI-042), the line above says where
// the reading stands, and the fields it filled say "Lido do contrato" until somebody writes over them; "Ler de novo"
// is a button of its own type, so it never sends the step.
import { useState } from "react";
import { ReadAgain } from "../../../../domains/financeiro/client.dinheiro.ts";
import { Field } from "../../../../ui/field.tsx";
import { StateLine } from "../../../../ui/state-line.tsx";
import { readFeesAgainAction } from "../financeiro/configuracao/dinheiro-actions.ts";
import type { SetupFeesData, SetupFeesWords } from "./setup-fees-shape.ts";

/** Whether the step's form says other fees than the ones in force: only then does "Continuar" save them. */
export function feesChanged(form: FormData, data: SetupFeesData): boolean {
  return data.fields.some(({ key }) => {
    const typed = form.get(key);
    return (typeof typed === "string" ? typed.trim() : "") !== data.inForce[key];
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
      {data.reading ? (
        <div className="flex flex-col gap-1">
          <StateLine
            doing={data.reading.text}
            tone={data.reading.tone}
            statusBelow
            aside={
              data.reading.ask ? (
                <ReadAgain
                  act={readFeesAgainAction}
                  words={{ label: data.reading.ask, asking: words.asking, failed: words.failed, errors: words.errors }}
                />
              ) : null
            }
          />
          {data.reading.note ? <p className="text-text-muted m-0 text-xs">{data.reading.note}</p> : null}
        </div>
      ) : null}
      <FeeFields key={data.stamp} data={data} words={words} error={error} />
    </section>
  );
}

/** The fields, each one read from the contract marked until somebody writes over it. */
function FeeFields({
  data,
  words,
  error,
}: {
  data: SetupFeesData;
  words: SetupFeesWords;
  error: { field: string; text: string } | null;
}) {
  const [written, setWritten] = useState<ReadonlySet<string>>(new Set());
  return (
    <>
      <div
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
        onInput={(event) => {
          const name = (event.target as HTMLInputElement).name;
          if (name && !written.has(name)) setWritten(new Set([...written, name]));
        }}
      >
        {data.fields.map(({ key, kind, label }) => (
          <Field
            key={key}
            name={key}
            label={label}
            defaultValue={data.shown[key]}
            inputMode={kind === "count" ? "numeric" : "decimal"}
            hint={data.read.includes(key) && !written.has(key) ? words.readMark : undefined}
            error={error?.field === key ? error.text : null}
          />
        ))}
      </div>
      {Object.entries(data.kept).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
    </>
  );
}
