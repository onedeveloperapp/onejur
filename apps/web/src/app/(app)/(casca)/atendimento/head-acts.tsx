"use client";

// What acts on the whole conversation, at its head (parity AT-020; the review of 2026-12-17, atendimento-20): "Assumir a
// conversa" while OneJur has it, "Devolver ao OneJur" for who has it, and "Passar para" a colleague with a note, the
// outcome said in place. "Assumir" also sits on the line of the team's wait, beside what it answers (TakeButton).
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { Button } from "../../../../ui/button.tsx";
import { holdAction, passAction } from "./actions.ts";

export interface HeadActsWords {
  take: string;
  giveBack: string;
  pass: string;
  passTo: string;
  passChoose: string;
  passNote: string;
  passSend: string;
  /** "A conversa está com {name} agora." */
  passed: string;
  failed: string;
  errors: Record<string, string>;
}

/** "Assumir a conversa", beside the line of the team's wait or at the head. */
export function TakeButton({
  conversation,
  words,
  variant = "outline",
}: {
  conversation: string;
  words: Pick<HeadActsWords, "take" | "failed" | "errors">;
  variant?: "outline" | "primary";
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [, start] = useTransition();
  const take = async () => {
    setBusy(true);
    setSaid(null);
    const done = await holdAction(conversation, "take").catch(() => null);
    setBusy(false);
    if (!done || !done.ok) return setSaid(done && !done.ok ? (words.errors[done.code] ?? words.failed) : words.failed);
    start(() => router.refresh());
  };
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Button size="sm" variant={variant} onClick={() => void take()} disabled={busy}>
        {words.take}
      </Button>
      {said ? (
        <span role="status" className="text-text-primary text-sm">
          {said}
        </span>
      ) : null}
    </span>
  );
}

export function HeadActs({
  conversation,
  holder,
  heldByMe,
  takeBeside = false,
  people,
  words,
}: {
  conversation: string;
  holder: "onejur" | "person" | "phone";
  heldByMe: boolean;
  /** "Assumir" already sits on the line of the team's wait, under the head: the head does not repeat it. */
  takeBeside?: boolean;
  people: { id: string; name: string }[];
  words: HeadActsWords;
}) {
  const router = useRouter();
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [passing, setPassing] = useState(false);
  const [passTo, setPassTo] = useState("");
  const [passNote, setPassNote] = useState("");
  const [, start] = useTransition();
  const canPass = (holder === "onejur" || heldByMe || holder === "phone") && people.length > 0;

  const giveBack = async () => {
    setBusy(true);
    setSaid(null);
    const done = await holdAction(conversation, "give_back").catch(() => null);
    setBusy(false);
    if (!done || !done.ok) return setSaid(done && !done.ok ? (words.errors[done.code] ?? words.failed) : words.failed);
    start(() => router.refresh());
  };

  const pass = async () => {
    if (!passTo) return setSaid(words.passChoose);
    setBusy(true);
    setSaid(null);
    const done = await passAction(conversation, passTo, passNote.trim()).catch(() => null);
    setBusy(false);
    if (!done || !done.ok) return setSaid(done && !done.ok ? (words.errors[done.code] ?? words.failed) : words.failed);
    const name = people.find((p) => p.id === passTo)?.name ?? "";
    setPassing(false);
    setPassNote("");
    setPassTo("");
    setSaid(words.passed.replace("{name}", name));
    start(() => router.refresh());
  };

  return (
    <div className="flex w-full flex-col gap-2">
      <span className="flex flex-wrap items-center gap-2">
        {holder === "onejur" ? (
          takeBeside ? null : (
            <TakeButton conversation={conversation} words={words} />
          )
        ) : heldByMe || holder === "phone" ? (
          <Button size="sm" variant="outline" onClick={() => void giveBack()} disabled={busy}>
            {words.giveBack}
          </Button>
        ) : null}
        {canPass ? (
          <Button size="sm" variant="text" aria-expanded={passing} onClick={() => setPassing(!passing)} disabled={busy}>
            {words.pass}
          </Button>
        ) : null}
        {said ? (
          <span role="status" className="text-text-primary text-sm">
            {said}
          </span>
        ) : null}
      </span>
      {passing ? (
        <div className="border-grey-100 flex flex-col gap-2 rounded-lg border p-3">
          <label htmlFor={`${id}-para`} className="text-text-primary text-sm font-semibold">
            {words.passTo}
          </label>
          <select
            id={`${id}-para`}
            value={passTo}
            onChange={(e) => setPassTo(e.target.value)}
            className="border-grey-200 bg-background-paper h-11 rounded-md border px-3 text-base font-normal"
          >
            <option value="">{words.passChoose}</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <label htmlFor={`${id}-nota`} className="text-text-primary text-sm font-semibold">
            {words.passNote}
          </label>
          <textarea
            id={`${id}-nota`}
            value={passNote}
            onChange={(e) => setPassNote(e.target.value)}
            maxLength={1000}
            rows={2}
            className="border-grey-200 bg-background-paper rounded-md border px-3 py-2 text-base font-normal"
          />
          <span>
            <Button size="sm" onClick={() => void pass()} disabled={busy}>
              {words.passSend}
            </Button>
          </span>
        </div>
      ) : null}
    </div>
  );
}
