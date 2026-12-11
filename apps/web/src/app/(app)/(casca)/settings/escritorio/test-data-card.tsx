"use client";

// "Dados de teste" (parity ID-046, OP-043; D44): only in a firm the operator marked as a test firm, its last card.
// It says how much of the firm's work a test would erase and what stays; who decides for the firm erases it in a
// dialog, the word "apagar" typed, and the card says how much went. Everyone else reads the card with no button.
import { TrashIcon } from "@phosphor-icons/react/ssr";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { Dialog } from "../../../../../ui/dialog.tsx";
import { Field } from "../../../../../ui/field.tsx";
import { Notice } from "../../../../../ui/notice.tsx";
import { clearTestDataAction } from "./actions.ts";

export interface TestDataWords {
  title: string;
  hint: string;
  /** What a test would erase now, already counted; null when there is nothing. */
  counted: string | null;
  nothing: string;
  keeps: string;
  only: string;
  erase: string;
  dialogTitle: string;
  dialogLine: string;
  word: string;
  wordHint: string;
  back: string;
  erasing: string;
  /** What went, with {count}. */
  erased: string;
  failed: string;
  errors: Record<string, string>;
}

export function TestDataCard({ decides, total, words }: { decides: boolean; total: number; words: TestDataWords }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [word, setWord] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);
  const [pending, start] = useTransition();

  const erase = () =>
    start(async () => {
      const answer = await clearTestDataAction(word).catch(() => ({ code: "failed", count: 0 }));
      if (answer.code) {
        setError(words.errors[answer.code] ?? words.failed);
        return;
      }
      setOpen(false);
      setWord("");
      setDone(answer.count);
      router.refresh();
    });

  return (
    <Card>
      <CardTitle icon={<TrashIcon size={22} aria-hidden />} hint={words.hint}>
        {words.title}
      </CardTitle>
      {done !== null ? <Notice tone="success">{words.erased.replace("{count}", String(done))}</Notice> : null}
      <p className="text-text-primary text-sm">{words.counted ?? words.nothing}</p>
      <p className="text-text-secondary-dark text-sm">{words.keeps}</p>
      {decides ? (
        <Button variant="outline" className="self-start" disabled={total === 0} onClick={() => setOpen(true)}>
          {words.erase}
        </Button>
      ) : (
        <p className="text-text-muted text-sm">{words.only}</p>
      )}
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={words.dialogTitle}
        footer={
          <>
            <Button variant="outline" disabled={pending} onClick={() => setOpen(false)}>
              {words.back}
            </Button>
            <Button disabled={pending || word.trim().toLowerCase() !== "apagar"} onClick={erase}>
              {pending ? words.erasing : words.erase}
            </Button>
          </>
        }
      >
        <p className="text-text-secondary-dark text-sm">{words.dialogLine}</p>
        <Field
          name="word"
          label={words.word}
          hint={words.wordHint}
          autoComplete="off"
          value={word}
          onChange={(event) => {
            setWord(event.target.value);
            setError(null);
          }}
          error={error}
        />
      </Dialog>
    </Card>
  );
}
