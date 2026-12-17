"use client";

// "Admitir pessoa" (parity TR-061; the product rule that a registration starts from documents): the panel opens on the
// contract or the registration form, which OneJur reads (the name, the CPF, the day, the title and the bond, never the
// salary) and fills the form from, each field marked "Lido" until the person writes over it; "Preencher à mão" is the
// other way in. Whether the person will use OneJur sends the invitation in the same act, with the function that decides
// what they see; the link comes back to copy. What came of it is said in the panel; what was typed stays when refused.
import { onlyDigits } from "@onejur/fields";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../ui/button.tsx";
import { Chip } from "../../../ui/chip.tsx";
import { DocumentField } from "../../../ui/document-field.tsx";
import { Field } from "../../../ui/field.tsx";
import { ReadDocument, type ReadDocumentActions, type ReadDocumentWords } from "../../../ui/read-document.tsx";
import { usePanel } from "../../../ui/unsaved.tsx";
import { SelectField } from "../../../ui/select-field.tsx";
import { Switch } from "../../../ui/switch.tsx";
import { TEAM_LIMITS } from "./pessoas-limites.ts";
import type { AdmitOutcome } from "./pessoas-tipos.ts";

export interface AdmitWords {
  reading: ReadDocumentWords;
  read: string;
  notAdmission: string;
  /** "O {brand} pede que confira: {note}", with {note} left for the island. */
  note: string;
  hand: string;
  name: string;
  cpf: string;
  cpfInvalid: string;
  jobTitle: string;
  bond: string;
  center: string;
  centerNone: string;
  admittedOn: string;
  uses: string;
  usesHint: string;
  email: string;
  fn: string;
  choose: string;
  readMark: string;
  save: string;
  saving: string;
  /** "{name} está no time." */
  done: string;
  /** "O convite foi para {email}. O link também serve:" */
  invited: string;
  pops: string;
  copy: string;
  copied: string;
  another: string;
  failed: string;
  errors: Record<string, string>;
}

export interface AdmitChoices {
  bonds: { value: string; label: string }[];
  centers: { id: string; name: string }[];
  functions: { value: string; label: string }[];
}

export interface AdmitActions {
  read: ReadDocumentActions;
  admit: (input: Record<string, unknown>) => Promise<AdmitOutcome>;
}

type Text = "name" | "job_title" | "admitted_on" | "email";
type Choice = "bond" | "cost_center_id" | "firm_function";
type Marked = Text | Choice | "cpf";

/** The refusals said beside their field; any other is said above the button. */
const IN_PLACE = new Set([
  "name",
  "cpf",
  "job_title",
  "bond",
  "cost_center_id",
  "admitted_on",
  "email",
  "firm_function",
  "already_in_team",
  "already_member",
]);

/** What OneJur read of the document, as the worker kept it (AdmissionRead). */
function readingOf(raw: Record<string, unknown>) {
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  return {
    isAdmission: raw.isAdmission === true,
    name: text(raw.name),
    cpf: text(raw.cpf),
    admittedOn: text(raw.admittedOn),
    jobTitle: text(raw.jobTitle),
    bond: text(raw.bond),
    note: text(raw.note),
  };
}

export function AdmitForm({
  today,
  choices,
  words,
  actions,
}: {
  today: string;
  choices: AdmitChoices;
  words: AdmitWords;
  actions: AdmitActions;
}) {
  const router = useRouter();
  const panel = usePanel();
  const [way, setWay] = useState<"document" | "hand">("document");
  const [values, setValues] = useState<Record<Text | Choice, string>>({
    name: "",
    job_title: "",
    admitted_on: today,
    email: "",
    bond: "",
    cost_center_id: "",
    firm_function: "",
  });
  const [cpf, setCpf] = useState("");
  const [uses, setUses] = useState(false);
  const [read, setRead] = useState<Set<Marked>>(new Set());
  const [fileId, setFileId] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<{ field: string | null; text: string } | null>(null);
  const [done, setDone] = useState<Extract<AdmitOutcome, { code: null }> | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();

  const put = (field: Text | Choice, value: string, byReading = false) => {
    setValues((current) => ({ ...current, [field]: value }));
    setRead((current) => {
      const next = new Set(current);
      if (byReading) next.add(field);
      else next.delete(field);
      return next;
    });
  };
  const mark = (field: Marked) => (read.has(field) ? <Chip tone="primary">{words.readMark}</Chip> : null);
  const said = (field: string) => (error?.field === field ? error.text : null);

  const fromReading = (result: Record<string, unknown>, file: string): string => {
    const reading = readingOf(result);
    // What OneJur filled is the person's to lose: closing the panel now asks first, as after typing.
    panel?.markUnsaved();
    setFileId(file);
    if (reading.name) put("name", reading.name, true);
    if (reading.jobTitle) put("job_title", reading.jobTitle, true);
    if (reading.admittedOn) put("admitted_on", reading.admittedOn, true);
    if (reading.bond) put("bond", reading.bond, true);
    if (reading.cpf) {
      setCpf(reading.cpf);
      setRead((current) => new Set(current).add("cpf"));
    }
    setNote(reading.note ? words.note.replace("{note}", reading.note) : null);
    return reading.isAdmission ? words.read : words.notAdmission;
  };

  if (done) {
    return (
      <div className="flex flex-col gap-3" role="status">
        <p className="text-text-primary font-semibold">{words.done.replace("{name}", done.name)}</p>
        {done.link && done.email ? (
          <div className="flex flex-col gap-2">
            <p className="text-text-secondary-dark text-sm">{words.invited.replace("{email}", done.email)}</p>
            <div className="flex flex-wrap items-center gap-2">
              <code className="bg-grey-25 text-text-primary max-w-full rounded-md px-2 py-1 text-sm break-all">
                {done.link}
              </code>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  void navigator.clipboard?.writeText(done.link ?? "").then(() => setCopied(true));
                }}
              >
                {copied ? words.copied : words.copy}
              </Button>
            </div>
          </div>
        ) : null}
        {done.pops > 0 ? <p className="text-text-secondary-dark text-sm">{words.pops}</p> : null}
        <Button
          variant="text"
          className="self-start"
          onClick={() => {
            setDone(null);
            setCopied(false);
            setFileId(null);
            setNote(null);
            setRead(new Set());
            setCpf("");
            setValues({
              name: "",
              job_title: "",
              admitted_on: today,
              email: "",
              bond: "",
              cost_center_id: "",
              firm_function: "",
            });
            setUses(false);
            setWay("document");
          }}
        >
          {words.another}
        </Button>
      </div>
    );
  }

  const fields = way === "hand" || fileId !== null;
  return (
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const typedCpf = onlyDigits(String(data.get("cpf") ?? ""));
        const input = {
          name: values.name,
          job_title: values.job_title,
          bond: values.bond,
          cost_center_id: values.cost_center_id || null,
          cpf: typedCpf,
          admitted_on: values.admitted_on || null,
          email: uses ? values.email : "",
          uses_onejur: uses,
          firm_function: uses ? values.firm_function || null : null,
          file_id: fileId,
        };
        setError(null);
        start(async () => {
          const outcome = await actions.admit(input).catch(() => ({ code: "failed" }) as const);
          if (outcome.code !== null) {
            const field = "field" in outcome && outcome.field ? outcome.field : outcome.code;
            setError({ field, text: words.errors[outcome.code] ?? words.errors[field] ?? words.failed });
            return;
          }
          setDone(outcome);
          router.refresh();
        });
      }}
    >
      {way === "document" ? (
        <div className="flex flex-col gap-2">
          <ReadDocument actions={actions.read} words={words.reading} onRead={fromReading} />
          {fileId === null ? (
            <Button variant="text" className="self-start" onClick={() => setWay("hand")}>
              {words.hand}
            </Button>
          ) : null}
          {note ? <p className="text-text-secondary-dark text-sm">{note}</p> : null}
        </div>
      ) : null}
      {fields ? (
        <>
          <Field
            name="name"
            label={words.name}
            value={values.name}
            maxLength={TEAM_LIMITS.name}
            autoComplete="off"
            required
            hint={mark("name")}
            error={said("name")}
            onChange={(event) => put("name", event.target.value)}
          />
          {/* Held by the form, so the "Lido" mark leaves at the first digit typed over what OneJur read. */}
          <DocumentField
            name="cpf"
            label={words.cpf}
            value={cpf}
            onChange={(digits) => {
              setCpf(digits);
              setRead((current) => {
                const next = new Set(current);
                next.delete("cpf");
                return next;
              });
            }}
            invalidMessage={words.cpfInvalid}
            hint={mark("cpf")}
            error={said("cpf")}
          />
          <Field
            name="job_title"
            label={words.jobTitle}
            value={values.job_title}
            maxLength={TEAM_LIMITS.jobTitle}
            hint={mark("job_title")}
            error={said("job_title")}
            onChange={(event) => put("job_title", event.target.value)}
          />
          <SelectField
            name="bond"
            label={words.bond}
            options={choices.bonds}
            placeholder={words.choose}
            value={values.bond}
            required
            hint={mark("bond")}
            error={said("bond")}
            onChange={(event) => put("bond", event.target.value)}
          />
          {choices.centers.length > 0 ? (
            <SelectField
              name="cost_center_id"
              label={words.center}
              options={choices.centers.map((center) => ({ value: center.id, label: center.name }))}
              placeholder={words.centerNone}
              value={values.cost_center_id}
              error={said("cost_center_id")}
              onChange={(event) => put("cost_center_id", event.target.value)}
            />
          ) : null}
          <Field
            name="admitted_on"
            type="date"
            label={words.admittedOn}
            value={values.admitted_on}
            hint={mark("admitted_on")}
            error={said("admitted_on")}
            onChange={(event) => put("admitted_on", event.target.value)}
          />
          <Switch
            name="uses_onejur"
            label={words.uses}
            hint={words.usesHint}
            checked={uses}
            onChange={(event) => setUses(event.target.checked)}
          />
          {uses ? (
            <>
              <Field
                name="email"
                type="email"
                label={words.email}
                value={values.email}
                maxLength={TEAM_LIMITS.email}
                autoComplete="off"
                error={said("email") ?? said("already_in_team") ?? said("already_member")}
                onChange={(event) => put("email", event.target.value)}
              />
              <SelectField
                name="firm_function"
                label={words.fn}
                options={choices.functions}
                placeholder={words.choose}
                value={values.firm_function}
                error={said("firm_function")}
                onChange={(event) => put("firm_function", event.target.value)}
              />
            </>
          ) : null}
          {error && !IN_PLACE.has(error.field ?? "") ? (
            <p role="alert" className="text-text-primary text-sm">
              {error.text}
            </p>
          ) : null}
          <Button type="submit" className="self-start" disabled={pending}>
            {pending ? words.saving : words.save}
          </Button>
        </>
      ) : null}
    </form>
  );
}
