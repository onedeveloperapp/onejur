"use client";

// Writing in a conversation (parity AT-013, AT-020, AT-050, AT-056): an answer to the client, or a note for the team
// alone, which may tell people of the firm; "/" calls the firm's ready answers by their shortcut. What is typed stays
// when the database refuses (the window that closed, a number disconnected); an answer takes the conversation from
// OneJur, unless it is OneJur's own answer that waited for "Enviar", sent as it was written. What holds "Responder" is
// said beside it. "Sugerir" (AT-037) asks the firm's AI for the next message: it fills an empty field, or waits beside
// what the person typed until they use it or set it aside, so nothing typed is lost; one the rules on advertising
// flagged says so. OneJur's answer that comes while the person types waits beside the field the same way: the composer
// is mounted once per conversation, and nothing the page reads again empties it. "Assumir", "Devolver" and "Passar
// para" act on the whole conversation, at its head (head-acts.tsx).
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "../../../../ui/button.tsx";
import { cn } from "../../../../ui/cn.ts";
import { askSuggestionAction, holdAction, noteAction, scheduleAction, sendMessageAction } from "./actions.ts";

const ZONE = "America/Sao_Paulo";

/** A day in Brasília as YYYY-MM-DD, some days from now. */
function brasiliaDay(daysAhead: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(
    new Date(Date.now() + daysAhead * 86_400_000),
  );
}

/** The hour now in Brasília. */
function brasiliaHour(): number {
  return Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, hour: "2-digit", hour12: false }).format(new Date()),
  );
}

export interface ComposerWords {
  write: string;
  send: string;
  sending: string;
  reply: string;
  note: string;
  noteHint: string;
  noteSend: string;
  cite: string;
  quickHint: string;
  suggest: string;
  suggesting: string;
  suggestOffer: string;
  /** "A resposta do OneJur, ao lado do que você escreveu:" */
  draftOffer: string;
  suggestUse: string;
  suggestDrop: string;
  suggestFlagged: string;
  suggestSlow: string;
  later: string;
  laterToday: string;
  laterTomorrow: string;
  laterOther: string;
  laterKeep: string;
  laterHint: string;
  laterKept: string;
  failed: string;
  errors: Record<string, string>;
}

export function Composer({
  conversation,
  canWrite,
  hold,
  draft,
  draftAt,
  unread = 0,
  replies,
  people,
  words,
}: {
  conversation: string;
  canWrite: boolean;
  /** What holds "Responder", said beside it, or null. */
  hold?: string | null;
  /** OneJur's answer that waits for "Enviar": the field opens with it, for the person to send or change. */
  draft?: string | null;
  /** When OneJur wrote that answer: a new one fills an empty field, or waits beside what the person typed. */
  draftAt?: string | null;
  /** What the person had not read: opening the conversation reads it. */
  unread?: number;
  replies: { id: string; shortcut: string; body: string }[];
  people: { id: string; name: string }[];
  words: ComposerWords;
}) {
  const router = useRouter();
  const [chosenMode, setMode] = useState<"reply" | "note">(canWrite ? "reply" : "note");
  // The mode follows what holds "Responder": a conversation that closes while open turns to the note.
  const mode = canWrite ? chosenMode : "note";
  const [text, setText] = useState(draft ?? "");
  const [cited, setCited] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [suggesting, setSuggesting] = useState(false);
  const [offer, setOffer] = useState<string | null>(null);
  /** Whose words wait beside the field: the suggestion asked, or OneJur's answer that came meanwhile. */
  const [offerOf, setOfferOf] = useState<"suggestion" | "draft">("suggestion");
  const [flagged, setFlagged] = useState(false);
  const [later, setLater] = useState(false);
  const [laterAt, setLaterAt] = useState("");
  const [, start] = useTransition();
  const alive = useRef(true);
  const typed = useRef(text);
  useEffect(() => {
    typed.current = text;
  }, [text]);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  // OneJur's answer that comes while the conversation is open: an empty field (or one still holding OneJur's earlier
  // answer, untouched) takes it; what the person typed stays, the answer waiting beside it.
  const shownDraft = useRef(draft ?? null);
  useEffect(() => {
    if (!draft || draft === shownDraft.current) return;
    const untouched = typed.current.trim() === "" || typed.current === shownDraft.current;
    shownDraft.current = draft;
    if (untouched) setText(draft);
    else {
      setOfferOf("draft");
      setOffer(draft);
    }
  }, [draft, draftAt]);

  const suggest = async () => {
    setSuggesting(true);
    setSaid(null);
    setOffer(null);
    const asked = await askSuggestionAction(conversation).catch(() => null);
    if (!asked || !asked.ok) {
      setSuggesting(false);
      return setSaid(asked && !asked.ok ? (words.errors[asked.code] ?? words.failed) : words.failed);
    }
    const until = Date.now() + 90_000;
    while (alive.current && Date.now() < until) {
      await new Promise((resolve) => setTimeout(resolve, 1_500));
      const response = await fetch(`/api/sugestoes/${asked.id}`, { cache: "no-store" }).catch(() => null);
      if (!response) continue;
      const answer = (await response.json().catch(() => null)) as {
        status?: string;
        body?: string | null;
        flagged?: boolean;
        code?: string | null;
      } | null;
      if (!response.ok || answer?.status === "failed") break;
      if (answer?.status === "done" && answer.body) {
        if (!alive.current) return;
        setSuggesting(false);
        setFlagged(answer.flagged === true);
        // An empty field takes it; what the person typed stays, the suggestion waiting beside it.
        if (typed.current.trim().length === 0) setText(answer.body);
        else {
          setOfferOf("suggestion");
          setOffer(answer.body);
        }
        return;
      }
      if (answer?.status !== "waiting") break;
    }
    if (!alive.current) return;
    setSuggesting(false);
    setSaid(Date.now() >= until ? words.suggestSlow : words.failed);
  };

  // Opening a conversation with what was not read marks it read, once.
  useEffect(() => {
    if (unread > 0) void holdAction(conversation, "read").then(() => router.refresh());
  }, [conversation, unread, router]);

  const asked = mode === "reply" && text.startsWith("/") ? text.slice(1).toLowerCase() : null;
  const matches = asked === null ? [] : replies.filter((reply) => reply.shortcut.startsWith(asked)).slice(0, 6);

  const send = async () => {
    setBusy(true);
    setSaid(null);
    const done =
      mode === "reply"
        ? await sendMessageAction(conversation, text).catch(() => null)
        : await noteAction(conversation, text, cited).catch(() => null);
    setBusy(false);
    if (!done) return setSaid(words.failed);
    if (!done.ok) return setSaid(words.errors[done.code] ?? words.failed);
    setText("");
    setCited([]);
    setOffer(null);
    setFlagged(false);
    start(() => router.refresh());
  };

  // "Enviar depois" (AT-050): the instant in Brasília, which keeps its offset all year.
  const keepFor = async (at: string) => {
    setBusy(true);
    setSaid(null);
    const done = await scheduleAction(conversation, text, at).catch(() => null);
    setBusy(false);
    if (!done) return setSaid(words.failed);
    if (!done.ok) return setSaid(words.errors[done.code] ?? words.failed);
    setText("");
    setLater(false);
    setLaterAt("");
    setOffer(null);
    setSaid(words.laterKept);
    start(() => router.refresh());
  };

  return (
    <div className="border-grey-100 flex flex-col gap-2 border-t pt-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <div role="tablist" className="flex gap-1">
          {(["reply", "note"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={mode === m}
              aria-describedby={m === "reply" && !canWrite && hold ? `${conversation}-segura` : undefined}
              disabled={m === "reply" && canWrite === false}
              onClick={() => setMode(m)}
              className={cn(
                "rounded-md px-3 py-1.5 text-sm font-semibold disabled:opacity-50",
                mode === m ? "bg-primary-tint text-text-primary" : "text-text-secondary-dark hover:bg-grey-25",
              )}
            >
              {m === "reply" ? words.reply : words.note}
            </button>
          ))}
        </div>
        {/* At least 14rem wide, so a narrow column puts it under the tabs instead of a word a line beside them. */}
        {!canWrite && hold ? (
          <p id={`${conversation}-segura`} className="text-text-secondary-dark m-0 min-w-56 flex-1 text-xs">
            {hold}
          </p>
        ) : null}
      </div>
      {mode === "note" ? <p className="text-text-muted m-0 text-xs">{words.noteHint}</p> : null}
      <div className="flex items-end gap-2">
        <label className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="sr-only">{mode === "reply" ? words.write : words.note}</span>
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={2}
            maxLength={mode === "reply" ? 4096 : 4000}
            placeholder={mode === "reply" ? words.write : words.note}
            disabled={busy}
            className={cn(
              "border-grey-200 text-text-primary rounded-md border p-2.5 text-sm",
              mode === "note" ? "bg-warning-tint" : "bg-background-paper",
            )}
          />
        </label>
        <Button onClick={() => void send()} disabled={busy || text.trim().length === 0}>
          {busy ? words.sending : mode === "reply" ? words.send : words.noteSend}
        </Button>
      </div>
      {offer ? (
        <div className="border-grey-100 bg-grey-25 flex flex-col gap-2 rounded-md border p-3">
          <span className="text-text-muted text-xs">{offerOf === "draft" ? words.draftOffer : words.suggestOffer}</span>
          <p className="text-text-primary m-0 text-sm whitespace-pre-line">{offer}</p>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setText(offer);
                setOffer(null);
              }}
            >
              {words.suggestUse}
            </Button>
            <Button size="sm" variant="text" onClick={() => setOffer(null)}>
              {words.suggestDrop}
            </Button>
          </div>
        </div>
      ) : null}
      {flagged && mode === "reply" ? <p className="text-text-primary m-0 text-xs">{words.suggestFlagged}</p> : null}
      {later && mode === "reply" && text.trim().length > 0 ? (
        <div className="border-grey-100 flex flex-col gap-2 rounded-md border p-3">
          <div className="flex flex-wrap gap-2">
            {brasiliaHour() < 17 ? (
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void keepFor(`${brasiliaDay(0)}T18:00:00-03:00`)}
              >
                {words.laterToday}
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void keepFor(`${brasiliaDay(1)}T09:00:00-03:00`)}
            >
              {words.laterTomorrow}
            </Button>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-text-primary font-semibold">{words.laterOther}</span>
              <input
                type="datetime-local"
                value={laterAt}
                min={`${brasiliaDay(0)}T00:00`}
                max={`${brasiliaDay(30)}T23:59`}
                onChange={(event) => setLaterAt(event.target.value)}
                className="border-grey-200 bg-background-paper text-text-primary h-10 rounded-md border px-2 text-sm"
              />
            </label>
            <Button size="sm" disabled={busy || laterAt === ""} onClick={() => void keepFor(`${laterAt}:00-03:00`)}>
              {words.laterKeep}
            </Button>
          </div>
          <p className="text-text-muted m-0 text-xs">{words.laterHint}</p>
        </div>
      ) : null}
      {matches.length > 0 ? (
        <ul className="border-grey-100 flex flex-col rounded-md border">
          {matches.map((reply) => (
            <li key={reply.id}>
              <button
                type="button"
                onClick={() => setText(reply.body)}
                className="hover:bg-grey-25 flex w-full flex-col items-start px-3 py-2 text-left text-sm"
              >
                <span className="text-text-primary font-semibold">/{reply.shortcut}</span>
                <span className="text-text-muted truncate">{reply.body}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : mode === "reply" && replies.length > 0 && text.length === 0 ? (
        <p className="text-text-muted m-0 text-xs">{words.quickHint}</p>
      ) : null}
      {mode === "note" && people.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-text-muted text-xs">{words.cite}</span>
          {people.map((person) => {
            const on = cited.includes(person.id);
            return (
              <button
                key={person.id}
                type="button"
                aria-pressed={on}
                onClick={() => setCited(on ? cited.filter((id) => id !== person.id) : [...cited, person.id])}
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                  on ? "border-primary bg-primary-tint text-text-primary" : "border-grey-200 text-text-secondary-dark",
                )}
              >
                @{person.name}
              </button>
            );
          })}
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {mode === "reply" && canWrite ? (
          <Button size="sm" variant="outline" onClick={() => void suggest()} disabled={busy || suggesting}>
            {suggesting ? words.suggesting : words.suggest}
          </Button>
        ) : null}
        {mode === "reply" && canWrite ? (
          <Button
            size="sm"
            variant="text"
            aria-expanded={later}
            onClick={() => setLater(!later)}
            disabled={busy || text.trim().length === 0}
          >
            {words.later}
          </Button>
        ) : null}
        {said ? (
          <p role="status" className="text-text-primary m-0 text-sm">
            {said}
          </p>
        ) : null}
      </div>
    </div>
  );
}
