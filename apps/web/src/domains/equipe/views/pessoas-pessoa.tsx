"use client";

// A person of the Time in their panel (parity TR-062, TR-063): the bond, which says where the pay goes, the role's
// title and the cost centre, saved by who manages the team; and the exit, the day and the reason, after which OneJur
// ends the account's access on that day by itself. The exit is offered only while none is registered, never to the
// titular nor to oneself (the page decides). What came of each act is said in its own form; what was typed stays when
// it is refused.
import { onlyDigits } from "@onejur/fields";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../ui/button.tsx";
import { Dialog } from "../../../ui/dialog.tsx";
import { DocumentField } from "../../../ui/document-field.tsx";
import { Field } from "../../../ui/field.tsx";
import { SelectField } from "../../../ui/select-field.tsx";
import { TextAreaField } from "../../../ui/text-area-field.tsx";
import { TEAM_LIMITS } from "./pessoas-limites.ts";

export interface BondWords {
  bond: string;
  jobTitle: string;
  center: string;
  centerNone: string;
  cpf: string;
  cpfInvalid: string;
  admittedOn: string;
  name: string;
  choose: string;
  save: string;
  saving: string;
  saved: string;
  failed: string;
  errors: Record<string, string>;
}

export interface BondPerson {
  id: string;
  hasAccount: boolean;
  name: string;
  bond: string | null;
  job_title: string | null;
  cost_center_id: string | null;
  cpf: string | null;
  admitted_on: string | null;
}

type Outcome = { code: string | null };

export function BondForm({
  person,
  bonds,
  centers,
  words,
  save,
}: {
  person: BondPerson;
  bonds: { value: string; label: string }[];
  centers: { id: string; name: string }[];
  words: BondWords;
  save: (input: { person: string; fields: Record<string, unknown> }) => Promise<Outcome>;
}) {
  const router = useRouter();
  const [values, setValues] = useState({
    name: person.name,
    bond: person.bond ?? "",
    job_title: person.job_title ?? "",
    cost_center_id: person.cost_center_id ?? "",
    admitted_on: person.admitted_on ?? "",
  });
  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, start] = useTransition();
  const put = (field: keyof typeof values, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setSaid(null);
  };
  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const fields: Record<string, unknown> = {
          bond: values.bond || undefined,
          job_title: values.job_title,
          cost_center_id: values.cost_center_id || null,
          cpf: onlyDigits(String(data.get("cpf") ?? "")),
          admitted_on: values.admitted_on || null,
        };
        if (!person.hasAccount) fields.name = values.name;
        start(async () => {
          const outcome = await save({ person: person.id, fields }).catch(() => ({ code: "failed" }));
          if (outcome.code) {
            setSaid({ text: words.errors[outcome.code] ?? words.failed, error: true });
            return;
          }
          setSaid({ text: words.saved, error: false });
          router.refresh();
        });
      }}
    >
      {person.hasAccount ? null : (
        <Field
          name="name"
          label={words.name}
          value={values.name}
          maxLength={TEAM_LIMITS.name}
          onChange={(event) => put("name", event.target.value)}
        />
      )}
      <SelectField
        name="bond"
        label={words.bond}
        options={bonds}
        placeholder={words.choose}
        value={values.bond}
        onChange={(event) => put("bond", event.target.value)}
      />
      <Field
        name="job_title"
        label={words.jobTitle}
        value={values.job_title}
        maxLength={TEAM_LIMITS.jobTitle}
        onChange={(event) => put("job_title", event.target.value)}
      />
      {centers.length > 0 ? (
        <SelectField
          name="cost_center_id"
          label={words.center}
          options={centers.map((center) => ({ value: center.id, label: center.name }))}
          placeholder={words.centerNone}
          value={values.cost_center_id}
          onChange={(event) => put("cost_center_id", event.target.value)}
        />
      ) : null}
      <DocumentField name="cpf" label={words.cpf} defaultValue={person.cpf} invalidMessage={words.cpfInvalid} />
      <Field
        name="admitted_on"
        type="date"
        label={words.admittedOn}
        value={values.admitted_on}
        onChange={(event) => put("admitted_on", event.target.value)}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? words.saving : words.save}
        </Button>
        {said ? (
          <span role={said.error ? "alert" : "status"} className="text-text-secondary-dark text-sm">
            {said.text}
          </span>
        ) : null}
      </div>
    </form>
  );
}

export interface ExitWords {
  lead: string;
  /** The button that opens the form: the exit is rare and ends an access, so it is never open at all times. */
  open: string;
  day: string;
  dayMissing: string;
  reason: string;
  reasonHint: string;
  save: string;
  saving: string;
  /** "Registrar a saída de {name}". */
  confirmTitle: string;
  /** "O acesso de {name} ao {brand} termina agora.", for an exit today or past. */
  accessNow: string;
  /** "O acesso de {name} ao {brand} termina em {day}.". */
  accessOn: string;
  pops: string;
  final: string;
  back: string;
  done: string;
  /** "O {brand} tira o acesso em {day}.", with {day} left for the island. */
  access: string;
  failed: string;
  errors: Record<string, string>;
}

/** A day "2026-12-15" as a person reads it, "15/12/2026" (the catalog's words never reach an island). */
function shownDay(day: string): string {
  return `${day.slice(8, 10)}/${day.slice(5, 7)}/${day.slice(0, 4)}`;
}

export function ExitForm({
  person,
  name,
  hasAccount,
  today,
  words,
  exit,
}: {
  person: string;
  name: string;
  hasAccount: boolean;
  today: string;
  words: ExitWords;
  exit: (input: { person: string; on: string; reason: string }) => Promise<Outcome & { ends: string | null }>;
}) {
  const router = useRouter();
  const [shown, setShown] = useState(false);
  // The day starts blank: a day filled with today ended the access at once on one press (TR-063).
  const [on, setOn] = useState("");
  const [reason, setReason] = useState("");
  const [asking, setAsking] = useState(false);
  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, start] = useTransition();
  if (!shown) {
    return (
      <Button variant="outline" className="self-start" onClick={() => setShown(true)}>
        {words.open}
      </Button>
    );
  }
  const send = () =>
    start(async () => {
      const outcome = await exit({ person, on, reason }).catch(() => ({ code: "failed", ends: null }));
      setAsking(false);
      if (outcome.code) {
        setSaid({ text: words.errors[outcome.code] ?? words.failed, error: true });
        return;
      }
      setSaid({
        text: outcome.ends ? `${words.done} ${words.access.replace("{day}", outcome.ends)}` : words.done,
        error: false,
      });
      router.refresh();
    });
  const access = !hasAccount
    ? null
    : on <= today
      ? words.accessNow.replace("{name}", name)
      : words.accessOn.replace("{name}", name).replace("{day}", shownDay(on));
  return (
    <>
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!on) {
            setSaid({ text: words.dayMissing, error: true });
            return;
          }
          if (reason.trim().length < 3) {
            setSaid({ text: words.errors.reason ?? words.failed, error: true });
            return;
          }
          setSaid(null);
          setAsking(true);
        }}
      >
        <p className="text-text-secondary-dark text-sm">{words.lead}</p>
        <Field
          name="left_on"
          type="date"
          label={words.day}
          value={on}
          required
          onChange={(event) => setOn(event.target.value)}
        />
        <TextAreaField
          name="reason"
          label={words.reason}
          hint={words.reasonHint}
          value={reason}
          maxLength={TEAM_LIMITS.reason}
          rows={3}
          onChange={(event) => setReason(event.target.value)}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="outline" disabled={pending || said?.error === false}>
            {pending ? words.saving : words.save}
          </Button>
          {said ? (
            <span role={said.error ? "alert" : "status"} className="text-text-secondary-dark text-sm">
              {said.text}
            </span>
          ) : null}
        </div>
      </form>
      <Dialog
        open={asking}
        onClose={() => {
          if (!pending) setAsking(false);
        }}
        title={words.confirmTitle.replace("{name}", name)}
        unsaved={false}
        footer={(back) => (
          <>
            <Button variant="outline" onClick={back} disabled={pending}>
              {words.back}
            </Button>
            <Button variant="primary" onClick={send} disabled={pending}>
              {pending ? words.saving : words.save}
            </Button>
          </>
        )}
      >
        <div className="flex flex-col gap-2 text-sm">
          {access ? <p className="text-text-primary">{access}</p> : null}
          <p className="text-text-secondary-dark">{words.pops}</p>
          <p className="text-text-secondary-dark">{words.final}</p>
        </div>
      </Dialog>
    </>
  );
}
