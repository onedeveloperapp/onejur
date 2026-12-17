"use client";

// The acts on one publication (parity TB-024, TB-031, TB-043): the six answers a click away, the one OneJur suggests
// first; OneJur's own triage said as done, confirmed in one click ("Está certo") or corrected ("Corrigir", the six
// answers with OneJur's marked, which runs again what follows); "Estou ciente"; and, for a deadline publication that
// opened none, saying why it opens none (counting it is done on the case, where the lawsuit is). A triaged one stays on
// the list, said triaged, until the person asks for the next ones. What came of each act is said where the person
// acted; what was typed is kept when the server refuses.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { PublicationCategory } from "../../../../domains/tribunais/index.ts";
import { Button } from "../../../../ui/button.tsx";
import { Field } from "../../../../ui/field.tsx";
import { ackAction, noDeadlineAction, readNowAction, triageAction, judgmentAction } from "./actions.ts";

export interface ActsWords {
  answer: string;
  categories: Record<PublicationCategory, string>;
  hints: Record<PublicationCategory, string>;
  answered: string;
  /** "Triada pelo OneJur como {category}." */
  triagedAlone: string;
  right: string;
  rightSaved: string;
  correct: string;
  triaging: string;
  ack: string;
  acked: string;
  acking: string;
  noDeadline: string;
  settled: string;
  settledReason: string;
  settledSaved: string;
  noDeadlineReason: string;
  noDeadlineSaved: string;
  working: string;
  cancel: string;
  failed: string;
  errors: Record<string, string>;
}

const ORDER: readonly PublicationCategory[] = ["prazo", "audiencia", "decisao", "pagamento", "ciencia", "outro"];

export function PublicationActs({
  publication,
  suggested,
  triage,
  triaged = null,
  ack,
  noDeadline,
  noHearing = false,
  words,
}: {
  publication: string;
  suggested: PublicationCategory | null;
  triage: boolean;
  /** The category OneJur gave alone, which the person confirms or corrects; null when a person triaged it. */
  triaged?: PublicationCategory | null;
  ack: boolean;
  noDeadline: boolean;
  noHearing?: boolean;
  words: ActsWords;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [answered, setAnswered] = useState<PublicationCategory | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [correcting, setCorrecting] = useState(false);
  const [acked, setAcked] = useState(false);
  const [why, setWhy] = useState("");
  const [asking, setAsking] = useState(false);
  const [, start] = useTransition();
  const run = async (act: () => Promise<{ code: string | null }>, after: () => void) => {
    setBusy(true);
    setSaid(null);
    const result = await act().catch(() => ({ code: "failed" }));
    setBusy(false);
    if (result.code) return setSaid(words.errors[result.code] ?? words.failed);
    after();
    start(() => router.refresh());
  };
  const settle = noDeadline || noHearing;
  const label = noHearing ? words.settled : words.noDeadline;
  const reasonLabel = noHearing ? words.settledReason : words.noDeadlineReason;
  const savedWords = noHearing ? words.settledSaved : words.noDeadlineSaved;
  // The answer marked first: OneJur's own triage when correcting it, else what it suggests.
  const marked = correcting ? triaged : suggested;
  const order = marked ? [marked, ...ORDER.filter((c) => c !== marked)] : ORDER;
  const named = (category: PublicationCategory) => words.categories[category].toLowerCase();
  return (
    <div className="flex flex-col gap-3">
      {triaged && !answered && !confirmed && !correcting ? (
        <span className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
          <span className="text-text-primary flex items-center gap-2">
            <span aria-hidden className="bg-success size-2 shrink-0 rounded-full" />
            {words.triagedAlone.replace("{category}", named(triaged))}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() =>
              void run(
                () => triageAction(publication, triaged),
                () => setConfirmed(true),
              )
            }
          >
            {busy ? words.triaging : words.right}
          </Button>
          <Button size="sm" variant="text" disabled={busy} onClick={() => setCorrecting(true)}>
            {words.correct}
          </Button>
        </span>
      ) : null}
      {(triage || correcting) && !answered ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="text-text-primary mb-1 text-sm font-semibold">{words.answer}</legend>
          <span className="flex flex-wrap gap-2">
            {order.map((category) => (
              <Button
                key={category}
                size="sm"
                variant={category === marked ? "primary" : "outline"}
                title={words.hints[category]}
                aria-pressed={correcting ? category === triaged : undefined}
                disabled={busy}
                onClick={() =>
                  void run(
                    () => triageAction(publication, category),
                    () => {
                      setCorrecting(false);
                      setAnswered(category);
                    },
                  )
                }
              >
                {words.categories[category]}
              </Button>
            ))}
            {correcting ? (
              <Button size="sm" variant="text" disabled={busy} onClick={() => setCorrecting(false)}>
                {words.cancel}
              </Button>
            ) : null}
          </span>
          {busy ? <span className="text-text-muted text-sm">{words.triaging}</span> : null}
        </fieldset>
      ) : null}
      {answered ? (
        <p className="text-text-primary m-0 text-sm" role="status">
          {words.answered.replace("{category}", named(answered))}
        </p>
      ) : null}
      {confirmed && triaged ? (
        <p className="text-text-primary m-0 text-sm" role="status">
          {words.rightSaved.replace("{category}", named(triaged))}
        </p>
      ) : null}
      {ack && !acked ? (
        <span>
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() =>
              void run(
                () => ackAction(publication),
                () => setAcked(true),
              )
            }
          >
            {busy ? words.acking : words.ack}
          </Button>
        </span>
      ) : null}
      {settle && !asking ? (
        <span>
          <Button size="sm" variant="text" disabled={busy} onClick={() => setAsking(true)}>
            {label}
          </Button>
        </span>
      ) : null}
      {settle && asking ? (
        <div className="flex flex-col gap-2">
          <Field
            name={`sem-prazo-${publication}`}
            label={reasonLabel}
            value={why}
            maxLength={300}
            onChange={(event) => setWhy(event.target.value)}
          />
          <span className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={busy || why.trim().length < 4}
              onClick={() =>
                void run(
                  () => noDeadlineAction(publication, why),
                  () => {
                    setAsking(false);
                    setSaid(savedWords);
                  },
                )
              }
            >
              {busy ? words.working : label}
            </Button>
            <Button size="sm" variant="text" disabled={busy} onClick={() => setAsking(false)}>
              {words.cancel}
            </Button>
          </span>
        </div>
      ) : null}
      {said ? (
        <p className="text-text-primary m-0 text-sm" role="status">
          {said}
        </p>
      ) : null}
    </div>
  );
}

/** "Ler o DJEN agora" (TB-023): the readings of the firm's registrations are due now; how many is said. */
export function ReadNow({ words }: { words: { read: string; done: string; working: string; failed: string } }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  return (
    <span className="flex flex-wrap items-center gap-3">
      <Button
        size="sm"
        variant="outline"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const result = await readNowAction().catch(() => ({ code: "failed" as string | null, count: 0 }));
          setBusy(false);
          setSaid(result.code ? words.failed : words.done.replace("{count}", String(result.count ?? 0)));
          start(() => router.refresh());
        }}
      >
        {busy ? words.working : words.read}
      </Button>
      {said ? (
        <span className="text-text-primary text-sm" role="status">
          {said}
        </span>
      ) : null}
    </span>
  );
}

/** Whether a decision is the lawsuit's judgment, asked only when its words do not say it (TB-028). */
export function JudgmentQuestion({
  publication,
  words,
}: {
  publication: string;
  words: {
    question: string;
    yes: Record<"procedente" | "parcial" | "improcedente", string>;
    no: string;
    said: string;
    working: string;
    failed: string;
    errors: Record<string, string>;
  };
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const answer = async (is: boolean, result: "procedente" | "parcial" | "improcedente" | null) => {
    setBusy(true);
    setSaid(null);
    const r = await judgmentAction(publication, is, result).catch(() => ({ code: "failed" }));
    setBusy(false);
    if (r.code) return setSaid(words.errors[r.code] ?? words.failed);
    setSaid(words.said);
    start(() => router.refresh());
  };
  return (
    <div className="flex flex-col gap-2">
      <span className="text-text-primary text-sm">{words.question}</span>
      <span className="flex flex-wrap gap-2">
        {(["procedente", "parcial", "improcedente"] as const).map((result) => (
          <Button key={result} size="sm" variant="outline" disabled={busy} onClick={() => void answer(true, result)}>
            {busy ? words.working : words.yes[result]}
          </Button>
        ))}
        <Button size="sm" variant="text" disabled={busy} onClick={() => void answer(false, null)}>
          {words.no}
        </Button>
      </span>
      {said ? (
        <p className="text-text-primary m-0 text-sm" role="status">
          {said}
        </p>
      ) : null}
    </div>
  );
}
