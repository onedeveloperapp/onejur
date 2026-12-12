"use client";

// A ready answer kept or changed (parity AT-056): its shortcut and its text; what is typed stays when the database
// refuses (a shortcut the firm already has).
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { Field } from "../../../../../ui/field.tsx";
import { TextAreaField } from "../../../../../ui/text-area-field.tsx";
import { saveQuickReplyAction } from "./actions.ts";

export interface ReplyWords {
  open: string;
  shortcut: string;
  shortcutHint: string;
  body: string;
  save: string;
  saving: string;
  cancel: string;
  failed: string;
  errors: Record<string, string>;
}

export function ReplyForm({
  reply,
  words,
}: {
  reply: { id: string; shortcut: string; body: string } | null;
  words: ReplyWords;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [shortcut, setShortcut] = useState(reply?.shortcut ?? "");
  const [body, setBody] = useState(reply?.body ?? "");
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();

  const save = async () => {
    setBusy(true);
    setSaid(null);
    const done = await saveQuickReplyAction(reply?.id ?? null, shortcut, body).catch(() => null);
    setBusy(false);
    if (!done) return setSaid(words.failed);
    if (!done.ok) return setSaid(words.errors[done.code] ?? words.failed);
    setOpen(false);
    if (!reply) {
      setShortcut("");
      setBody("");
    }
    start(() => router.refresh());
  };

  if (open === false) {
    return (
      <Button size="sm" variant={reply ? "text" : "outline"} onClick={() => setOpen(true)}>
        {words.open}
      </Button>
    );
  }
  return (
    <div className="flex w-full flex-col gap-3">
      <Field
        name={`atalho-${reply?.id ?? "novo"}`}
        label={words.shortcut}
        hint={words.shortcutHint}
        value={shortcut}
        maxLength={30}
        onChange={(event) => setShortcut(event.target.value)}
      />
      <TextAreaField
        name={`texto-${reply?.id ?? "novo"}`}
        label={words.body}
        value={body}
        rows={3}
        maxLength={4096}
        onChange={(event) => setBody(event.target.value)}
      />
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => void save()} disabled={busy || shortcut.trim() === "" || body.trim() === ""}>
          {busy ? words.saving : words.save}
        </Button>
        <Button variant="text" onClick={() => setOpen(false)} disabled={busy}>
          {words.cancel}
        </Button>
      </div>
      {said ? (
        <p role="status" className="text-text-primary m-0 text-sm">
          {said}
        </p>
      ) : null}
    </div>
  );
}
