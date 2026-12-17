"use client";

// The POP OneJur proposes on a confirmed deadline's card (parity TR-034; the canvas of 2026-12-03: OneJur proposes, a
// person applies): the POP of the deadline's act, each step with its day counted by the rule over the court's calendar
// and whose it would be (OneJur's own work said as OneJur's), with "Aplicar" or "Não usar POP neste prazo"; one answer
// per deadline. And the POPs a case may get by hand (TR-037), one chosen and applied.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../ui/button.tsx";
import { Dialog } from "../../../ui/dialog.tsx";
import { fillTemplate } from "../../../ui/fill-template.ts";
import { SelectField } from "../../../ui/select-field.tsx";
import { shortDay, type ProposedStep } from "./tasks.ts";

type Settled = { code: string | null };

export function PopProposalBox({
  deadline,
  popId,
  name,
  steps,
  apply,
  decline,
  words,
}: {
  deadline: string;
  popId: string;
  name: string;
  steps: ProposedStep[];
  apply: (pop: string, deadline: string) => Promise<Settled>;
  decline: (deadline: string) => Promise<Settled>;
  words: Record<string, string>;
}) {
  const router = useRouter();
  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, start] = useTransition();
  const w = (key: string, values?: Record<string, string | number>) =>
    values ? fillTemplate(words[key] ?? key, values) : (words[key] ?? key);
  const act = (work: () => Promise<Settled>, done: string) =>
    start(async () => {
      const result = await work().catch(() => ({ code: "failed" }));
      if (result.code) setSaid({ text: words[`error.${result.code}`] ?? w("error.failed"), error: true });
      else {
        setSaid({ text: done, error: false });
        router.refresh();
      }
    });
  return (
    <div className="bg-grey-25 border-grey-100 flex flex-col gap-2 rounded-md border px-3.5 py-3">
      <span className="text-text-primary text-sm font-semibold">{w("proposal.title", { name })}</span>
      <ol className="text-text-primary m-0 flex list-none flex-col gap-1 p-0 text-sm">
        {steps.map((step, index) => (
          <li key={index} className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-text-muted w-12 shrink-0 tabular-nums">{step.day ? shortDay(step.day) : ""}</span>
            <span>{step.title}</span>
            <span className="text-text-muted text-xs">
              {step.byOne ? w(`proposal.one.${step.oneWork ?? "piece"}`) : (step.owner ?? w("field.nobody"))}
            </span>
          </li>
        ))}
      </ol>
      {said ? (
        <p role="status" className={said.error ? "text-text-primary text-sm" : "text-text-muted text-sm"}>
          {said.text}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <Button size="sm" disabled={pending} onClick={() => act(() => apply(popId, deadline), w("proposal.applied"))}>
          {w("proposal.apply")}
        </Button>
        <Button
          variant="text"
          size="sm"
          disabled={pending}
          onClick={() => act(() => decline(deadline), w("proposal.declined"))}
        >
          {w("proposal.decline")}
        </Button>
      </div>
    </div>
  );
}

/** A POP applied to a case by hand (TR-037): the POPs a case may get, one chosen. */
export function ApplyPopToCase({
  caseId,
  pops,
  apply,
  words,
}: {
  caseId: string;
  pops: { id: string; name: string }[];
  apply: (pop: string, caseId: string) => Promise<{ code: string | null; tasks?: number }>;
  words: Record<string, string>;
}) {
  const router = useRouter();
  const [chosen, setChosen] = useState("");
  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, start] = useTransition();
  const w = (key: string, values?: Record<string, string | number>) =>
    values ? fillTemplate(words[key] ?? key, values) : (words[key] ?? key);
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-3">
        <SelectField
          name="pop"
          label={w("case.apply_pop")}
          value={chosen}
          placeholder={w("pops.pick")}
          options={pops.map((pop) => ({ value: pop.id, label: pop.name }))}
          onChange={(event) => setChosen(event.target.value)}
        />
        <Button
          variant="outline"
          size="sm"
          disabled={pending || !chosen}
          onClick={() =>
            start(async () => {
              const result: { code: string | null; tasks?: number } = await apply(chosen, caseId).catch(() => ({
                code: "failed",
              }));
              if (result.code) setSaid({ text: words[`error.${result.code}`] ?? w("error.failed"), error: true });
              else {
                const tasks = result.tasks ?? 0;
                setSaid({
                  text: tasks === 1 ? w("case.pop_applied_one") : w("case.pop_applied", { count: tasks }),
                  error: false,
                });
                setChosen("");
                router.refresh();
              }
            })
          }
        >
          {w("proposal.apply")}
        </Button>
      </div>
      {said ? (
        <p role="status" className={said.error ? "text-text-primary text-sm" : "text-text-muted text-sm"}>
          {said.text}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Who answers for the case, said once at the case's head with "Trocar" (the review of 2026-12-17, caso-24): the change
 * opens a dialog with the people of the firm and is kept only by its button, never by a select that saves as it moves.
 */
export function ResponsibleSelect({
  caseId,
  value,
  name,
  people,
  choose,
  words,
}: {
  caseId: string;
  value: string | null;
  /** The name said on the line: who answers now, or null for nobody. */
  name: string | null;
  people: { id: string; name: string | null }[];
  choose: (caseId: string, person: string | null) => Promise<Settled>;
  words: Record<string, string>;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState(value ?? "");
  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, start] = useTransition();
  const save = (close: () => void) =>
    start(async () => {
      const result = await choose(caseId, chosen || null).catch(() => ({ code: "failed" }));
      if (result.code) {
        setSaid({ text: words[`error.${result.code}`] ?? words["error.failed"] ?? "", error: true });
        return;
      }
      setSaid({ text: words["case.responsible_saved"] ?? "", error: false });
      close();
      router.refresh();
    });
  return (
    <span className="inline-flex flex-wrap items-baseline gap-x-2">
      <span>
        {name ? fillTemplate(words["case.responsible_is"] ?? "", { name }) : (words["case.nobody_cares"] ?? "")}
      </span>
      <button
        type="button"
        className="text-primary-dark cursor-pointer font-semibold underline underline-offset-4"
        onClick={() => {
          setChosen(value ?? "");
          setSaid(null);
          setOpen(true);
        }}
      >
        {words["case.responsible_change"]}
      </button>
      {said && !open ? (
        <span role="status" className={said.error ? "text-text-primary" : "text-text-muted"}>
          {said.text}
        </span>
      ) : null}
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={words["case.responsible_title"] ?? ""}
        footer={(close) => (
          <span className="flex flex-wrap gap-3">
            <Button disabled={pending || chosen === (value ?? "")} onClick={() => save(close)}>
              {pending ? (words["case.responsible_saving"] ?? "") : (words["case.responsible_save"] ?? "")}
            </Button>
            <Button variant="text" disabled={pending} onClick={close}>
              {words["case.responsible_cancel"] ?? ""}
            </Button>
          </span>
        )}
      >
        <SelectField
          name="quem-responde"
          label={words["case.responsible"] ?? ""}
          value={chosen}
          disabled={pending}
          options={[
            { value: "", label: words["field.nobody"] ?? "" },
            ...people.map((person) => ({ value: person.id, label: person.name ?? words["field.no_name"] ?? "" })),
          ]}
          onChange={(event) => setChosen(event.target.value)}
        />
        {said?.error ? (
          <p role="alert" className="text-text-primary m-0 text-sm">
            {said.text}
          </p>
        ) : null}
      </Dialog>
    </span>
  );
}
