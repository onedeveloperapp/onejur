"use client";

// A person of the firm acts on the client's account (parity CA-030, CA-031, CA-032): writes what the client told them
// or sends the client's audio, which OneJur transcribes, and decides the order of the facts that waits for them:
// approved as it came, returned with what to change (OneJur writes it again), or refused with why. What is typed stays
// when the database refuses.
import { putSigned } from "@onejur/storage/put";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { ConfirmButton } from "../../../../../ui/acts-menu.tsx";
import { AUDIO_ACCEPT, audioType } from "../../../../../ui/audio-type.ts";
import { Button } from "../../../../../ui/button.tsx";
import { TextAreaField } from "../../../../../ui/text-area-field.tsx";
import {
  answerForClientAction,
  decideOrderAction,
  finishAccountAudioAction,
  goOnWithoutAnswersAction,
  startAccountAudioAction,
  writeAccountAction,
} from "./actions.ts";

export interface AccountWords {
  open: string;
  label: string;
  hint: string;
  send: string;
  audio: string;
  saving: string;
  sent: string;
  audioSent: string;
  short: string;
  cancel: string;
  failed: string;
  errors: Record<string, string>;
}

export interface OrderDecisionWords {
  approve: string;
  ret: string;
  reject: string;
  retLabel: string;
  rejectLabel: string;
  confirmRet: string;
  confirmReject: string;
  cancel: string;
  saving: string;
  failed: string;
  errors: Record<string, string>;
}

function Said({ said }: { said: { text: string; error: boolean } | null }) {
  if (!said) return null;
  return (
    <p role="status" className="text-text-primary flex items-center gap-2 text-sm">
      <span aria-hidden className={`size-2 shrink-0 rounded-full ${said.error ? "bg-error" : "bg-success"}`} />
      {said.text}
    </p>
  );
}

export function AccountActions({ caseId, words }: { caseId: string; words: AccountWords }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);
  const [, start] = useTransition();
  const fail = (code: string) => setSaid({ text: words.errors[code] ?? words.failed, error: true });

  const write = async () => {
    if (text.trim().length < 20) return setSaid({ text: words.short, error: true });
    setBusy(true);
    setSaid(null);
    const done = await writeAccountAction(caseId, text).catch(() => null);
    setBusy(false);
    if (!done) return fail("failed");
    if (!done.ok) return fail(done.code);
    setText("");
    setOpen(false);
    setSaid({ text: words.sent, error: false });
    start(() => router.refresh());
  };

  const sendAudio = async (file: File) => {
    setBusy(true);
    setSaid(null);
    try {
      const mime = audioType(file.name, file.type);
      const started = await startAccountAudioAction(caseId, {
        name: file.name.slice(0, 200) || "relato",
        mime,
        bytes: file.size,
      });
      if (!started.ok) return fail(started.code);
      const put = await putSigned(started.data.uploadUrl, file, mime);
      if (!put.ok) return fail("failed");
      const done = await finishAccountAudioAction(caseId, started.data.fileId);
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

  return (
    <div className="flex flex-col gap-3">
      {open ? (
        <div className="flex flex-col gap-3">
          <TextAreaField
            name="relato"
            label={words.label}
            hint={words.hint}
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={6}
            maxLength={30000}
            disabled={busy}
          />
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => void write()} disabled={busy}>
              {busy ? words.saving : words.send}
            </Button>
            <Button variant="text" onClick={() => setOpen(false)} disabled={busy}>
              {words.cancel}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-3">
          <Button variant="outline" size="sm" onClick={() => setOpen(true)} disabled={busy}>
            {words.open}
          </Button>
          <label className="border-grey-200 bg-background-paper text-text-primary hover:bg-grey-25 inline-flex h-10 cursor-pointer items-center rounded-md border px-4 text-sm font-semibold">
            {busy ? words.saving : words.audio}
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
      )}
      <Said said={said} />
    </div>
  );
}

export function OrderDecision({ caseId, words }: { caseId: string; words: OrderDecisionWords }) {
  const router = useRouter();
  const [step, setStep] = useState<"none" | "returned" | "rejected">("none");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);
  const [, start] = useTransition();

  const decide = async (verdict: "approved" | "returned" | "rejected") => {
    setBusy(true);
    setSaid(null);
    const done = await decideOrderAction(caseId, verdict, verdict === "approved" ? "" : note).catch(() => null);
    setBusy(false);
    if (!done) return setSaid({ text: words.failed, error: true });
    if (!done.ok) return setSaid({ text: words.errors[done.code] ?? words.failed, error: true });
    setStep("none");
    setNote("");
    start(() => router.refresh());
  };

  if (step !== "none") {
    return (
      <div className="flex flex-col gap-3">
        <TextAreaField
          name="nota"
          label={step === "returned" ? words.retLabel : words.rejectLabel}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          rows={3}
          maxLength={2000}
          disabled={busy}
        />
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => void decide(step)} disabled={busy || note.trim().length < 3}>
            {busy ? words.saving : step === "returned" ? words.confirmRet : words.confirmReject}
          </Button>
          <Button variant="text" onClick={() => setStep("none")} disabled={busy}>
            {words.cancel}
          </Button>
        </div>
        <Said said={said} />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-3">
        <Button size="sm" onClick={() => void decide("approved")} disabled={busy}>
          {busy ? words.saving : words.approve}
        </Button>
        <Button size="sm" variant="outline" onClick={() => setStep("returned")} disabled={busy}>
          {words.ret}
        </Button>
        <Button size="sm" variant="text" onClick={() => setStep("rejected")} disabled={busy}>
          {words.reject}
        </Button>
      </div>
      <Said said={said} />
    </div>
  );
}

export interface AnswerForWords {
  open: string;
  label: string;
  send: string;
  cancel: string;
  saving: string;
  failed: string;
  errors: Record<string, string>;
}

/** A person of the firm answers for the client a question the client was asked, as the client told them (CA-032). */
export function AnswerFor({ caseId, question, words }: { caseId: string; question: string; words: AnswerForWords }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);
  const [, start] = useTransition();

  const send = async () => {
    setBusy(true);
    setSaid(null);
    const done = await answerForClientAction(caseId, question, text).catch(() => null);
    setBusy(false);
    if (!done) return setSaid({ text: words.failed, error: true });
    if (!done.ok) return setSaid({ text: words.errors[done.code] ?? words.failed, error: true });
    setOpen(false);
    setText("");
    start(() => router.refresh());
  };

  if (open === false) {
    return (
      <Button size="sm" variant="text" className="self-start px-0" onClick={() => setOpen(true)}>
        {words.open}
      </Button>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <TextAreaField
        name={`resposta-${question}`}
        label={words.label}
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={2}
        maxLength={4000}
        disabled={busy}
      />
      <div className="flex flex-wrap gap-3">
        <Button size="sm" onClick={() => void send()} disabled={busy || text.trim().length === 0}>
          {busy ? words.saving : words.send}
        </Button>
        <Button size="sm" variant="text" onClick={() => setOpen(false)} disabled={busy}>
          {words.cancel}
        </Button>
      </div>
      <Said said={said} />
    </div>
  );
}

/**
 * A sócio or an advogado goes on without the answers (CA-032), confirmed with what it costs (the review of
 * 2026-12-17, caso-19); the card shows it only to them, and then says who went on and when.
 */
export function GoOn({
  caseId,
  words,
}: {
  caseId: string;
  words: {
    label: string;
    title: string;
    line: string;
    back: string;
    saving: string;
    failed: string;
    errors: Record<string, string>;
  };
}) {
  const router = useRouter();
  return (
    <span className="self-start">
      <ConfirmButton
        variant="outline"
        act={{
          key: `seguir-${caseId}`,
          label: words.label,
          title: words.title,
          line: words.line,
          confirm: words.label,
          run: async () => {
            const done = await goOnWithoutAnswersAction(caseId).catch(() => null);
            if (!done) return { code: "failed" };
            if (!done.ok) return { code: done.code };
            router.refresh();
            return { code: null };
          },
        }}
        words={{
          back: words.back,
          confirm: words.label,
          save: words.label,
          working: words.saving,
          failed: words.failed,
          errors: words.errors,
        }}
      />
    </span>
  );
}
