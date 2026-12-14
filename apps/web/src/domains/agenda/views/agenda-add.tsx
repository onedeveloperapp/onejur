"use client";

// "Adicionar" on the Agenda (parity TR-041): "Prazo de um caso" and "Audiência de um caso", for who signs or looks after
// deadlines. The panel asks the case first (its number or the lawsuit's, searched in the request), then the lawsuit,
// then what the courts' own commands take: a deadline's act and the day the term runs from, which OneJur counts by
// the court's calendar; a hearing's kind, day, hour, how and where. It opens on the day on screen, never on a day
// already past, and a hearing is never written for a past day. What was typed stays while the server refuses.
import { XIcon } from "@phosphor-icons/react/ssr";
import { useEffect, useState } from "react";
import { formatCnj } from "@onejur/rules/cnj";
import { Button } from "../../../ui/button.tsx";
import { Drawer } from "../../../ui/drawer.tsx";
import { Field } from "../../../ui/field.tsx";
import { SelectField } from "../../../ui/select-field.tsx";
import type { AgendaAct } from "./agenda-calendar.tsx";
import { HEARING_KINDS, HEARING_MODES, type HearingKind, type HearingMode } from "./agenda.ts";
import type { Word } from "./look.ts";

export type AddKind = "deadline" | "hearing";

/** What an act of the panel answers: nothing said when it saved, else the words of the refusal. */
export type AddOutcome = { ok: true } | { ok: false; said: string };

export interface DeadlineAsk {
  lawsuit: string;
  act: string | null;
  title: string;
  days: number | null;
  counting: "business" | "calendar" | null;
  startOn: string;
}

export interface HearingAsk {
  lawsuit: string;
  kind: HearingKind;
  day: string;
  time: string;
  mode: HearingMode;
  place: string;
  link: string;
  publication: string | null;
}

/** The server's acts the panel calls, handed in by the page (each goes through the courts' commands). */
export interface AddActions {
  saveDeadline: (input: DeadlineAsk) => Promise<AddOutcome>;
  saveHearing: (input: HearingAsk) => Promise<AddOutcome>;
}

interface Choice {
  id: string;
  cnj: string;
  court: string;
  case_id: string;
  case_number: number;
  is_test: boolean;
}

/** The fields of a hearing, as the Agenda's panel and the list of what owes one both ask them. */
export function HearingFields({
  value,
  today,
  w,
  onChange,
  prefix,
}: {
  value: HearingAsk;
  today: string;
  w: Word;
  onChange: (next: HearingAsk) => void;
  prefix: string;
}) {
  const set = <K extends keyof HearingAsk>(key: K, next: HearingAsk[K]) => onChange({ ...value, [key]: next });
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <SelectField
          name={`${prefix}-tipo`}
          label={w("cal.form.kind")}
          value={value.kind}
          options={HEARING_KINDS.map((kind) => ({ value: kind, label: w(`cal.hearing.${kind}`) }))}
          onChange={(event) => set("kind", event.target.value as HearingKind)}
        />
        <Field
          name={`${prefix}-dia`}
          label={w("cal.form.day")}
          type="date"
          min={today}
          value={value.day}
          onChange={(event) => set("day", event.target.value)}
        />
        <Field
          name={`${prefix}-hora`}
          label={w("cal.form.time")}
          type="time"
          value={value.time}
          onChange={(event) => set("time", event.target.value)}
        />
        <SelectField
          name={`${prefix}-como`}
          label={w("cal.form.mode")}
          value={value.mode}
          options={HEARING_MODES.map((mode) => ({ value: mode, label: w(`cal.mode.${mode}`) }))}
          onChange={(event) => set("mode", event.target.value as HearingMode)}
        />
      </div>
      {value.mode !== "videoconferencia" ? (
        <Field
          name={`${prefix}-onde`}
          label={w("cal.form.place")}
          value={value.place}
          maxLength={300}
          onChange={(event) => set("place", event.target.value)}
        />
      ) : null}
      {value.mode !== "presencial" ? (
        <Field
          name={`${prefix}-sala`}
          label={w("cal.form.link")}
          type="url"
          value={value.link}
          maxLength={500}
          onChange={(event) => set("link", event.target.value)}
        />
      ) : null}
    </div>
  );
}

export function AddPanel({
  kind,
  startOn,
  today,
  acts,
  w,
  actions,
  onClose,
}: {
  kind: AddKind;
  /** The day on screen, never one already past. */
  startOn: string;
  today: string;
  acts: readonly AgendaAct[];
  w: Word;
  actions: AddActions;
  /** Closed with the words of what was saved, or with nothing when the person gave up. */
  onClose: (saved: string | null) => void;
}) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Choice[] | null>(null);
  const [looking, setLooking] = useState(false);
  const [chosen, setChosen] = useState<Choice | null>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [deadline, setDeadline] = useState<DeadlineAsk>({
    lawsuit: "",
    act: acts[0]?.slug ?? null,
    title: "",
    days: null,
    counting: null,
    startOn,
  });
  const [hearing, setHearing] = useState<HearingAsk>({
    lawsuit: "",
    kind: "conciliacao",
    day: startOn,
    time: "",
    mode: "presencial",
    place: "",
    link: "",
    publication: null,
  });

  // The panel puts the person on its first field once it is on the page.
  useEffect(() => {
    const timer = window.setTimeout(() => document.getElementById("campo-agenda-caso")?.focus(), 50);
    return () => window.clearTimeout(timer);
  }, []);

  const lookUp = async () => {
    if (!query.trim()) return;
    setLooking(true);
    setSaid(null);
    try {
      const response = await fetch("/api/agenda/processos", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query }),
        cache: "no-store",
      });
      const answer = (await response.json().catch(() => null)) as { lawsuits?: Choice[] } | null;
      if (!response.ok || !answer?.lawsuits) {
        setFound(null);
        setSaid(w("cal.add.search_failed"));
      } else {
        setFound(answer.lawsuits);
      }
    } catch {
      setSaid(w("cal.add.search_failed"));
    } finally {
      setLooking(false);
    }
  };

  const own = deadline.act === null;
  const deadlineReady = Boolean(
    chosen && deadline.startOn && (!own || (deadline.title.trim().length >= 2 && (deadline.days ?? 0) >= 1)),
  );
  const hearingReady = Boolean(chosen && hearing.day && hearing.day >= today && hearing.time);

  const save = async () => {
    if (!chosen) return;
    setBusy(true);
    setSaid(null);
    const outcome = await (
      kind === "deadline"
        ? actions.saveDeadline({ ...deadline, lawsuit: chosen.id })
        : actions.saveHearing({ ...hearing, lawsuit: chosen.id })
    ).catch((): AddOutcome => ({ ok: false, said: w("cal.add.failed") }));
    setBusy(false);
    if (!outcome.ok) return setSaid(outcome.said);
    onClose(w(kind === "deadline" ? "cal.add.deadline_saved" : "cal.add.hearing_saved"));
  };

  return (
    <Drawer
      title={w(kind === "deadline" ? "cal.add_deadline" : "cal.add_hearing")}
      closeLabel={w("cal.close")}
      closeIcon={<XIcon size={20} aria-hidden />}
      onClose={() => onClose(null)}
      footer={
        chosen ? (
          <span className="flex flex-wrap gap-2">
            <Button
              disabled={busy || !(kind === "deadline" ? deadlineReady : hearingReady)}
              onClick={() => void save()}
            >
              {busy ? w("cal.add.saving") : w(kind === "deadline" ? "cal.add.save_deadline" : "cal.add.save_hearing")}
            </Button>
            <Button variant="text" disabled={busy} onClick={() => onClose(null)}>
              {w("cal.add.cancel")}
            </Button>
          </span>
        ) : null
      }
    >
      <p className="text-text-secondary-dark text-sm">
        {w(kind === "deadline" ? "cal.add.deadline_line" : "cal.add.hearing_line")}
      </p>
      {chosen ? (
        <div className="bg-grey-25 flex flex-wrap items-center justify-between gap-2 rounded-md px-3 py-2.5">
          <span className="text-text-primary text-sm font-semibold tabular-nums">
            {w("cal.case", { number: chosen.case_number })} · {formatCnj(chosen.cnj) ?? chosen.cnj}
          </span>
          <Button variant="text" size="sm" disabled={busy} onClick={() => setChosen(null)}>
            {w("cal.add.other_case")}
          </Button>
        </div>
      ) : (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void lookUp();
          }}
        >
          <div className="flex flex-wrap items-end gap-2">
            <Field
              name="agenda-caso"
              label={w("cal.add.search")}
              hint={w("cal.add.search_hint")}
              inputMode="numeric"
              autoComplete="off"
              value={query}
              maxLength={30}
              onChange={(event) => setQuery(event.target.value)}
            />
            <Button type="submit" variant="outline" disabled={looking || !query.trim()}>
              {looking ? w("cal.add.searching") : w("cal.add.search_go")}
            </Button>
          </div>
          {found && found.length === 0 ? <p className="text-text-secondary-dark text-sm">{w("cal.add.none")}</p> : null}
          {found && found.length > 0 ? (
            <ul className="flex flex-col gap-1.5">
              {found.map((choice) => (
                <li key={choice.id}>
                  <button
                    type="button"
                    onClick={() => setChosen(choice)}
                    className="border-grey-100 hover:bg-grey-25 flex w-full cursor-pointer flex-col items-start rounded-md border px-3 py-2 text-left"
                  >
                    <span className="text-text-primary text-sm font-semibold">
                      {w("cal.case", { number: choice.case_number })}
                      {choice.is_test ? ` · ${w("cal.test")}` : ""}
                    </span>
                    <span className="text-text-secondary-dark text-sm tabular-nums">
                      {formatCnj(choice.cnj) ?? choice.cnj} · {choice.court}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </form>
      )}
      {chosen && kind === "deadline" ? (
        <div className="flex flex-col gap-3">
          <SelectField
            name="agenda-ato"
            label={w("cal.form.act")}
            value={deadline.act ?? ""}
            options={[
              ...acts.map((act) => ({
                value: act.slug,
                label: w("cal.form.act_days", { name: act.name, days: act.days }),
              })),
              { value: "", label: w("cal.form.act_other") },
            ]}
            onChange={(event) => setDeadline({ ...deadline, act: event.target.value || null })}
          />
          {own ? (
            <div className="flex flex-wrap items-end gap-3">
              <Field
                name="agenda-nome"
                label={w("cal.form.title")}
                value={deadline.title}
                maxLength={160}
                onChange={(event) => setDeadline({ ...deadline, title: event.target.value })}
              />
              <Field
                name="agenda-dias"
                label={w("cal.form.days")}
                type="number"
                min={1}
                max={365}
                value={deadline.days === null ? "" : String(deadline.days)}
                onChange={(event) =>
                  setDeadline({ ...deadline, days: event.target.value ? Number(event.target.value) : null })
                }
              />
              <SelectField
                name="agenda-contagem"
                label={w("cal.form.counting")}
                value={deadline.counting ?? "business"}
                options={[
                  { value: "business", label: w("cal.form.business") },
                  { value: "calendar", label: w("cal.form.calendar") },
                ]}
                onChange={(event) =>
                  setDeadline({ ...deadline, counting: event.target.value === "calendar" ? "calendar" : "business" })
                }
              />
            </div>
          ) : null}
          <Field
            name="agenda-corre-de"
            label={w("cal.form.start_on")}
            hint={w("cal.form.start_hint")}
            type="date"
            value={deadline.startOn}
            onChange={(event) => setDeadline({ ...deadline, startOn: event.target.value })}
          />
        </div>
      ) : null}
      {chosen && kind === "hearing" ? (
        <HearingFields value={hearing} today={today} w={w} onChange={setHearing} prefix="agenda-audiencia" />
      ) : null}
      {said ? (
        <p role="status" className="text-text-primary text-sm">
          {said}
        </p>
      ) : null}
    </Drawer>
  );
}
