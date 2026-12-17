"use client";

// The attendant's test phone (parity AT-038): who manages the firm or a sócio writes as somebody would write, as a new
// contact or as the client of an open case they choose, and reads what the attendant would answer, with the firm's AI;
// under each answer, what the attendant would do besides (open a case, refer, call a person). Nothing is sent and no
// case is opened. The answer is waited for in place, for a limited time; what is typed stays when it is refused.
import { useEffect, useRef, useState } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { SelectField } from "../../../../../ui/select-field.tsx";
import { TextAreaField } from "../../../../../ui/text-area-field.tsx";
import { sayToAttendantTestAction } from "./actions.ts";

export type TestPhoneWords = Record<
  | "as"
  | "as_new"
  | "as_hint"
  | "again"
  | "conversation"
  | "empty"
  | "waiting"
  | "message"
  | "send"
  | "sending"
  | "failed"
  | "slow"
  | "open_case"
  | "open_case_area"
  | "refer"
  | "call_team"
  | "call_team_why"
  | "triage"
  | "meeting"
  | "held"
  | "approval",
  string
>;
type Words = TestPhoneWords;

interface Outcome {
  acts: "answer" | "open_case" | "triage" | "refer" | "call_team" | "meeting";
  area?: string;
  colleague?: string;
  why?: string;
  held?: boolean;
  approval?: boolean;
}

interface Message {
  de: "pessoa" | "onejur";
  texto: string;
}

const EVERY_MS = 1_500;
const AT_MOST_MS = 120_000;

function fill(text: string, values: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/gu, (_, key: string) => values[key] ?? "");
}

/** What the attendant would do besides answering, in the firm's words. */
function outcomeWords(outcome: Outcome, words: Words): string[] {
  const lines: string[] = [];
  if (outcome.acts === "open_case") {
    lines.push(outcome.area ? fill(words.open_case_area, { area: outcome.area }) : words.open_case);
  } else if (outcome.acts === "refer") {
    lines.push(fill(words.refer, { name: outcome.colleague ?? "", area: outcome.area ?? "" }));
  } else if (outcome.acts === "call_team") {
    lines.push(outcome.why ? fill(words.call_team_why, { why: outcome.why }) : words.call_team);
  } else if (outcome.acts === "triage") {
    lines.push(words.triage);
  } else if (outcome.acts === "meeting") {
    lines.push(words.meeting);
  }
  if (outcome.held) lines.push(words.held);
  if (outcome.approval) lines.push(words.approval);
  return lines;
}

export function TestPhone({
  cases,
  words,
  errors,
}: {
  cases: { value: string; label: string }[];
  words: Words;
  errors: Record<string, string>;
}) {
  const [as, setAs] = useState("");
  const [test, setTest] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const [text, setText] = useState("");
  const [waiting, setWaiting] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  async function wait(id: string) {
    const until = Date.now() + AT_MOST_MS;
    while (alive.current && Date.now() < until) {
      await new Promise((resolve) => setTimeout(resolve, EVERY_MS));
      const response = await fetch(`/api/teste-do-atendente/${id}`, { cache: "no-store" }).catch(() => null);
      if (!response) continue;
      const answer = (await response.json().catch(() => null)) as {
        status?: string;
        messages?: Message[];
        outcome?: Outcome | null;
        code?: string | null;
      } | null;
      if (!response.ok) {
        if (alive.current) setSaid(errors[answer?.code ?? ""] ?? words.failed);
        return;
      }
      if (answer?.status === "done") {
        if (alive.current) {
          setMessages(answer.messages ?? []);
          setOutcome(answer.outcome ?? null);
        }
        return;
      }
      if (answer?.status === "failed") {
        if (alive.current) setSaid(words.failed);
        return;
      }
    }
    if (alive.current) setSaid(words.slow);
  }

  async function send() {
    const body = text.trim();
    if (!body || waiting) return;
    setSaid(null);
    setWaiting(true);
    const done = await sayToAttendantTestAction(test, body, test ? null : as || null);
    if (!done.ok) {
      setSaid(errors[done.code] ?? words.failed);
      setWaiting(false);
      return;
    }
    setTest(done.id);
    setMessages((before) => [...before, { de: "pessoa", texto: body }]);
    setOutcome(null);
    setText("");
    await wait(done.id);
    if (alive.current) setWaiting(false);
  }

  function again() {
    setTest(null);
    setMessages([]);
    setOutcome(null);
    setSaid(null);
    setText("");
  }

  const lastAnswer = messages.map((m) => m.de).lastIndexOf("onejur");
  return (
    <div className="flex max-w-xl flex-col gap-4">
      {test === null ? (
        <SelectField
          name="como"
          label={words.as}
          value={as}
          onChange={(event) => setAs(event.target.value)}
          options={[{ value: "", label: words.as_new }, ...cases]}
          hint={words.as_hint}
        />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-text-secondary-dark m-0 text-sm">
            {as ? (cases.find((c) => c.value === as)?.label ?? words.as_new) : words.as_new}
          </p>
          <Button variant="outline" size="sm" onClick={again} disabled={waiting}>
            {words.again}
          </Button>
        </div>
      )}
      <section
        aria-label={words.conversation}
        aria-live="polite"
        className="bg-grey-25 border-grey-100 flex min-h-48 flex-col gap-2 rounded-xl border p-4"
      >
        {messages.length === 0 ? (
          <p className="text-text-muted m-0 text-sm">{words.empty}</p>
        ) : (
          <ol className="m-0 flex list-none flex-col gap-2 p-0">
            {messages.map((message, index) => (
              <li key={index} className={`flex flex-col ${message.de === "pessoa" ? "items-end" : "items-start"}`}>
                <span
                  className={`max-w-[85%] rounded-xl px-3 py-2 text-sm [overflow-wrap:anywhere] whitespace-pre-line ${message.de === "pessoa" ? "bg-primary-tint" : "bg-background-paper border-grey-100 border"}`}
                >
                  {message.texto}
                </span>
                {index === lastAnswer && outcome
                  ? outcomeWords(outcome, words).map((line) => (
                      <span key={line} className="text-text-secondary-dark mt-1 max-w-[85%] text-xs">
                        {line}
                      </span>
                    ))
                  : null}
              </li>
            ))}
            {waiting ? (
              <li className="text-text-muted text-sm" role="status">
                {words.waiting}
              </li>
            ) : null}
          </ol>
        )}
        {outcome && lastAnswer === -1 ? (
          <p className="text-text-secondary-dark m-0 text-xs">{outcomeWords(outcome, words).join(" ")}</p>
        ) : null}
      </section>
      <TextAreaField
        name="mensagem_teste"
        label={words.message}
        rows={2}
        maxLength={1000}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            void send();
          }
        }}
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => void send()} disabled={waiting || text.trim() === ""}>
          {waiting ? words.sending : words.send}
        </Button>
        {said ? (
          <p role="status" className="text-text-primary m-0 text-sm">
            {said}
          </p>
        ) : null}
      </div>
    </div>
  );
}
