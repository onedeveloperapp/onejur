"use client";

// A publication triaged as a hearing that still owes one (parity TR-043; the attention lawsuits.publication_no_hearing),
// one click from its hearing, registered in a panel at the side of the page (as every registration opens) started from
// what OneJur read of it (said so, OneJur may err), or from "Já está resolvida" with why. The hearing saved keeps the
// publication, which then owes nothing more and leaves the list: the page that keeps an outcome (the Agenda's list)
// says it above the list, with the day and the case, after the row is gone; elsewhere it is said in the row. What was
// typed stays when the server refuses, and the panel asks before closing on it (the kit's guard).
import { XIcon } from "@phosphor-icons/react/ssr";
import { useRouter } from "next/navigation";
import { createContext, useContext, useState, useTransition, type ReactNode } from "react";
import { Button } from "../../../ui/button.tsx";
import { Drawer } from "../../../ui/drawer.tsx";
import { Field } from "../../../ui/field.tsx";
import { type AddOutcome, type HearingAsk, HearingFields } from "./agenda-add.tsx";
import { HEARING_KINDS, HEARING_MODES } from "./agenda.ts";
import { type IslandWords, wordOf } from "./look.ts";

/** A value OneJur read, when it is one of the options; the fallback otherwise. */
const oneOf = <T extends string>(options: readonly T[], value: string | undefined, fallback: T): T =>
  options.find((option) => option === value) ?? fallback;

const shownDay = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;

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

const Outcome = createContext<((said: string) => void) | null>(null);

/** The list's own place for what the latest act on an owing publication came to, kept after its row leaves. */
export function OwingOutcomeProvider({ children }: { children: ReactNode }) {
  const [said, setSaid] = useState<string | null>(null);
  return (
    <Outcome.Provider value={setSaid}>
      {said ? (
        <p className="bg-primary-tint text-text-primary m-0 rounded-md px-3 py-2 text-sm" role="status">
          {said}
        </p>
      ) : null}
      {children}
    </Outcome.Provider>
  );
}

export function OwingActs({
  publication,
  lawsuit,
  read,
  today,
  writes,
  words,
  actions,
  caseNumber = null,
}: {
  publication: string;
  lawsuit: string;
  read: OwingRead | null;
  today: string;
  writes: boolean;
  words: IslandWords;
  actions: OwingActions;
  /** The case's number, for the outcome said above the list. */
  caseNumber?: number | null;
}) {
  const w = wordOf(words);
  const router = useRouter();
  const tell = useContext(Outcome);
  const [, start] = useTransition();
  const [open, setOpen] = useState<"none" | "hearing" | "settle">("none");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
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
    setRefused(null);
    const outcome = await act().catch((): AddOutcome => ({ ok: false, said: w("cal.add.failed") }));
    setBusy(false);
    if (!outcome.ok) return setRefused(outcome.said);
    setOpen("none");
    setSaid(done);
    tell?.(done);
    start(() => router.refresh());
  };
  const hearingSaved =
    caseNumber !== null && hearing.day && hearing.time
      ? w("cal.owing.saved_case", { day: shownDay(hearing.day), time: hearing.time, number: caseNumber })
      : w("cal.add.hearing_saved");

  return (
    <div className="flex flex-col gap-3">
      {open !== "settle" ? (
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
        <Drawer
          title={w("cal.owing.register")}
          closeLabel={w("cal.close")}
          closeIcon={<XIcon size={20} aria-hidden />}
          onClose={() => {
            setOpen("none");
            setRefused(null);
          }}
          footer={
            <span className="flex flex-wrap gap-2">
              <Button
                disabled={busy || !hearing.day || hearing.day < today || !hearing.time}
                onClick={() => void run(() => actions.saveHearing(hearing), hearingSaved)}
              >
                {busy ? w("cal.add.saving") : w("cal.add.save_hearing")}
              </Button>
              <Button variant="text" disabled={busy} onClick={() => setOpen("none")}>
                {w("cal.add.cancel")}
              </Button>
            </span>
          }
        >
          {fromRead ? <p className="text-text-secondary-dark text-sm">{w("cal.owing.read")}</p> : null}
          <HearingFields value={hearing} today={today} w={w} onChange={setHearing} prefix={`owing-${publication}`} />
          {refused ? (
            <p role="status" className="text-text-primary text-sm">
              {refused}
            </p>
          ) : null}
        </Drawer>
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
      {said || (open !== "hearing" && refused) ? (
        <p role="status" className="text-text-primary text-sm">
          {said ?? refused}
        </p>
      ) : null}
    </div>
  );
}
