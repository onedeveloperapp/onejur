"use client";

// A model made of a document the firm already uses (parity IA-055): the person says, if they like, what the document
// is, and picks a Word document or a PDF; the bytes go to their reserved address and OneJur is asked to make the model.
// Each request then says where it stands (being read, being prepared, the questions only the firm can answer, the model
// ready with what changed against what was there and what to look at, saved, refused or failed with why), and the
// page follows it on its own. Nothing typed is lost when a request is refused; the outcome is said where the person
// acted.
import { putSigned } from "@onejur/storage/put";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../../ui/button.tsx";
import { Field } from "../../../../ui/field.tsx";
import { SelectField } from "../../../../ui/select-field.tsx";
import { Switch } from "../../../../ui/switch.tsx";
import {
  answerModelImportAction,
  dismissModelImportAction,
  requestModelImportAction,
  saveModelImportAction,
  startModelSourceAction,
} from "./actions.ts";

const PDF = "application/pdf";
const WORD = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** A request as the page prepared it to show: its words already said on the server. */
export interface ImportShown {
  id: string;
  status: "reading" | "marking" | "asking" | "ready" | "saved" | "refused" | "failed";
  /** The head of the request: what it was sent as and when. */
  head: string;
  /** Where it stands, in a sentence. */
  state: string;
  questions: { question: string; why: string }[];
  changes: { where: string; reason: string; before: string; after: string }[];
  /** What a lawyer should look at, each in a sentence. */
  checks: string[];
  notes: string[];
  name: string;
  /** Whether the firm has no default of that use yet, so this one becomes it. */
  firstOfUse: boolean;
  body: string | null;
  modelHref: string | null;
}

export interface ImportWords {
  title: string;
  lead: string;
  expected: string;
  expectedAny: string;
  choose: string;
  sending: string;
  sent: string;
  wrongType: string;
  answer: string;
  answering: string;
  answerHint: string;
  changes: string;
  before: string;
  after: string;
  /** A change whose paragraphs leave the text with nothing in their place. */
  removed: string;
  checks: string;
  notes: string;
  name: string;
  useDefault: string;
  useDefaultHint: string;
  save: string;
  saving: string;
  dismiss: string;
  seeModel: string;
  seeText: string;
  failed: string;
  errors: Record<string, string>;
}

function Send({
  documents,
  module,
  words,
}: {
  documents: { value: string; label: string }[];
  module: string | null;
  words: ImportWords;
}) {
  const router = useRouter();
  const [expected, setExpected] = useState("");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();

  const send = async (file: File) => {
    const mime = file.type || (/\.pdf$/iu.test(file.name) ? PDF : /\.docx$/iu.test(file.name) ? WORD : "");
    if (mime !== PDF && mime !== WORD) return setSaid(words.wrongType);
    setBusy(true);
    setSaid(words.sending);
    const fail = (code: string) => {
      setBusy(false);
      setSaid(words.errors[code] ?? words.failed);
    };
    const started = await startModelSourceAction({ name: file.name, mime, bytes: file.size }).catch(() => null);
    if (!started) return fail("failed");
    if (!started.ok) return fail(started.code);
    const put = await putSigned(started.uploadUrl, file, mime).catch(() => null);
    if (!put?.ok) return fail("storage_unavailable");
    const asked = await requestModelImportAction({
      fileId: started.fileId,
      expected: expected || null,
      module,
    }).catch(() => null);
    if (!asked) return fail("failed");
    if (!asked.ok) return fail(asked.code);
    setBusy(false);
    setSaid(words.sent);
    start(() => router.refresh());
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-text-secondary-dark m-0 text-sm">{words.lead}</p>
      <div className="flex flex-wrap items-end gap-3">
        <SelectField
          name="modelo-de-documento-tipo"
          label={words.expected}
          options={[{ value: "", label: words.expectedAny }, ...documents]}
          value={expected}
          onChange={(event) => setExpected(event.target.value)}
          className="min-w-64"
        />
        <label
          className={`border-primary text-primary inline-flex h-11 cursor-pointer items-center rounded-md border px-4 text-sm font-semibold ${busy ? "pointer-events-none opacity-60" : ""}`}
        >
          {words.choose}
          <input
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="sr-only"
            disabled={busy}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void send(file);
            }}
          />
        </label>
      </div>
      {said ? (
        <p role="status" className="text-text-primary m-0 text-sm">
          {said}
        </p>
      ) : null}
    </div>
  );
}

function Questions({ request, words }: { request: ImportShown; words: ImportWords }) {
  const router = useRouter();
  const [answers, setAnswers] = useState<string[]>(request.questions.map(() => ""));
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const send = async () => {
    setBusy(true);
    setSaid(null);
    const done = await answerModelImportAction(request.id, answers).catch(() => null);
    setBusy(false);
    if (!done) return setSaid(words.failed);
    if (!done.ok) return setSaid(words.errors[done.code] ?? words.failed);
    start(() => router.refresh());
  };
  return (
    <div className="flex flex-col gap-3">
      {request.questions.map((asked, at) => (
        <Field
          key={asked.question}
          name={`pergunta-${request.id}-${at}`}
          label={asked.question}
          hint={asked.why || words.answerHint}
          value={answers[at] ?? ""}
          maxLength={1000}
          onChange={(event) => setAnswers((was) => was.map((value, i) => (i === at ? event.target.value : value)))}
        />
      ))}
      <span className="flex flex-wrap items-center gap-3">
        <Button onClick={() => void send()} disabled={busy}>
          {busy ? words.answering : words.answer}
        </Button>
        {said ? (
          <span role="status" className="text-text-primary text-sm">
            {said}
          </span>
        ) : null}
      </span>
    </div>
  );
}

function Ready({ request, words }: { request: ImportShown; words: ImportWords }) {
  const router = useRouter();
  const [name, setName] = useState(request.name);
  const [isDefault, setDefault] = useState(request.firstOfUse);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const save = async () => {
    setBusy(true);
    setSaid(null);
    const done = await saveModelImportAction(request.id, name, isDefault).catch(() => null);
    setBusy(false);
    if (!done) return setSaid(words.failed);
    if (!done.ok) return setSaid(words.errors[done.code] ?? words.failed);
    start(() => router.refresh());
  };
  return (
    <div className="flex flex-col gap-3">
      {request.checks.length > 0 ? (
        <div className="flex flex-col gap-1">
          <span className="text-text-primary text-sm font-semibold">{words.checks}</span>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {request.checks.map((check) => (
              <li key={check} className="text-text-primary flex items-start gap-2 text-sm">
                <span aria-hidden className="bg-warning mt-1.5 size-2 shrink-0 rounded-full" />
                {check}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {request.notes.length > 0 ? (
        <div className="flex flex-col gap-1">
          <span className="text-text-primary text-sm font-semibold">{words.notes}</span>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {request.notes.map((note) => (
              <li key={note} className="text-text-primary flex items-start gap-2 text-sm">
                <span aria-hidden className="bg-info mt-1.5 size-2 shrink-0 rounded-full" />
                {note}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {request.changes.length > 0 ? (
        <details className="text-sm">
          <summary className="text-text-primary cursor-pointer font-semibold">{words.changes}</summary>
          <ol className="m-0 mt-2 flex list-none flex-col gap-3 p-0">
            {request.changes.map((change) => (
              <li key={change.where} className="border-grey-100 flex flex-col gap-1 rounded-lg border p-3">
                <span className="text-text-secondary-dark text-xs font-semibold">
                  {change.where}
                  {change.reason ? ` · ${change.reason}` : ""}
                </span>
                <span className="text-text-muted text-xs">{words.before}</span>
                <p className="text-text-muted m-0 whitespace-pre-wrap line-through">{change.before}</p>
                <span className="text-text-muted text-xs">{words.after}</span>
                <p className="text-text-primary m-0 whitespace-pre-wrap">{change.after || words.removed}</p>
              </li>
            ))}
          </ol>
        </details>
      ) : null}
      {request.body ? (
        <details className="text-sm">
          <summary className="text-text-primary cursor-pointer font-semibold">{words.seeText}</summary>
          <div className="border-grey-100 text-text-primary mt-2 rounded-lg border p-3 whitespace-pre-wrap">
            {request.body}
          </div>
        </details>
      ) : null}
      <Field
        name={`modelo-nome-${request.id}`}
        label={words.name}
        value={name}
        maxLength={120}
        onChange={(event) => setName(event.target.value)}
      />
      <Switch
        label={words.useDefault}
        hint={words.useDefaultHint}
        checked={isDefault}
        onChange={(event) => setDefault(event.target.checked)}
      />
      <span className="flex flex-wrap items-center gap-3">
        <Button onClick={() => void save()} disabled={busy || name.trim().length < 2}>
          {busy ? words.saving : words.save}
        </Button>
        {said ? (
          <span role="status" className="text-text-primary text-sm">
            {said}
          </span>
        ) : null}
      </span>
    </div>
  );
}

function Dismiss({ id, words }: { id: string; words: ImportWords }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [, start] = useTransition();
  return (
    <Button
      variant="text"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        void dismissModelImportAction(id)
          .catch(() => null)
          .finally(() => {
            setBusy(false);
            start(() => router.refresh());
          });
      }}
    >
      {words.dismiss}
    </Button>
  );
}

export function ImportPanel({
  requests,
  documents,
  module,
  canWrite,
  words,
}: {
  requests: ImportShown[];
  documents: { value: string; label: string }[];
  module: string | null;
  canWrite: boolean;
  words: ImportWords;
}) {
  return (
    <div className="flex flex-col gap-4">
      {canWrite ? <Send documents={documents} module={module} words={words} /> : null}
      {requests.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {requests.map((request) => (
            <li key={request.id} className="border-grey-100 flex flex-col gap-3 rounded-lg border p-4">
              <span className="text-text-muted text-xs">{request.head}</span>
              <p role="status" className="text-text-primary m-0 text-sm font-semibold">
                {request.state}
              </p>
              {canWrite && request.status === "asking" ? <Questions request={request} words={words} /> : null}
              {canWrite && request.status === "ready" ? <Ready request={request} words={words} /> : null}
              <span className="flex flex-wrap items-center gap-3">
                {request.modelHref ? (
                  <Link href={request.modelHref} className="text-primary text-sm font-semibold">
                    {words.seeModel}
                  </Link>
                ) : null}
                {canWrite && request.status !== "reading" && request.status !== "marking" ? (
                  <Dismiss id={request.id} words={words} />
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
