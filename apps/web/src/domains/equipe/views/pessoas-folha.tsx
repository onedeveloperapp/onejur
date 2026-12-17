"use client";

// The islands of the month's payroll (parity TR-065, TR-066): the accountant's report sent for OneJur to read (the
// generic island of F2; the lines come to the month by themselves, and the page is read again); each line of the month,
// its values marked "Lido" until somebody writes over them, a value OneJur could not read typed, a name the Time does
// not have asked in its own line ("Incluir como empregado", "É uma pessoa do Time", "Não é do escritório"); and the
// closing, with the fifth working day of the month after proposed and changed by the person. On a phone each line is a
// block. What came of each act is said in its place; what was typed stays when it is refused.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../ui/button.tsx";
import { Chip } from "../../../ui/chip.tsx";
import { Dialog } from "../../../ui/dialog.tsx";
import { Field } from "../../../ui/field.tsx";
import { ReadDocument, type ReadDocumentActions, type ReadDocumentWords } from "../../../ui/read-document.tsx";
import { SelectField } from "../../../ui/select-field.tsx";
import { centsFromTyped, moneyOf, typedOf } from "./pessoas-dinheiro.ts";

type Outcome = { code: string | null };

export interface PayrollSendWords {
  reading: ReadDocumentWords;
  read: string;
  notPayroll: string;
}

/** The report sent and read: the island says what came of it, and the page shows the lines. */
export function PayrollSend({ actions, words }: { actions: ReadDocumentActions; words: PayrollSendWords }) {
  const router = useRouter();
  return (
    <ReadDocument
      actions={actions}
      words={words.reading}
      onRead={(result) => {
        router.refresh();
        const lines = Array.isArray(result.lines) ? result.lines.length : 0;
        return result.isPayroll === true && lines > 0 ? words.read : words.notPayroll;
      }}
    />
  );
}

export const PAYROLL_VALUES = ["gross", "charges", "benefits", "net"] as const;
export type PayrollValue = (typeof PAYROLL_VALUES)[number];

export interface PayrollLineView {
  id: string;
  reportName: string;
  /** The CPF the report gave, its middle only. */
  cpf: string | null;
  personId: string | null;
  person: string | null;
  /** The bond and the cost centre, already said. */
  detail: string | null;
  cents: Record<PayrollValue, number | null>;
  read: PayrollValue[];
  setAside: boolean;
}

export interface PayrollLineWords {
  values: Record<PayrollValue, string>;
  readMark: string;
  missing: string;
  /** "O Time não tem {name}." */
  unknown: string;
  /** "No relatório: {name}" */
  reportName: string;
  includeEmployee: string;
  includeIntern: string;
  isPerson: string;
  choosePerson: string;
  notFirm: string;
  setAside: string;
  backIn: string;
  save: string;
  saving: string;
  saved: string;
  failed: string;
  errors: Record<string, string>;
}

export function PayrollLine({
  line,
  people,
  writes,
  words,
  save,
}: {
  line: PayrollLineView;
  people: { id: string; name: string }[];
  writes: boolean;
  words: PayrollLineWords;
  save: (input: { line: string; fields: Record<string, unknown> }) => Promise<Outcome>;
}) {
  const router = useRouter();
  const [typed, setTyped] = useState<Record<PayrollValue, string>>({
    gross: typedOf(line.cents.gross),
    charges: typedOf(line.cents.charges),
    benefits: typedOf(line.cents.benefits),
    net: typedOf(line.cents.net),
  });
  const [person, setPerson] = useState("");
  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, start] = useTransition();

  const send = (fields: Record<string, unknown>) =>
    start(async () => {
      const outcome = await save({ line: line.id, fields }).catch(() => ({ code: "failed" }));
      if (outcome.code) {
        setSaid({ text: words.errors[outcome.code] ?? words.failed, error: true });
        return;
      }
      setSaid({ text: words.saved, error: false });
      router.refresh();
    });

  const changed = PAYROLL_VALUES.filter((value) => {
    const cents = centsFromTyped(typed[value]);
    return typed[value].trim() !== "" && cents !== null && cents !== line.cents[value];
  });
  const wrong = PAYROLL_VALUES.some((value) => typed[value].trim() !== "" && centsFromTyped(typed[value]) === null);

  return (
    <li className="border-grey-100 flex flex-col gap-3 border-t py-4 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="flex min-w-0 flex-col">
          <span className="text-text-primary font-semibold">{line.person ?? line.reportName}</span>
          <span className="text-text-muted text-sm">
            {[line.person ? words.reportName.replace("{name}", line.reportName) : null, line.cpf, line.detail]
              .filter(Boolean)
              .join(" · ")}
          </span>
        </span>
        {line.setAside ? <span className="text-text-muted text-sm">{words.setAside}</span> : null}
      </div>
      {line.personId === null && !line.setAside ? (
        <div className="bg-warning-tint flex flex-col gap-2 rounded-md px-3.5 py-3">
          <span className="text-text-primary text-sm font-semibold">
            {words.unknown.replace("{name}", line.reportName)}
          </span>
          {writes ? (
            <div className="flex flex-wrap items-end gap-2">
              <Button size="sm" variant="outline" disabled={pending} onClick={() => send({ include: "empregado" })}>
                {words.includeEmployee}
              </Button>
              <Button size="sm" variant="outline" disabled={pending} onClick={() => send({ include: "estagiario" })}>
                {words.includeIntern}
              </Button>
              {people.length > 0 ? (
                <span className="flex flex-wrap items-end gap-2">
                  <SelectField
                    name={`pessoa-${line.id}`}
                    label={words.isPerson}
                    options={people.map((p) => ({ value: p.id, label: p.name }))}
                    placeholder={words.choosePerson}
                    value={person}
                    onChange={(event) => setPerson(event.target.value)}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={pending || !person}
                    onClick={() => send({ team_person_id: person })}
                  >
                    {words.save}
                  </Button>
                </span>
              ) : null}
              <Button size="sm" variant="text" disabled={pending} onClick={() => send({ set_aside: true })}>
                {words.notFirm}
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
      {line.setAside ? (
        writes ? (
          <Button
            size="sm"
            variant="text"
            className="self-start"
            disabled={pending}
            onClick={() => send({ set_aside: false })}
          >
            {words.backIn}
          </Button>
        ) : null
      ) : (
        <form
          className="grid grid-cols-2 gap-3 sm:grid-cols-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (wrong || changed.length === 0) return;
            send(Object.fromEntries(changed.map((value) => [`${value}_cents`, centsFromTyped(typed[value])])));
          }}
        >
          {PAYROLL_VALUES.map((value) =>
            writes ? (
              <Field
                key={value}
                name={`${value}-${line.id}`}
                label={words.values[value]}
                inputMode="decimal"
                value={typed[value]}
                placeholder={line.cents[value] === null ? words.missing : undefined}
                hint={
                  line.read.includes(value) && !changed.includes(value) ? (
                    <Chip tone="primary">{words.readMark}</Chip>
                  ) : null
                }
                error={typed[value].trim() !== "" && centsFromTyped(typed[value]) === null ? words.errors.cents : null}
                onChange={(event) => setTyped((current) => ({ ...current, [value]: event.target.value }))}
              />
            ) : (
              <span key={value} className="flex flex-col gap-1">
                <span className="text-text-muted text-xs">{words.values[value]}</span>
                <span className="text-text-primary tabular-nums">
                  {line.cents[value] === null ? words.missing : moneyOf(line.cents[value])}
                </span>
              </span>
            ),
          )}
          {writes && changed.length > 0 ? (
            <Button
              type="submit"
              size="sm"
              className="col-span-2 self-end justify-self-start"
              disabled={pending || wrong}
            >
              {pending ? words.saving : words.save}
            </Button>
          ) : null}
        </form>
      )}
      {said ? (
        <span role={said.error ? "alert" : "status"} className="text-text-secondary-dark text-sm">
          {said.text}
        </span>
      ) : null}
    </li>
  );
}

export interface PayrollCloseWords {
  payOn: string;
  payOnHint: string;
  close: string;
  closing: string;
  /** "Folha fechada. {count} contas a pagar escritas nos livros." */
  done: string;
  /** The question before closing: a closed month never changes and its bills are in the books. */
  confirmTitle: string;
  /** "O {brand} escreve nos livros as contas de {count} pessoas, com o líquido e os benefícios em {day}...", {day} left. */
  confirmLine: string;
  /** The month's sums, already in reais: "Líquido R$ ... · Encargos R$ ... · Benefícios R$ ...". */
  confirmSums: string;
  confirmFinal: string;
  back: string;
  failed: string;
  errors: Record<string, string>;
}

/** A day "2026-12-15" as a person reads it, "15/12/2026". */
function shownDay(day: string): string {
  return `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;
}

export function PayrollClose({
  month,
  proposed,
  ready,
  words,
  close,
}: {
  month: string;
  proposed: string;
  /** Every line is the Time's or set aside and every value is there: the page counted it. */
  ready: boolean;
  words: PayrollCloseWords;
  close: (input: { month: string; payOn: string }) => Promise<Outcome & { bills: number }>;
}) {
  const router = useRouter();
  const [payOn, setPayOn] = useState(proposed);
  const [asking, setAsking] = useState(false);
  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, start] = useTransition();
  const send = () =>
    start(async () => {
      const outcome = await close({ month, payOn }).catch(() => ({ code: "failed", bills: 0 }));
      setAsking(false);
      if (outcome.code) {
        setSaid({ text: words.errors[outcome.code] ?? words.failed, error: true });
        return;
      }
      setSaid({ text: words.done.replace("{count}", String(outcome.bills)), error: false });
      router.refresh();
    });
  return (
    <>
      <form
        className="flex flex-wrap items-end gap-3"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          // Closing writes the month's bills and the month never changes after it: asked in front of the person first.
          if (!payOn) {
            setSaid({ text: words.errors.pay_on ?? words.failed, error: true });
            return;
          }
          setSaid(null);
          setAsking(true);
        }}
      >
        <Field
          name="pay_on"
          type="date"
          label={words.payOn}
          hint={words.payOnHint}
          value={payOn}
          onChange={(event) => setPayOn(event.target.value)}
        />
        <Button type="submit" disabled={pending || !ready}>
          {pending ? words.closing : words.close}
        </Button>
        {said ? (
          <span role={said.error ? "alert" : "status"} className="text-text-secondary-dark w-full text-sm">
            {said.text}
          </span>
        ) : null}
      </form>
      <Dialog
        open={asking}
        onClose={() => {
          if (!pending) setAsking(false);
        }}
        title={words.confirmTitle}
        unsaved={false}
        footer={(back) => (
          <>
            <Button variant="outline" onClick={back} disabled={pending}>
              {words.back}
            </Button>
            <Button variant="primary" onClick={send} disabled={pending}>
              {pending ? words.closing : words.close}
            </Button>
          </>
        )}
      >
        <div className="flex flex-col gap-2 text-sm">
          <p className="text-text-primary">{words.confirmLine.replace("{day}", payOn ? shownDay(payOn) : "")}</p>
          <p className="text-text-secondary-dark tabular-nums">{words.confirmSums}</p>
          <p className="text-text-secondary-dark">{words.confirmFinal}</p>
        </div>
      </Dialog>
    </>
  );
}
