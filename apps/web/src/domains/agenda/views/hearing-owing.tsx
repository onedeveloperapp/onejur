"use client";

// A publication triaged as a hearing that still owes one (parity TR-043; the attention lawsuits.publication_no_hearing),
// one click from its hearing's form, started from what OneJur read of it (said so, OneJur may err), or from "Já está
// resolvida" with why. The hearing saved keeps the publication, which then owes nothing more. What came of it is said
// in its own line; what was typed stays when the server refuses.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../ui/button.tsx";
import { Field } from "../../../ui/field.tsx";
import { type AddOutcome, type HearingAsk, HearingFields } from "./agenda-add.tsx";
import { HEARING_KINDS, HEARING_MODES } from "./agenda.ts";
import { type IslandWords, wordOf } from "./look.ts";

/** A value OneJur read, when it is one of the options; the fallback otherwise. */
const oneOf = <T extends string>(options: readonly T[], value: string | undefined, fallback: T): T =>
  options.find((option) => option === value) ?? fallback;

export interface OwingRead {
  day?: string;
  time?: string;
  kind?: string;
  mode?: string;
  place?: string;
  link?: string;
}

export interface OwingActions {
  saveHearing: (input: HearingAsk) => Promise<AddOutcome>;
  settle: (publication: string, reason: string) => Promise<AddOutcome>;
}

export function OwingActs({
  publication,
  lawsuit,
  read,
  today,
  writes,
  words,
  actions,
}: {
  publication: string;
  lawsuit: string;
  read: OwingRead | null;
  today: string;
  writes: boolean;
  words: IslandWords;
  actions: OwingActions;
}) {
  const w = wordOf(words);
  const router = useRouter();
  const [, start] = useTransition();
  const [open, setOpen] = useState<"none" | "hearing" | "settle">("none");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const fromRead = Boolean(read?.day || read?.time);
  const [hearing, setHearing] = useState<HearingAsk>({
    lawsuit,
    kind: oneOf(HEARING_KINDS, read?.kind, "outra"),
    day: read?.day && read.day >= today ? read.day : "",
    time: read?.time?.slice(0, 5) ?? "",
    mode: oneOf(HEARING_MODES, read?.mode, "presencial"),
    place: read?.place ?? "",
    link: read?.link ?? "",
    publication,
  });

  if (!writes) return null;

  const run = async (act: () => Promise<AddOutcome>, done: string) => {
    setBusy(true);
    setSaid(null);
    const outcome = await act().catch((): AddOutcome => ({ ok: false, said: w("cal.add.failed") }));
    setBusy(false);
    if (!outcome.ok) return setSaid(outcome.said);
    setOpen("none");
    setSaid(done);
    start(() => router.refresh());
  };

  return (
    <div className="flex flex-col gap-3">
      {open === "none" ? (
        <span className="flex flex-wrap gap-2">
          <Button size="sm" disabled={busy} onClick={() => setOpen("hearing")}>
            {w("cal.owing.register")}
          </Button>
          <Button size="sm" variant="text" disabled={busy} onClick={() => setOpen("settle")}>
            {w("cal.owing.settled")}
          </Button>
        </span>
      ) : null}
      {open === "hearing" ? (
        <div className="flex flex-col gap-3">
          {fromRead ? <p className="text-text-secondary-dark text-sm">{w("cal.owing.read")}</p> : null}
          <HearingFields value={hearing} today={today} w={w} onChange={setHearing} prefix={`owing-${publication}`} />
          <span className="flex flex-wrap gap-2">
            <Button
              disabled={busy || !hearing.day || hearing.day < today || !hearing.time}
              onClick={() => void run(() => actions.saveHearing(hearing), w("cal.add.hearing_saved"))}
            >
              {busy ? w("cal.add.saving") : w("cal.add.save_hearing")}
            </Button>
            <Button variant="text" disabled={busy} onClick={() => setOpen("none")}>
              {w("cal.add.cancel")}
            </Button>
          </span>
        </div>
      ) : null}
      {open === "settle" ? (
        <div className="flex flex-wrap items-end gap-3">
          <Field
            name={`resolvida-${publication}`}
            label={w("cal.owing.reason")}
            value={reason}
            maxLength={300}
            onChange={(event) => setReason(event.target.value)}
          />
          <Button
            disabled={busy || reason.trim().length < 4}
            onClick={() => void run(() => actions.settle(publication, reason), w("cal.owing.settled_saved"))}
          >
            {busy ? w("cal.add.saving") : w("cal.owing.settle_save")}
          </Button>
          <Button variant="text" disabled={busy} onClick={() => setOpen("none")}>
            {w("cal.add.cancel")}
          </Button>
        </div>
      ) : null}
      {said ? (
        <p role="status" className="text-text-primary text-sm">
          {said}
        </p>
      ) : null}
    </div>
  );
}
