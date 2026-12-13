"use client";

// The client tells what happened on their link (parity CA-073): written in their own words or in an audio they
// recorded on the phone, as many times as they need; the bytes of an audio go straight to the reserved address. Then
// the order of the facts the firm organized (CA-031): "Está certo", or "Tem algo errado" with what is wrong, which has
// the order written again. The page then reads again and follows the firm's work (Follow).
import { putSigned } from "@onejur/storage/put";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { AUDIO_ACCEPT, audioType } from "../../../../ui/audio-type.ts";
import {
  answerFactsAction,
  answerOrderAction,
  answerQuestionAction,
  finishAudioAction,
  startAudioAction,
  writeAccountAction,
} from "./actions.ts";

export interface TellWords {
  more: string;
  label: string;
  hint: string;
  send: string;
  audio: string;
  sending: string;
  sent: string;
  audioSent: string;
  short: string;
  failed: string;
  errors: Record<string, string>;
}

export interface OrderWords {
  right: string;
  wrong: string;
  wrongLabel: string;
  wrongSend: string;
  cancel: string;
  failed: string;
  errors: Record<string, string>;
}

function Said({ said }: { said: { text: string; error: boolean } | null }) {
  if (!said) return null;
  return (
    <p role="status" className="text-text-primary m-0 flex items-center gap-2 text-sm">
      <span aria-hidden className={`size-2 shrink-0 rounded-full ${said.error ? "bg-error" : "bg-success"}`} />
      {said.text}
    </p>
  );
}

export function TellAccount({
  token,
  accent,
  words,
  folded = false,
}: {
  token: string;
  accent: string;
  words: TellWords;
  /** The client already told: the form opens on asking to tell more. */
  folded?: boolean;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(folded === false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);
  const [, start] = useTransition();
  const fail = (code: string) => setSaid({ text: words.errors[code] ?? words.failed, error: true });

  const write = async () => {
    if (text.trim().length < 20) return setSaid({ text: words.short, error: true });
    setBusy(true);
    setSaid(null);
    const done = await writeAccountAction(token, text).catch(() => null);
    setBusy(false);
    if (!done) return fail("failed");
    if (!done.ok) return fail(done.code);
    setText("");
    setSaid({ text: words.sent, error: false });
    start(() => router.refresh());
  };

  const sendAudio = async (file: File) => {
    setBusy(true);
    setSaid(null);
    try {
      const mime = audioType(file.name, file.type);
      const started = await startAudioAction(token, {
        name: file.name.slice(0, 200) || "relato",
        mime,
        bytes: file.size,
      });
      if (!started.ok) return fail(started.code);
      const put = await putSigned(started.data.uploadUrl, file, mime);
      if (!put.ok) return fail("failed");
      const done = await finishAudioAction(token, started.data.fileId);
      if (!done.ok) return fail(done.code);
      setSaid({ text: words.audioSent, error: false });
      start(() => router.refresh());
    } catch {
      fail("failed");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  if (open === false) {
    return (
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="text-text-primary-dark border-grey-200 inline-flex h-12 items-center justify-center self-start rounded-lg border px-4 text-base font-semibold"
        >
          {words.more}
        </button>
        <Said said={said} />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1.5">
        <span className="text-text-primary text-base font-bold">{words.label}</span>
        <span className="text-text-muted text-sm">{words.hint}</span>
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={6}
          maxLength={30000}
          disabled={busy}
          className="border-grey-200 bg-background-paper text-text-primary rounded-lg border p-3 text-base"
        />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void write()}
          disabled={busy}
          className="inline-flex h-12 items-center justify-center rounded-lg px-5 text-base font-bold text-white"
          style={{ backgroundColor: accent, opacity: busy ? 0.6 : 1 }}
        >
          {busy ? words.sending : words.send}
        </button>
        <label
          className="text-text-primary-dark border-grey-200 inline-flex h-12 cursor-pointer items-center justify-center rounded-lg border px-4 text-base font-semibold"
          style={{ opacity: busy ? 0.6 : 1 }}
        >
          {words.audio}
          <input
            ref={input}
            type="file"
            accept={AUDIO_ACCEPT}
            className="sr-only"
            disabled={busy}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              if (file) void sendAudio(file);
            }}
          />
        </label>
      </div>
      <Said said={said} />
    </div>
  );
}

export function AnswerOrder({
  token,
  accent,
  words,
  which = "order",
}: {
  token: string;
  accent: string;
  words: OrderWords;
  /** The order of the account's facts (CA-031), or the facts of the petition (IA-044). */
  which?: "order" | "facts";
}) {
  const router = useRouter();
  const [wrong, setWrong] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);
  const [, start] = useTransition();

  const answer = async (value: "confirmed" | "contested") => {
    setBusy(true);
    setSaid(null);
    const done = await (which === "facts" ? answerFactsAction : answerOrderAction)(token, {
      answer: value,
      note: value === "contested" ? note : undefined,
    }).catch(() => null);
    setBusy(false);
    if (!done) return setSaid({ text: words.failed, error: true });
    if (!done.ok) return setSaid({ text: words.errors[done.code] ?? words.failed, error: true });
    start(() => router.refresh());
  };

  if (wrong) {
    return (
      <div className="flex flex-col gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-text-primary text-base font-bold">{words.wrongLabel}</span>
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={4}
            maxLength={2000}
            disabled={busy}
            className="border-grey-200 bg-background-paper text-text-primary rounded-lg border p-3 text-base"
          />
        </label>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => void answer("contested")}
            disabled={busy || note.trim().length < 3}
            className="inline-flex h-12 items-center justify-center rounded-lg px-5 text-base font-bold text-white"
            style={{ backgroundColor: accent, opacity: busy || note.trim().length < 3 ? 0.6 : 1 }}
          >
            {words.wrongSend}
          </button>
          <button
            type="button"
            onClick={() => setWrong(false)}
            disabled={busy}
            className="text-text-primary-dark h-12 rounded-lg px-3 text-base font-semibold underline underline-offset-4"
          >
            {words.cancel}
          </button>
        </div>
        <Said said={said} />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={() => void answer("confirmed")}
          disabled={busy}
          className="inline-flex h-12 items-center justify-center rounded-lg px-5 text-base font-bold text-white"
          style={{ backgroundColor: accent, opacity: busy ? 0.6 : 1 }}
        >
          {words.right}
        </button>
        <button
          type="button"
          onClick={() => setWrong(true)}
          disabled={busy}
          className="text-text-primary-dark border-grey-200 inline-flex h-12 items-center justify-center rounded-lg border px-4 text-base font-semibold"
        >
          {words.wrong}
        </button>
      </div>
      <Said said={said} />
    </div>
  );
}

export interface QuestionWords {
  send: string;
  sending: string;
  failed: string;
  errors: Record<string, string>;
}

/** One question about what the account lacks, the first still open, answered in the client's own words (CA-032). */
export function AnswerQuestion({
  token,
  accent,
  question,
  place,
  words,
}: {
  token: string;
  accent: string;
  question: { id: string; question: string };
  place: string;
  words: QuestionWords;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);
  const [, start] = useTransition();

  const send = async () => {
    setBusy(true);
    setSaid(null);
    const done = await answerQuestionAction(token, { question: question.id, text }).catch(() => null);
    setBusy(false);
    if (!done) return setSaid({ text: words.failed, error: true });
    if (!done.ok) return setSaid({ text: words.errors[done.code] ?? words.failed, error: true });
    setText("");
    start(() => router.refresh());
  };

  return (
    <div className="flex flex-col gap-3">
      <span className="text-text-muted text-sm">{place}</span>
      <label className="flex flex-col gap-1.5">
        <span className="text-text-primary text-base font-bold">{question.question}</span>
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={3}
          maxLength={4000}
          disabled={busy}
          className="border-grey-200 bg-background-paper text-text-primary rounded-lg border p-3 text-base"
        />
      </label>
      <button
        type="button"
        onClick={() => void send()}
        disabled={busy || text.trim().length === 0}
        className="inline-flex h-12 items-center justify-center self-start rounded-lg px-5 text-base font-bold text-white"
        style={{ backgroundColor: accent, opacity: busy || text.trim().length === 0 ? 0.6 : 1 }}
      >
        {busy ? words.sending : words.send}
      </button>
      <Said said={said} />
    </div>
  );
}
