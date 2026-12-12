"use client";

// A firm's own text of one of the assistant's messages (parity AT-026): written over the platform's example and saved
// as a new version, or taken back to the platform's. What is typed stays when the database refuses; the outcome is said
// where the person acted.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { TextAreaField } from "../../../../../ui/text-area-field.tsx";
import { saveFirmMessageAction } from "./actions.ts";

type Words = Record<string, string>;

export function FirmWords({
  messageKey,
  current,
  example,
  maxLength,
  hint,
  words,
  errors,
}: {
  messageKey: string;
  current: string | null;
  /** The platform's text, with its values in braces: where the firm's own text starts from. */
  example: string;
  maxLength: number;
  hint: string;
  words: Words;
  errors: Words;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(current !== null);
  const [body, setBody] = useState(current ?? example);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const save = async (text: string) => {
    setBusy(true);
    setSaid(null);
    const done = await saveFirmMessageAction(messageKey, text).catch(() => null);
    setBusy(false);
    if (!done || !done.ok) return setSaid(done && !done.ok ? (errors[done.code] ?? words.failed!) : words.failed!);
    if (text === "") {
      setBody(example);
      setOpen(false);
    }
    setSaid(text === "" ? words.backed! : words.saved!);
    start(() => router.refresh());
  };
  if (open === false) {
    return (
      <div className="flex flex-col gap-2">
        <Button variant="outline" className="self-start" onClick={() => setOpen(true)}>
          {words.write}
        </Button>
        {said ? (
          <p role="status" className="text-text-primary m-0 text-sm">
            {said}
          </p>
        ) : null}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <TextAreaField
        name={`mensagem-${messageKey}`}
        label={words.label!}
        hint={hint}
        value={body}
        rows={3}
        maxLength={maxLength}
        onChange={(event) => setBody(event.target.value)}
      />
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void save(body)} disabled={busy || body.trim().length < 2}>
          {words.save}
        </Button>
        {current ? (
          <Button variant="text" onClick={() => void save("")} disabled={busy}>
            {words.back}
          </Button>
        ) : (
          <Button variant="text" onClick={() => setOpen(false)} disabled={busy}>
            {words.cancel}
          </Button>
        )}
      </div>
      {said ? (
        <p role="status" className="text-text-primary m-0 text-sm">
          {said}
        </p>
      ) : null}
    </div>
  );
}
