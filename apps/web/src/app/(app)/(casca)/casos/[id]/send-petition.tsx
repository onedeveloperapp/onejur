"use client";

// A lawyer sends the petition they wrote themselves, ready (the user, 2026-12-17: a case so specific that no model
// fits): a PDF or a Word document, the bytes to the reserved address, and OneJur makes it the petition's PDF, which the
// filing package takes as it takes OneJur's own. What came of it is said in its own line; the page then reads again.
// A file that would take the place of a petition the lawsuit has is asked first: one file is the petition, and the
// proofs and documents go in the lawsuit's attachments (the user, 2026-12-17: five proofs sent here, one after the
// other, each took the place of the petition).
import { putSigned } from "@onejur/storage/put";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { finishPieceSendAction, startPieceSendAction } from "./actions.ts";

export interface SendPetitionWords {
  send: string;
  sendOther: string;
  label: string;
  sending: string;
  sent: string;
  failed: string;
  /** "{name} passa a ser a petição do processo..." asked before a file takes the place of the petition it has. */
  replace: string;
  replaceYes: string;
  replaceNo: string;
  errors: Record<string, string>;
}

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const ACCEPT = `.pdf,.docx,application/pdf,${DOCX}`;

/** The type the browser did not say, from the file's name: a Word document is often sent with none. */
function typeOf(file: File): string {
  if (file.type) return file.type;
  if (/\.pdf$/iu.test(file.name)) return "application/pdf";
  if (/\.docx$/iu.test(file.name)) return DOCX;
  return "application/octet-stream";
}

export function SendPetition({
  caseId,
  lawsuit,
  again,
  quiet,
  replaces,
  words,
}: {
  caseId: string;
  lawsuit: string;
  /** A petition was sent already: the button says to send another file. */
  again: boolean;
  /** Beside the piece's own work, a text action; where nothing else asks, an outlined button. */
  quiet: boolean;
  /** The lawsuit has a petition this file would take the place of: asked first. */
  replaces: boolean;
  words: SendPetitionWords;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);
  const [pending, setPending] = useState<File | null>(null);
  const [, start] = useTransition();

  const fail = (code: string) => setSaid({ text: words.errors[code] ?? words.failed, error: true });

  const send = async (file: File) => {
    setBusy(true);
    setSaid(null);
    try {
      const mime = typeOf(file);
      const started = await startPieceSendAction(caseId, {
        lawsuit,
        name: file.name.slice(0, 200) || "peticao",
        mime,
        bytes: file.size,
      });
      if (!started.ok) return fail(started.code);
      const put = await putSigned(started.data.uploadUrl, file, mime);
      if (!put.ok) return fail("failed");
      const done = await finishPieceSendAction(caseId, lawsuit, started.data.fileId);
      if (!done.ok) return fail(done.code);
      setSaid({ text: words.sent, error: false });
      start(() => router.refresh());
    } catch {
      fail("failed");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  return (
    <div className="flex flex-col gap-1.5">
      <label
        className={
          quiet
            ? `text-primary focus-within:ring-primary w-fit cursor-pointer rounded-md text-sm font-semibold focus-within:ring-2 ${busy ? "opacity-60" : ""}`
            : `border-grey-200 bg-background-paper text-text-primary hover:bg-grey-25 focus-within:ring-primary inline-flex h-10 w-fit cursor-pointer items-center rounded-md border px-4 text-sm font-semibold focus-within:ring-2 ${busy ? "opacity-60" : ""}`
        }
      >
        <span aria-hidden>{busy ? words.sending : again ? words.sendOther : words.send}</span>
        <input
          ref={input}
          type="file"
          accept={ACCEPT}
          className="sr-only"
          aria-label={words.label}
          disabled={busy}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            if (!file) return;
            if (replaces) {
              setSaid(null);
              setPending(file);
            } else void send(file);
          }}
        />
      </label>
      {pending ? (
        <div className="flex flex-col gap-2">
          <p role="status" className="text-text-primary m-0 text-sm">
            {words.replace.replace("{name}", pending.name)}
          </p>
          <span className="flex flex-wrap items-center gap-3">
            <Button
              size="sm"
              onClick={() => {
                const file = pending;
                setPending(null);
                void send(file);
              }}
            >
              {words.replaceYes}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setPending(null);
                if (input.current) input.current.value = "";
              }}
            >
              {words.replaceNo}
            </Button>
          </span>
        </div>
      ) : null}
      {said ? (
        <p role="status" className="text-text-primary m-0 flex items-center gap-2 text-sm">
          <span aria-hidden className={`size-2 shrink-0 rounded-full ${said.error ? "bg-error" : "bg-success"}`} />
          {said.text}
        </p>
      ) : null}
    </div>
  );
}
