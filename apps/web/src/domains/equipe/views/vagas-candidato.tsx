"use client";

// The candidate's panel's own acts (parity TR-070): correcting what OneJur marked of a criterion, with the reason; a
// comment after the talk; and moving the candidate to a column, which a person does (the board does it too). Each
// keeps what was typed when it is refused and says its outcome where the person acted.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../ui/button.tsx";
import { Field } from "../../../ui/field.tsx";
import { Notice } from "../../../ui/notice.tsx";
import { SelectField } from "../../../ui/select-field.tsx";
import { TextAreaField } from "../../../ui/text-area-field.tsx";
import { HIRING_LIMITS as L, type MarkState } from "./vagas-tipos.ts";

type Act<I> = (input: I) => Promise<{ code: string | null }>;

export interface CandidateActWords {
  correct: string;
  correctState: string;
  reason: string;
  correctSave: string;
  correctSaved: string;
  marks: Record<MarkState, string>;
  commentLabel: string;
  commentSend: string;
  commentSent: string;
  move: string;
  moveSave: string;
  moved: string;
  back: string;
  working: string;
  failed: string;
  errors: Record<string, string>;
}

function useAct(words: CandidateActWords) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);
  const run = <I,>(act: Act<I>, input: I, done: string, after?: () => void) =>
    start(async () => {
      const result = await act(input).catch(() => ({ code: "failed" }));
      if (result.code) {
        setSaid({ text: words.errors[result.code] ?? words.failed, error: true });
        return;
      }
      setSaid({ text: done, error: false });
      after?.();
      router.refresh();
    });
  return { pending, said, run };
}

function Said({ said }: { said: { text: string; error: boolean } | null }) {
  if (!said) return null;
  return said.error ? (
    <Notice tone="error">{said.text}</Notice>
  ) : (
    <p role="status" className="text-text-primary m-0 flex items-center gap-2 text-sm">
      <span aria-hidden className="bg-success size-2 shrink-0 rounded-full" />
      {said.text}
    </p>
  );
}

/** "Corrigir" a mark: what the résumé says of the criterion, with the reason. */
export function MarkCorrect({
  mark,
  state,
  correct,
  words,
}: {
  mark: string;
  state: MarkState;
  correct: Act<{ mark: string; state: MarkState; reason: string }>;
  words: CandidateActWords;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState<MarkState>(state);
  const [reason, setReason] = useState("");
  const { pending, said, run } = useAct(words);
  if (!open) {
    return (
      <div className="flex flex-col gap-1">
        <Button variant="text" size="sm" className="self-start px-0" onClick={() => setOpen(true)}>
          {words.correct}
        </Button>
        <Said said={said} />
      </div>
    );
  }
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        run(correct, { mark, state: value, reason }, words.correctSaved, () => setOpen(false));
      }}
    >
      <SelectField
        name="state"
        label={words.correctState}
        value={value}
        onChange={(event) => setValue(event.target.value as MarkState)}
        options={(["met", "unmet", "unknown"] as const).map((s) => ({ value: s, label: words.marks[s] }))}
      />
      <Field
        name="reason"
        label={words.reason}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        required
        minLength={L.reason.min}
        maxLength={L.reason.max}
        autoComplete="off"
      />
      <Said said={said} />
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={pending}>
          {pending ? words.working : words.correctSave}
        </Button>
        <Button variant="outline" size="sm" onClick={() => setOpen(false)} disabled={pending}>
          {words.back}
        </Button>
      </div>
    </form>
  );
}

/** A comment after the talk; the field clears once it is kept. */
export function CommentForm({
  candidate,
  comment,
  words,
}: {
  candidate: string;
  comment: Act<{ candidate: string; body: string }>;
  words: CandidateActWords;
}) {
  const [body, setBody] = useState("");
  const { pending, said, run } = useAct(words);
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        run(comment, { candidate, body }, words.commentSent, () => setBody(""));
      }}
    >
      <TextAreaField
        name="body"
        label={words.commentLabel}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        required
        maxLength={L.comment.max}
        rows={3}
      />
      <Said said={said} />
      <Button type="submit" size="sm" variant="outline" className="self-start" disabled={pending || !body.trim()}>
        {pending ? words.working : words.commentSend}
      </Button>
    </form>
  );
}

/** "Mover para" a column, from the panel: the same move the board makes. */
export function MoveForm({
  candidate,
  stage,
  back = false,
  stages,
  move,
  words,
}: {
  candidate: string;
  stage: string;
  /** The candidate "não seguiu": moving them to their own column brings them back. */
  back?: boolean;
  stages: readonly { value: string; label: string }[];
  move: Act<{ candidate: string; stage: string }>;
  words: CandidateActWords;
}) {
  const [value, setValue] = useState(stage);
  const { pending, said, run } = useAct(words);
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        run(move, { candidate, stage: value }, words.moved);
      }}
    >
      <SelectField
        name="stage"
        label={words.move}
        className="min-w-48 flex-1"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        options={stages}
      />
      <Button type="submit" size="sm" variant="outline" disabled={pending || (value === stage && !back)}>
        {pending ? words.working : words.moveSave}
      </Button>
      <div className="basis-full">
        <Said said={said} />
      </div>
    </form>
  );
}
