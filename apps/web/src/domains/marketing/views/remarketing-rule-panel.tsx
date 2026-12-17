"use client";

// A stage's rule of remarketing (parity MK-014), for who decides for the firm, opened by the address (?etapa=): on or
// off, up to three messages each with the while with no answer before it, and what follows the last (the card lost
// after a while with a reason of the list, or kept in the stage). A stage of OneJur's own follows the platform's
// proposal until the firm changes it, and goes back to it in one act. The rule is checked here by the same rule as the
// worker's (ruleProblem) and again by the database. Nothing typed is lost: closing with a change unsaved asks first,
// and the main button saves and closes.
import { PlusIcon, TrashIcon, XIcon } from "@phosphor-icons/react/ssr";
import {
  REMARKETING_MOST,
  amountOf,
  minutesOf,
  ruleProblem,
  type RemarketingRule,
  type Unit,
} from "@onejur/rules/remarketing";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../ui/button.tsx";
import { ChoiceCard } from "../../../ui/choice-card.tsx";
import { Drawer } from "../../../ui/drawer.tsx";
import { Field } from "../../../ui/field.tsx";
import { fillTemplate } from "../../../ui/fill-template.ts";
import { IconButton } from "../../../ui/icon-button.tsx";
import { SelectField } from "../../../ui/select-field.tsx";
import { Switch } from "../../../ui/switch.tsx";

export interface RuleSave {
  stage: string;
  enabled: boolean | null;
  steps: number[];
  loseAfter: number | null;
  loseReason: string | null;
}

type Amount = { key: number; amount: string; unit: Unit };

const amountRow = (key: number, minutes: number): Amount => {
  const { amount, unit } = amountOf(minutes);
  return { key, amount: String(amount), unit };
};

const minutesOfRow = (row: Pick<Amount, "amount" | "unit">) => {
  const amount = Number(row.amount.trim());
  return row.amount.trim() === "" ? null : minutesOf(amount, row.unit);
};

export function RemarketingRulePanel({
  stage,
  rule,
  custom,
  proposed,
  proposal,
  reasons,
  closeHref,
  save,
  words,
}: {
  stage: { id: string; name: string };
  /** The rule in force: the firm's, the platform's proposal, or off. */
  rule: RemarketingRule;
  /** Whether the firm changed it. */
  custom: boolean;
  /** Whether the stage follows the platform's proposal until the firm changes it. */
  proposed: boolean;
  /** The proposal in words, said beside "Voltar à proposta". */
  proposal: { rule: RemarketingRule; words: string };
  /** Every reason a card may be lost with: the platform's and the firm's own. */
  reasons: readonly string[];
  closeHref: string;
  save: (input: RuleSave) => Promise<{ code: string | null }>;
  words: Record<string, string>;
}) {
  const router = useRouter();
  const w = (key: string, values?: Record<string, string | number>) =>
    values ? fillTemplate(words[key] ?? "", values) : (words[key] ?? "");
  // A stage turned off keeps the messages it had, or starts from the proposal's when it had none.
  const firstSteps = (rule.steps.length > 0 ? rule.steps : proposal.rule.steps).map((step, index) =>
    amountRow(index, step),
  );
  const firstLose = rule.loseAfter ?? proposal.rule.loseAfter ?? 4320;
  const [enabled, setEnabled] = useState(rule.enabled);
  const [steps, setSteps] = useState<Amount[]>(firstSteps);
  const [made, setMade] = useState(firstSteps.length);
  const [lose, setLose] = useState(rule.enabled ? rule.loseAfter !== null : proposal.rule.loseAfter !== null);
  const [loseAfter, setLoseAfter] = useState<Amount>(amountRow(0, firstLose));
  const [reason, setReason] = useState(rule.loseReason ?? proposal.rule.loseReason ?? reasons[0] ?? "");
  const [tried, setTried] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [pending, start] = useTransition();

  const typed = (): RemarketingRule & { stepsTyped: (number | null)[]; loseTyped: number | null } => {
    const stepsTyped = steps.map(minutesOfRow);
    const loseTyped = lose ? minutesOfRow(loseAfter) : null;
    return {
      enabled,
      steps: stepsTyped.filter((step): step is number => step !== null),
      loseAfter: loseTyped,
      loseReason: lose ? reason : null,
      stepsTyped,
      loseTyped,
    };
  };
  const now = typed();
  const shape = (value: RemarketingRule) =>
    JSON.stringify(
      value.enabled ? [true, value.steps, value.loseAfter, value.loseReason] : [false, value.steps, value.loseAfter],
    );
  const dirty = shape(now) !== shape(rule) || now.stepsTyped.includes(null);

  /** What is wrong with what was typed, by the worker's own rule; a while left blank or not whole is out of range. */
  const problem = (): string | null => {
    if (!now.enabled) return null;
    if (now.stepsTyped.includes(null)) return "step_range";
    if (lose && now.loseTyped === null) return "lose_range";
    return ruleProblem(now, reasons);
  };
  const shown = tried ? problem() : null;

  const close = () => {
    if (dirty && !leaving) {
      setLeaving(true);
      return;
    }
    router.push(closeHref, { scroll: false });
  };

  const send = (input: RuleSave) =>
    start(async () => {
      const result = await save(input).catch(() => ({ code: "failed" }));
      if (result.code) {
        setSaid(words[`error.${result.code}`] ?? w("error.failed"));
        return;
      }
      setLeaving(true);
      router.push(closeHref, { scroll: false });
      router.refresh();
    });

  const submit = () => {
    setTried(true);
    setSaid(null);
    const wrong = problem();
    if (wrong) {
      setSaid(w(`error.${wrong}`));
      return;
    }
    // Off keeps the messages typed when they hold, so turning it on again finds them.
    const keeps = ruleProblem({ ...now, enabled: true }, reasons) === null && !now.stepsTyped.includes(null);
    send({
      stage: stage.id,
      enabled: now.enabled,
      steps: now.enabled || keeps ? now.steps : [],
      loseAfter: now.enabled || keeps ? now.loseAfter : null,
      loseReason: now.enabled || keeps ? now.loseReason : null,
    });
  };

  const change = (key: number, patch: Partial<Amount>) =>
    setSteps((list) => list.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  const units = [
    { value: "hours", label: w("rule.hours") },
    { value: "days", label: w("rule.days") },
  ];
  const reasonOptions = [...new Set([...reasons, ...(reason ? [reason] : [])])].map((name) => ({
    value: name,
    label: name,
  }));

  return (
    <Drawer
      // Its own question before closing on what changed: the kit's is off here until the panel takes it.
      unsaved={false}
      title={w("rule.title", { stage: stage.name })}
      closeLabel={w("panel.close")}
      closeIcon={<XIcon size={22} aria-hidden />}
      onClose={close}
      footer={
        leaving && dirty ? (
          <div className="flex flex-col gap-3" role="alert">
            <p className="text-text-primary text-sm font-semibold">{w("rule.unsaved")}</p>
            <span className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => setLeaving(false)}>
                {w("rule.stay")}
              </Button>
              <Button size="sm" variant="outline" onClick={() => router.push(closeHref, { scroll: false })}>
                {w("rule.leave")}
              </Button>
            </span>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {said ? (
              <p role="status" className="text-text-primary flex items-center gap-2 text-sm font-semibold">
                <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
                {said}
              </p>
            ) : null}
            <span className="flex flex-wrap items-center gap-2">
              <Button disabled={pending} onClick={submit}>
                {w("rule.save")}
              </Button>
              <Button variant="text" disabled={pending} onClick={close}>
                {w("rule.cancel")}
              </Button>
              {proposed && custom ? (
                <Button
                  variant="text"
                  className="ml-auto"
                  disabled={pending}
                  onClick={() => {
                    setSaid(null);
                    send({ stage: stage.id, enabled: null, steps: [], loseAfter: null, loseReason: null });
                  }}
                >
                  {w("rule.proposal")}
                </Button>
              ) : null}
            </span>
          </div>
        )
      }
    >
      <Switch
        label={w("rule.switch")}
        hint={w("rule.counted")}
        checked={enabled}
        onChange={(event) => setEnabled(event.target.checked)}
      />

      {enabled ? (
        <>
          <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
            <legend className="text-text-primary mb-1 text-sm font-bold">{w("rule.steps")}</legend>
            <p className="text-text-secondary-dark m-0 text-sm">{w("rule.window")}</p>
            <div className="flex flex-col gap-3">
              {steps.map((row, index) => {
                const wrong = tried && minutesOfRow(row) === null;
                return (
                  <div
                    key={row.key}
                    role="group"
                    aria-labelledby={`mensagem-${row.key}-nome`}
                    className="border-grey-100 flex flex-col gap-2 rounded-xl border p-4"
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span id={`mensagem-${row.key}-nome`} className="text-text-primary text-sm font-semibold">
                        {w("rule.step", { n: index + 1 })}
                      </span>
                      {steps.length > 1 ? (
                        <IconButton
                          label={w("rule.remove", { n: index + 1 })}
                          className="size-10"
                          onClick={() => setSteps((list) => list.filter((one) => one.key !== row.key))}
                        >
                          <TrashIcon size={18} aria-hidden />
                        </IconButton>
                      ) : null}
                    </span>
                    <span className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
                      <Field
                        name={`mensagem-${row.key}`}
                        label={w("rule.after_label")}
                        inputMode="numeric"
                        autoComplete="off"
                        maxLength={3}
                        value={row.amount}
                        error={wrong ? w("error.step_range") : null}
                        onChange={(event) => change(row.key, { amount: event.target.value.replace(/\D/gu, "") })}
                      />
                      <SelectField
                        name={`unidade-${row.key}`}
                        label={w("rule.unit")}
                        value={row.unit}
                        options={units}
                        onChange={(event) => change(row.key, { unit: event.target.value as Unit })}
                      />
                    </span>
                  </div>
                );
              })}
            </div>
            {steps.length < REMARKETING_MOST ? (
              <Button
                variant="text"
                size="sm"
                className="self-start"
                onClick={() => {
                  const last = minutesOfRow(steps.at(-1) ?? { amount: "", unit: "hours" }) ?? 1200;
                  setSteps((list) => [...list, amountRow(made, Math.min(last * 2, 43_200))]);
                  setMade((count) => count + 1);
                }}
              >
                <PlusIcon size={16} aria-hidden />
                {w("rule.add")}
              </Button>
            ) : null}
          </fieldset>

          <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
            <legend className="text-text-primary mb-1 text-sm font-bold">{w("rule.after_last")}</legend>
            <ChoiceCard
              name="depois"
              value="perder"
              title={w("rule.lose")}
              checked={lose}
              onChange={() => setLose(true)}
            />
            {lose ? (
              <div className="flex flex-col gap-3 pl-1">
                <span className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-3">
                  <Field
                    name="perder-depois"
                    label={w("rule.lose_after")}
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={3}
                    value={loseAfter.amount}
                    error={shown === "lose_range" ? w("error.lose_range") : null}
                    onChange={(event) =>
                      setLoseAfter((was) => ({ ...was, amount: event.target.value.replace(/\D/gu, "") }))
                    }
                  />
                  <SelectField
                    name="perder-unidade"
                    label={w("rule.unit")}
                    value={loseAfter.unit}
                    options={units}
                    onChange={(event) => setLoseAfter((was) => ({ ...was, unit: event.target.value as Unit }))}
                  />
                </span>
                <SelectField
                  name="motivo"
                  label={w("rule.reason")}
                  value={reason}
                  options={reasonOptions}
                  error={shown === "reason" ? w("error.reason") : null}
                  onChange={(event) => setReason(event.target.value)}
                />
              </div>
            ) : null}
            <ChoiceCard
              name="depois"
              value="manter"
              title={w("rule.keep")}
              checked={!lose}
              onChange={() => setLose(false)}
            />
          </fieldset>
        </>
      ) : null}

      {proposed ? (
        <p className="text-text-secondary-dark text-sm">{w("rule.proposal_line", { words: proposal.words })}</p>
      ) : null}
    </Drawer>
  );
}
