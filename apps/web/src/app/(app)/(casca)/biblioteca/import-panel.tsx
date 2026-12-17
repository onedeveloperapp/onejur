"use client";

// A model made of a document the firm already uses (parity IA-055): the person says, if they like, what the document
// is, and picks a Word document or a PDF; the bytes go to their reserved address and OneJur is asked to make the model.
// Each request then says where it stands. While OneJur works on it, it is drawn alive: its steps with their marks (the
// sending first, done at once), the step under way pulsing, when it was sent, "Desistir", and where the model will
// wait once the person leaves; while the platform's AI is out, the mark stops with a clock and the line says since when,
// the request costing nothing. The questions only the firm can answer are each written whole above a field of three
// lines; the model ready shows what changed against what was there and what to look at, and which model of the same use
// it takes the place of; a model OneJur saved by itself shows what it changed, with "Conferi"; a refusal or a failure
// says why. The page follows it on its own. Nothing typed is lost when a request is refused; the outcome is said where
// the person acted.
import { putSigned } from "@onejur/storage/put";
import { CheckIcon, ClockIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { Button } from "../../../../ui/button.tsx";
import { Field } from "../../../../ui/field.tsx";
import { SelectField } from "../../../../ui/select-field.tsx";
import { Switch } from "../../../../ui/switch.tsx";
import { TextAreaField } from "../../../../ui/text-area-field.tsx";
import {
  answerModelImportAction,
  dismissModelImportAction,
  requestModelImportAction,
  saveModelImportAction,
  startModelSourceAction,
} from "./actions.ts";

const PDF = "application/pdf";
const WORD = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

type Change = { where: string; reason: string; before: string; after: string };

/** A request as the page prepared it to show: its words already said on the server. */
export interface ImportShown {
  id: string;
  status: "reading" | "marking" | "asking" | "ready" | "saved" | "refused" | "failed";
  /** The head of the request: what it was sent as and when. */
  head: string;
  /** Where it stands, in a sentence. */
  state: string;
  /** "Enviado às 14:32". */
  sentAt: string;
  /** While the platform's AI is out: the line that says since when; null while it works. */
  platformWait: string | null;
  questions: { question: string; why: string }[];
  changes: Change[];
  /** What a lawyer should look at, each in a sentence. */
  checks: string[];
  notes: string[];
  name: string;
  /** Whether the firm has no default of that use yet, so this one becomes it. */
  firstOfUse: boolean;
  /** The firm's model of the same use this one takes the place of, when ticked. */
  replaces: string | null;
  /** Saved by OneJur by itself: the firm still gives it a look. */
  savedAlone: boolean;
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
  answerLabel: string;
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
  /** "Passa a valer no lugar de {name}." */
  useDefaultReplaces: string;
  save: string;
  saving: string;
  dismiss: string;
  giveUp: string;
  checked: string;
  seeModel: string;
  seeText: string;
  steps: { sent: string; reading: string; marking: string; ready: string };
  /** Where the request goes on once the panel is left. */
  closeLine: string;
  failed: string;
  errors: Record<string, string>;
}

function Send({
  documents,
  module,
  initial,
  words,
}: {
  documents: { value: string; label: string }[];
  module: string | null;
  /** What the document is, when the person came to send one of a use (?documento=). */
  initial: string;
  words: ImportWords;
}) {
  const router = useRouter();
  const [expected, setExpected] = useState(initial);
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

/** OneJur's work on a request, drawn alive: each step with its mark, the one under way pulsing or, stopped, a clock. */
function Working({ request, words }: { request: ImportShown; words: ImportWords }) {
  const at = request.status === "reading" ? 1 : 2;
  const steps = [words.steps.sent, words.steps.reading, words.steps.marking, words.steps.ready];
  return (
    <div className="flex flex-col gap-2">
      <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
        {steps.map((step, index) => (
          <li key={step} className="flex items-center gap-2 text-sm">
            {index < at ? (
              <CheckIcon size={16} aria-hidden className="text-success shrink-0" />
            ) : index === at ? (
              request.platformWait ? (
                <ClockIcon size={16} aria-hidden className="text-warning-dark shrink-0" />
              ) : (
                <span
                  aria-hidden
                  className="bg-primary mx-[3px] size-2.5 shrink-0 animate-pulse rounded-full motion-reduce:animate-none"
                />
              )
            ) : (
              <span aria-hidden className="border-grey-200 mx-[3px] size-2.5 shrink-0 rounded-full border" />
            )}
            <span className={index <= at ? "text-text-primary" : "text-text-muted"}>{step}</span>
          </li>
        ))}
      </ol>
      {request.platformWait ? <p className="text-text-primary m-0 text-sm">{request.platformWait}</p> : null}
      <p className="text-text-muted m-0 text-xs">{words.closeLine}</p>
    </div>
  );
}

function Questions({ request, words }: { request: ImportShown; words: ImportWords }) {
  const router = useRouter();
  const base = useId();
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
    <div className="flex flex-col gap-4">
      {request.questions.map((asked, at) => {
        const questionId = `${base}-pergunta-${at}`;
        return (
          <div key={asked.question} className="flex flex-col gap-1.5">
            <p id={questionId} className="text-text-primary m-0 text-sm font-semibold whitespace-pre-line">
              {asked.question}
            </p>
            {asked.why ? <p className="text-text-secondary-dark m-0 text-sm">{asked.why}</p> : null}
            <TextAreaField
              id={`${base}-resposta-${at}`}
              name={`pergunta-${request.id}-${at}`}
              label={words.answerLabel}
              aria-labelledby={questionId}
              hint={words.answerHint}
              rows={3}
              value={answers[at] ?? ""}
              maxLength={1000}
              onChange={(event) => setAnswers((was) => was.map((value, i) => (i === at ? event.target.value : value)))}
            />
          </div>
        );
      })}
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

function Changes({ changes, words }: { changes: Change[]; words: ImportWords }) {
  return (
    <details className="text-sm">
      <summary className="text-text-primary cursor-pointer font-semibold">{words.changes}</summary>
      <ol className="m-0 mt-2 flex list-none flex-col gap-3 p-0">
        {changes.map((change) => (
          <li key={change.where} className="border-grey-100 flex flex-col gap-1 rounded-lg border p-3">
            <span className="text-text-secondary-dark text-xs font-semibold">{change.where}</span>
            {change.reason ? <span className="text-text-secondary-dark text-xs">{change.reason}</span> : null}
            <span className="text-text-muted text-xs">{words.before}</span>
            <p className="text-text-muted m-0 whitespace-pre-wrap line-through">{change.before}</p>
            <span className="text-text-muted text-xs">{words.after}</span>
            <p className="text-text-primary m-0 whitespace-pre-wrap">{change.after || words.removed}</p>
          </li>
        ))}
      </ol>
    </details>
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
      {request.changes.length > 0 ? <Changes changes={request.changes} words={words} /> : null}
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
        hint={
          isDefault && request.replaces
            ? words.useDefaultReplaces.replace("{name}", request.replaces)
            : words.useDefaultHint
        }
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

function Dismiss({ id, label, words }: { id: string; label: string; words: ImportWords }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Button
        variant="text"
        disabled={busy}
        onClick={() => {
          setBusy(true);
          setSaid(null);
          void dismissModelImportAction(id)
            .catch(() => ({ code: "failed" }))
            .then((done) => {
              setBusy(false);
              if (done.code) setSaid(words.errors[done.code] ?? words.failed);
              else start(() => router.refresh());
            });
        }}
      >
        {label}
      </Button>
      {said ? (
        <span role="status" className="text-text-primary text-sm">
          {said}
        </span>
      ) : null}
    </span>
  );
}

export function ImportPanel({
  requests,
  documents,
  module,
  initialExpected,
  canWrite,
  words,
}: {
  requests: ImportShown[];
  documents: { value: string; label: string }[];
  module: string | null;
  initialExpected: string;
  canWrite: boolean;
  words: ImportWords;
}) {
  return (
    <div className="flex flex-col gap-4">
      {canWrite ? <Send documents={documents} module={module} initial={initialExpected} words={words} /> : null}
      {requests.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {requests.map((request) => {
            const working = request.status === "reading" || request.status === "marking";
            return (
              <li
                key={request.id}
                id={`pedido-${request.id}`}
                className="border-grey-100 flex scroll-mt-24 flex-col gap-3 rounded-lg border p-4"
              >
                <span className="text-text-muted text-xs">{request.head}</span>
                <p role="status" className="text-text-primary m-0 text-sm font-semibold">
                  {request.state}
                </p>
                {working ? <Working request={request} words={words} /> : null}
                {canWrite && request.status === "asking" ? <Questions request={request} words={words} /> : null}
                {canWrite && request.status === "ready" ? <Ready request={request} words={words} /> : null}
                {request.status === "saved" && request.savedAlone && request.changes.length > 0 ? (
                  <Changes changes={request.changes} words={words} />
                ) : null}
                <span className="flex flex-wrap items-center gap-3">
                  {working ? <span className="text-text-muted text-xs">{request.sentAt}</span> : null}
                  {request.modelHref ? (
                    <Link href={request.modelHref} className="text-primary text-sm font-semibold">
                      {words.seeModel}
                    </Link>
                  ) : null}
                  {canWrite ? (
                    <Dismiss
                      id={request.id}
                      label={
                        working
                          ? words.giveUp
                          : request.status === "saved" && request.savedAlone
                            ? words.checked
                            : words.dismiss
                      }
                      words={words}
                    />
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
