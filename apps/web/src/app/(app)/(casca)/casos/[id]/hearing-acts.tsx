"use client";

// The acts on the hearings of a case (parity TB-049, TB-050, TB-052, TB-057): a hearing registered or changed (the
// kind, the day and hour in the court's zone, how and where); who goes (someone of the firm, someone of the firm's list
// of who goes with no account, or a new one, who joins the list); what it gave, once it happened (a settlement with its
// value and the day it is paid, which becomes a deadline), or that it was cancelled, with why; and, for a session of
// judgment, whether the lawyer registered for oral argument. What came of each act is said where the person acted;
// what was typed is kept when the server refuses.
import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import { ActsMenu } from "../../../../../ui/acts-menu.tsx";
import { Button } from "../../../../../ui/button.tsx";
import { Field } from "../../../../../ui/field.tsx";
import { SelectField } from "../../../../../ui/select-field.tsx";
import { TextAreaField } from "../../../../../ui/text-area-field.tsx";
import {
  attendeeAction,
  hearingResultAction,
  saveHearingAction,
  saveSessionAction,
  sessionOralAction,
  type HearingInput,
} from "../../prazos/actions.ts";

export interface HearingWords {
  newHearing: string;
  lawsuit: string;
  edit: string;
  kind: string;
  kinds: Record<HearingInput["kind"], string>;
  day: string;
  time: string;
  mode: string;
  modes: Record<HearingInput["mode"], string>;
  place: string;
  link: string;
  save: string;
  saved: string;
  who: string;
  whoTeam: string;
  whoList: string;
  whoNew: string;
  whoName: string;
  whoPhone: string;
  whoSave: string;
  whoSaved: string;
  result: string;
  results: Record<"acordo" | "sem_acordo" | "instrucao" | "sentenca" | "outro", string>;
  resultNote: string;
  settlementValue: string;
  settlementDue: string;
  resultSave: string;
  resultSaved: string;
  cancel: string;
  cancelReason: string;
  cancelSave: string;
  cancelSaved: string;
  /** The "⋯" of a hearing, where its cancellation is. */
  menu: string;
  working: string;
  back: string;
  failed: string;
  errors: Record<string, string>;
}

type Run = (act: () => Promise<{ code: string | null }>, ok: string, after?: () => void) => Promise<void>;

function useRun(failed: string, errors: Record<string, string>): [Run, boolean, string | null] {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const run: Run = async (act, ok, after) => {
    setBusy(true);
    setSaid(null);
    const result = await act().catch(() => ({ code: "failed" }));
    setBusy(false);
    if (result.code) return setSaid(errors[result.code] ?? failed);
    after?.();
    setSaid(ok);
    start(() => router.refresh());
  };
  return [run, busy, said];
}

function Said({ said }: { said: string | null }) {
  return said ? (
    <p className="text-text-primary m-0 text-sm" role="status">
      {said}
    </p>
  ) : null;
}

/** "Nova audiência", or "Mudar" one that is still ahead. */
export function HearingForm({
  caseId,
  lawsuits,
  hearing,
  words,
}: {
  caseId: string;
  lawsuits: { id: string; label: string }[];
  hearing: (Omit<HearingInput, "lawsuit"> & { lawsuit: string }) | null;
  words: HearingWords;
}) {
  const [run, busy, said] = useRun(words.failed, words.errors);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<HearingInput>(
    hearing ?? {
      lawsuit: lawsuits[0]?.id ?? "",
      hearing: null,
      kind: "conciliacao",
      day: "",
      time: "",
      mode: "presencial",
      place: "",
      link: "",
    },
  );
  const set = <K extends keyof HearingInput>(key: K, value: HearingInput[K]) =>
    setForm((f) => ({ ...f, [key]: value }));
  if (!open) {
    return (
      <span className="flex flex-col gap-2">
        <span>
          <Button size="sm" variant={hearing ? "text" : "outline"} onClick={() => setOpen(true)}>
            {hearing ? words.edit : words.newHearing}
          </Button>
        </span>
        <Said said={said} />
      </span>
    );
  }
  const video = form.mode !== "presencial";
  return (
    <div className="flex flex-col gap-3">
      {!hearing && lawsuits.length > 1 ? (
        <SelectField
          name="audiencia-processo"
          label={words.lawsuit}
          value={form.lawsuit}
          options={lawsuits.map((l) => ({ value: l.id, label: l.label }))}
          onChange={(e) => set("lawsuit", e.target.value)}
        />
      ) : null}
      <div className="flex flex-wrap items-end gap-3">
        <SelectField
          name="audiencia-tipo"
          label={words.kind}
          value={form.kind}
          options={(Object.keys(words.kinds) as HearingInput["kind"][]).map((k) => ({
            value: k,
            label: words.kinds[k],
          }))}
          onChange={(e) => set("kind", e.target.value as HearingInput["kind"])}
        />
        <Field
          name="audiencia-dia"
          label={words.day}
          type="date"
          value={form.day}
          onChange={(e) => set("day", e.target.value)}
        />
        <Field
          name="audiencia-hora"
          label={words.time}
          type="time"
          value={form.time}
          onChange={(e) => set("time", e.target.value)}
        />
        <SelectField
          name="audiencia-como"
          label={words.mode}
          value={form.mode}
          options={(Object.keys(words.modes) as HearingInput["mode"][]).map((m) => ({
            value: m,
            label: words.modes[m],
          }))}
          onChange={(e) => set("mode", e.target.value as HearingInput["mode"])}
        />
      </div>
      {form.mode !== "videoconferencia" ? (
        <Field
          name="audiencia-onde"
          label={words.place}
          value={form.place}
          maxLength={300}
          onChange={(e) => set("place", e.target.value)}
        />
      ) : null}
      {video ? (
        <Field
          name="audiencia-sala"
          label={words.link}
          type="url"
          value={form.link}
          maxLength={500}
          onChange={(e) => set("link", e.target.value)}
        />
      ) : null}
      <span className="flex flex-wrap gap-2">
        <Button
          disabled={busy || !form.lawsuit || !form.day || !form.time}
          onClick={() =>
            void run(
              () => saveHearingAction(caseId, form),
              words.saved,
              () => setOpen(false),
            )
          }
        >
          {busy ? words.working : words.save}
        </Button>
        <Button variant="text" disabled={busy} onClick={() => setOpen(false)}>
          {words.back}
        </Button>
      </span>
      <Said said={said} />
    </div>
  );
}

type Open = "none" | "who" | "result";

/** Who goes and what a hearing gave. */
export function HearingActs({
  caseId,
  hearing,
  past,
  team,
  contacts,
  menuIcon,
  words,
}: {
  caseId: string;
  hearing: string;
  past: boolean;
  team: { id: string; name: string | null }[];
  contacts: { id: string; name: string }[];
  /** The "⋯", drawn on the server. */
  menuIcon: ReactNode;
  words: HearingWords;
}) {
  const [run, busy, said] = useRun(words.failed, words.errors);
  const [open, setOpen] = useState<Open>(past ? "result" : "none");
  const [whoKind, setWhoKind] = useState<"team" | "list" | "new">("team");
  const [who, setWho] = useState(team[0]?.id ?? "");
  const [contact, setContact] = useState(contacts[0]?.id ?? "");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [result, setResult] = useState<keyof HearingWords["results"]>("sem_acordo");
  const [note, setNote] = useState("");
  const [value, setValue] = useState("");
  const [due, setDue] = useState("");
  const cents = Math.round(Number(value.replace(/\./gu, "").replace(",", ".")) * 100);
  return (
    <div className="flex flex-col gap-3">
      {open === "none" ? (
        <span className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={busy} onClick={() => setOpen("who")}>
            {words.who}
          </Button>
          {past ? (
            <Button size="sm" disabled={busy} onClick={() => setOpen("result")}>
              {words.result}
            </Button>
          ) : null}
          <span className="ml-auto">
            <ActsMenu
              label={words.menu}
              icon={menuIcon}
              acts={[
                {
                  key: `cancelada-${hearing}`,
                  label: words.cancel,
                  title: words.cancel,
                  confirm: words.cancelSave,
                  note: { label: words.cancelReason, minLength: 4, maxLength: 500 },
                  run: (_value, reason) =>
                    hearingResultAction(caseId, {
                      hearing,
                      result: "cancelada",
                      note: reason ?? "",
                      settlementCents: null,
                      settlementDueOn: null,
                    }),
                  outcome: { title: words.cancelSaved },
                },
              ]}
              words={{
                back: words.back,
                confirm: words.cancelSave,
                save: words.cancelSave,
                working: words.working,
                failed: words.failed,
                errors: words.errors,
              }}
            />
          </span>
        </span>
      ) : null}
      {open === "who" ? (
        <div className="flex flex-col gap-3">
          <SelectField
            name={`quem-${hearing}`}
            label={words.who}
            value={whoKind}
            options={[
              ...(team.length > 0 ? [{ value: "team", label: words.whoTeam }] : []),
              ...(contacts.length > 0 ? [{ value: "list", label: words.whoList }] : []),
              { value: "new", label: words.whoNew },
            ]}
            onChange={(e) => setWhoKind(e.target.value as "team" | "list" | "new")}
          />
          {whoKind === "team" ? (
            <SelectField
              name={`equipe-${hearing}`}
              label={words.whoTeam}
              value={who}
              options={team.map((p) => ({ value: p.id, label: p.name ?? "" }))}
              onChange={(e) => setWho(e.target.value)}
            />
          ) : null}
          {whoKind === "list" ? (
            <SelectField
              name={`lista-${hearing}`}
              label={words.whoList}
              value={contact}
              options={contacts.map((c) => ({ value: c.id, label: c.name }))}
              onChange={(e) => setContact(e.target.value)}
            />
          ) : null}
          {whoKind === "new" ? (
            <div className="flex flex-wrap items-end gap-3">
              <Field
                name={`nome-${hearing}`}
                label={words.whoName}
                value={name}
                maxLength={120}
                onChange={(e) => setName(e.target.value)}
              />
              <Field
                name={`whatsapp-${hearing}`}
                label={words.whoPhone}
                inputMode="tel"
                value={phone}
                maxLength={20}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
          ) : null}
          <span className="flex flex-wrap gap-2">
            <Button
              disabled={busy}
              onClick={() =>
                void run(
                  () =>
                    attendeeAction(caseId, {
                      hearing,
                      user: whoKind === "team" ? who || null : null,
                      contact: whoKind === "list" ? contact || null : null,
                      name: whoKind === "new" ? name : "",
                      phone: whoKind === "new" ? phone : "",
                    }),
                  words.whoSaved,
                  () => setOpen("none"),
                )
              }
            >
              {busy ? words.working : words.whoSave}
            </Button>
            <Button variant="text" disabled={busy} onClick={() => setOpen("none")}>
              {words.back}
            </Button>
          </span>
        </div>
      ) : null}
      {open === "result" ? (
        <div className="flex flex-col gap-3">
          <SelectField
            name={`resultado-${hearing}`}
            label={words.result}
            value={result}
            options={(Object.keys(words.results) as (keyof HearingWords["results"])[]).map((r) => ({
              value: r,
              label: words.results[r],
            }))}
            onChange={(e) => setResult(e.target.value as keyof HearingWords["results"])}
          />
          {result === "acordo" ? (
            <div className="flex flex-wrap items-end gap-3">
              <Field
                name={`valor-${hearing}`}
                label={words.settlementValue}
                inputMode="decimal"
                value={value}
                maxLength={20}
                onChange={(e) => setValue(e.target.value)}
              />
              <Field
                name={`pago-${hearing}`}
                label={words.settlementDue}
                type="date"
                value={due}
                onChange={(e) => setDue(e.target.value)}
              />
            </div>
          ) : null}
          <TextAreaField
            name={`nota-${hearing}`}
            label={words.resultNote}
            value={note}
            rows={2}
            maxLength={2000}
            onChange={(e) => setNote(e.target.value)}
          />
          <span className="flex flex-wrap gap-2">
            <Button
              disabled={busy}
              onClick={() =>
                void run(
                  () =>
                    hearingResultAction(caseId, {
                      hearing,
                      result,
                      note,
                      settlementCents: result === "acordo" && cents > 0 ? cents : null,
                      settlementDueOn: result === "acordo" && due ? due : null,
                    }),
                  words.resultSaved,
                  () => setOpen("none"),
                )
              }
            >
              {busy ? words.working : words.resultSave}
            </Button>
            <Button variant="text" disabled={busy} onClick={() => setOpen("none")}>
              {words.back}
            </Button>
          </span>
        </div>
      ) : null}
      <Said said={said} />
    </div>
  );
}

export interface SessionWords {
  registered: string;
  declined: string;
  registeredSaved: string;
  declinedSaved: string;
  newSession: string;
  kind: string;
  kinds: Record<"virtual" | "presencial", string>;
  day: string;
  hour: string;
  pauta: string;
  save: string;
  saved: string;
  working: string;
  back: string;
  failed: string;
  errors: Record<string, string>;
}

/** "Inscrição feita" or "Sem sustentação oral" for a session's limit. */
export function SessionOral({ caseId, session, words }: { caseId: string; session: string; words: SessionWords }) {
  const [run, busy, said] = useRun(words.failed, words.errors);
  return (
    <div className="flex flex-col gap-2">
      <span className="flex flex-wrap gap-2">
        <Button
          size="sm"
          disabled={busy}
          onClick={() => void run(() => sessionOralAction(caseId, session, "registered"), words.registeredSaved)}
        >
          {words.registered}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => void run(() => sessionOralAction(caseId, session, "declined"), words.declinedSaved)}
        >
          {words.declined}
        </Button>
      </span>
      <Said said={said} />
    </div>
  );
}

/** A session of judgment registered by a person, as the exception to OneJur reading it from the pauta. */
export function SessionForm({ caseId, lawsuit, words }: { caseId: string; lawsuit: string; words: SessionWords }) {
  const [run, busy, said] = useRun(words.failed, words.errors);
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<"virtual" | "presencial">("virtual");
  const [day, setDay] = useState("");
  const [hour, setHour] = useState("");
  const [pauta, setPauta] = useState("");
  if (!open) {
    return (
      <span className="flex flex-col gap-2">
        <span>
          <Button size="sm" variant="text" onClick={() => setOpen(true)}>
            {words.newSession}
          </Button>
        </span>
        <Said said={said} />
      </span>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <SelectField
          name="sessao-tipo"
          label={words.kind}
          value={kind}
          options={[
            { value: "virtual", label: words.kinds.virtual },
            { value: "presencial", label: words.kinds.presencial },
          ]}
          onChange={(e) => setKind(e.target.value === "presencial" ? "presencial" : "virtual")}
        />
        <Field name="sessao-dia" label={words.day} type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        <Field
          name="sessao-hora"
          label={words.hour}
          type="time"
          value={hour}
          onChange={(e) => setHour(e.target.value)}
        />
        <Field
          name="sessao-pauta"
          label={words.pauta}
          type="date"
          value={pauta}
          onChange={(e) => setPauta(e.target.value)}
        />
      </div>
      <span className="flex flex-wrap gap-2">
        <Button
          disabled={busy || !day}
          onClick={() =>
            void run(
              () => saveSessionAction(caseId, { lawsuit, sessionKind: kind, day, hour, pautaOn: pauta || null }),
              words.saved,
              () => setOpen(false),
            )
          }
        >
          {busy ? words.working : words.save}
        </Button>
        <Button variant="text" disabled={busy} onClick={() => setOpen(false)}>
          {words.back}
        </Button>
      </span>
      <Said said={said} />
    </div>
  );
}
