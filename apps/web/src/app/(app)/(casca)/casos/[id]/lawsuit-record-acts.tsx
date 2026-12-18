"use client";

// The court's system OneJur named for a lawsuit, approved or not with why (TB-017), another of the court's systems named
// by a person in its place, also after OneJur approved it alone (TB-A04), and the class and subject of a lawsuit of an
// area, confirmed or written by a lawyer (TB-019). What came of each act is said where the person acted; what was typed
// is kept when the server refuses.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { Field } from "../../../../../ui/field.tsx";
import { SelectField } from "../../../../../ui/select-field.tsx";
import { confirmClassAction, decideSystemAction, nameSystemAction } from "./actions.ts";

export interface RecordWords {
  approve: string;
  approved: string;
  refuse: string;
  refuseReason: string;
  /** Said under the reason while it is too short to send. */
  reasonHint: string;
  refused: string;
  /** The court's other systems, chosen in place of OneJur's (TB-A04). */
  systemPick: string;
  systemPickNone: string;
  useSystem: string;
  used: string;
  change: string;
  changeReason: string;
  className: string;
  subject: string;
  confirm: string;
  confirmed: string;
  back: string;
  working: string;
  failed: string;
  errors: Record<string, string>;
}

function useRun(words: RecordWords) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const run = async (act: () => Promise<{ code: string | null }>, ok: string, after?: () => void) => {
    setBusy(true);
    setSaid(null);
    const result = await act().catch(() => ({ code: "failed" }));
    setBusy(false);
    if (result.code) return setSaid(words.errors[result.code] ?? words.failed);
    after?.();
    setSaid(ok);
    start(() => router.refresh());
  };
  return { busy, said, run };
}

const Said = ({ said }: { said: string | null }) =>
  said ? (
    <p className="text-text-primary m-0 text-sm" role="status">
      {said}
    </p>
  ) : null;

const SYSTEMS = ["projudi", "eproc", "pje", "esaj", "outro"] as const;
const isSystem = (value: string): value is (typeof SYSTEMS)[number] => (SYSTEMS as readonly string[]).includes(value);

export interface SystemOption {
  system: string;
  name: string | null;
}

/**
 * Not approved yet: approve, or not with why, naming the system the lawsuit goes to when the person knows it. Approved by
 * OneJur alone: change it for another of the court's systems, with why.
 */
export function SystemDecision({
  caseId,
  lawsuit,
  current,
  systems,
  approved,
  words,
}: {
  caseId: string;
  lawsuit: string;
  current: string;
  systems: readonly SystemOption[];
  approved: boolean;
  words: RecordWords;
}) {
  const { busy, said, run } = useRun(words);
  const others = systems.filter((s) => s.system !== current);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  // Changing what OneJur approved starts on the court's other system; refusing starts on not knowing which.
  const [chosen, setChosen] = useState(approved ? (others[0]?.system ?? "") : "");
  const naming = isSystem(chosen) && chosen !== current;
  const send = () =>
    naming
      ? run(
          () => nameSystemAction(caseId, lawsuit, chosen, reason),
          words.used,
          () => setOpen(false),
        )
      : run(
          () => decideSystemAction(caseId, lawsuit, false, reason),
          words.refused,
          () => setOpen(false),
        );
  return (
    <div className="flex flex-col gap-2">
      {!open ? (
        approved ? (
          others.length > 0 ? (
            <span className="flex flex-wrap gap-2">
              <Button size="sm" variant="text" disabled={busy} onClick={() => setOpen(true)}>
                {words.change}
              </Button>
            </span>
          ) : null
        ) : (
          <span className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void run(() => decideSystemAction(caseId, lawsuit, true, ""), words.approved)}
            >
              {busy ? words.working : words.approve}
            </Button>
            <Button size="sm" variant="text" disabled={busy} onClick={() => setOpen(true)}>
              {words.refuse}
            </Button>
          </span>
        )
      ) : (
        <div className="flex flex-col gap-2">
          {others.length > 0 ? (
            <SelectField
              name={`sistema-${lawsuit}`}
              label={words.systemPick}
              value={chosen}
              placeholder={approved ? undefined : words.systemPickNone}
              options={others.map((s) => ({ value: s.system, label: s.name ?? s.system }))}
              onChange={(e) => setChosen(e.target.value)}
            />
          ) : null}
          <Field
            name={`recusa-${lawsuit}`}
            label={naming ? words.changeReason : words.refuseReason}
            hint={reason.trim().length < 4 ? words.reasonHint : undefined}
            value={reason}
            maxLength={500}
            onChange={(e) => setReason(e.target.value)}
          />
          <span className="flex flex-wrap gap-2">
            <Button size="sm" disabled={busy || reason.trim().length < 4} onClick={() => void send()}>
              {busy ? words.working : naming ? words.useSystem : words.refuse}
            </Button>
            <Button size="sm" variant="text" disabled={busy} onClick={() => setOpen(false)}>
              {words.back}
            </Button>
          </span>
        </div>
      )}
      <Said said={said} />
    </div>
  );
}

export function ClassConfirm({
  caseId,
  lawsuit,
  className,
  subject,
  words,
}: {
  caseId: string;
  lawsuit: string;
  className: string;
  subject: string;
  words: RecordWords;
}) {
  const { busy, said, run } = useRun(words);
  const [klass, setKlass] = useState(className);
  const [topic, setTopic] = useState(subject);
  return (
    <div className="flex flex-col gap-2">
      {/* The two fields take the columns of the facts above them, so a class's long name reads whole. */}
      <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
        <Field
          name={`classe-${lawsuit}`}
          label={words.className}
          value={klass}
          maxLength={80}
          onChange={(e) => setKlass(e.target.value)}
        />
        <Field
          name={`assunto-${lawsuit}`}
          label={words.subject}
          value={topic}
          maxLength={300}
          onChange={(e) => setTopic(e.target.value)}
        />
      </div>
      <span>
        <Button
          size="sm"
          disabled={busy || klass.trim().length < 3 || topic.trim().length < 3}
          onClick={() => void run(() => confirmClassAction(caseId, lawsuit, klass, topic), words.confirmed)}
        >
          {busy ? words.working : words.confirm}
        </Button>
      </span>
      <Said said={said} />
    </div>
  );
}
