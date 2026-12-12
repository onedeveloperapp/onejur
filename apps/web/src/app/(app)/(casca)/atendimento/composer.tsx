"use client";

// Writing in a conversation (parity AT-013, AT-020): what is typed stays when the database refuses (the window that
// closed, a number disconnected); sending takes the conversation from OneJur. "Assumir" and "Devolver" say who answers.
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Button } from "../../../../ui/button.tsx";
import { holdAction, sendMessageAction } from "./actions.ts";

export interface ComposerWords {
  write: string;
  send: string;
  sending: string;
  take: string;
  giveBack: string;
  failed: string;
  errors: Record<string, string>;
}

export function Composer({
  conversation,
  canWrite,
  holder,
  heldByMe,
  draft,
  unread = 0,
  words,
}: {
  /** What the person had not read: opening the conversation reads it. */
  unread?: number;
  conversation: string;
  /** OneJur's answer that waits for "Enviar": the field opens with it, for the person to send or change. */
  draft?: string | null;
  canWrite: boolean;
  holder: "onejur" | "person" | "phone";
  heldByMe: boolean;
  words: ComposerWords;
}) {
  const router = useRouter();
  const [text, setText] = useState(draft ?? "");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();

  // Opening a conversation with what was not read marks it read, once.
  useEffect(() => {
    if (unread > 0) void holdAction(conversation, "read").then(() => router.refresh());
  }, [conversation, unread, router]);

  const send = async () => {
    setBusy(true);
    setSaid(null);
    const done = await sendMessageAction(conversation, text).catch(() => null);
    setBusy(false);
    if (!done) return setSaid(words.failed);
    if (!done.ok) return setSaid(words.errors[done.code] ?? words.failed);
    setText("");
    start(() => router.refresh());
  };

  const hold = async (how: "take" | "give_back") => {
    setBusy(true);
    setSaid(null);
    const done = await holdAction(conversation, how).catch(() => null);
    setBusy(false);
    if (!done || !done.ok) return setSaid(done && !done.ok ? (words.errors[done.code] ?? words.failed) : words.failed);
    start(() => router.refresh());
  };

  return (
    <div className="border-grey-100 flex flex-col gap-2 border-t pt-3">
      {canWrite ? (
        <div className="flex items-end gap-2">
          <label className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="sr-only">{words.write}</span>
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              rows={2}
              maxLength={4096}
              placeholder={words.write}
              disabled={busy}
              className="border-grey-200 bg-background-paper text-text-primary rounded-md border p-2.5 text-sm"
            />
          </label>
          <Button onClick={() => void send()} disabled={busy || text.trim().length === 0}>
            {busy ? words.sending : words.send}
          </Button>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        {holder === "onejur" ? (
          <Button size="sm" variant="outline" onClick={() => void hold("take")} disabled={busy}>
            {words.take}
          </Button>
        ) : heldByMe || holder === "phone" ? (
          <Button size="sm" variant="text" onClick={() => void hold("give_back")} disabled={busy}>
            {words.giveBack}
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
