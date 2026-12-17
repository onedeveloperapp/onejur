"use client";

// A person of the firm sends a document the case asks of its client, one they already have in hand (the user,
// 2026-12-17): a photo or a PDF, a photo made smaller first, the bytes to the reserved address, and OneJur checks it as
// it checks the client's own. What came of it is said in its own line; the page then reads again.
import { putSigned } from "@onejur/storage/put";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { smaller } from "../../../../../ui/smaller.ts";
import { finishCaseUploadAction, startCaseUploadAction } from "./actions.ts";

export interface SendForClientWords {
  send: string;
  sendOther: string;
  sending: string;
  sent: string;
  failed: string;
  errors: Record<string, string>;
}

const ACCEPT = "image/*,application/pdf";

export function SendForClient({
  caseId,
  need,
  again,
  label,
  words,
}: {
  caseId: string;
  need: string;
  /** A document was sent already and refused: the button says to send another. */
  again: boolean;
  /** What the button sends, for who hears the page ("Enviar Documento de identidade"). */
  label: string;
  words: SendForClientWords;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ text: string; error: boolean } | null>(null);
  const [, start] = useTransition();

  const fail = (code: string) => setSaid({ text: words.errors[code] ?? words.failed, error: true });

  const send = async (file: File) => {
    setBusy(true);
    setSaid(null);
    try {
      const body = await smaller(file);
      const mime = body.type || file.type || "application/octet-stream";
      const name = body === file ? file.name : file.name.replace(/\.[^.]+$/u, "") + ".jpg";
      const started = await startCaseUploadAction(caseId, {
        need,
        name: name.slice(0, 200) || "documento",
        mime,
        bytes: body.size,
      });
      if (!started.ok) return fail(started.code);
      const put = await putSigned(started.data.uploadUrl, body, mime);
      if (!put.ok) return fail("failed");
      const done = await finishCaseUploadAction(caseId, started.data.fileId);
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
        className={`border-grey-200 bg-background-paper text-text-primary hover:bg-grey-25 focus-within:ring-primary inline-flex h-10 w-fit cursor-pointer items-center rounded-md border px-4 text-sm font-semibold focus-within:ring-2 ${busy ? "opacity-60" : ""}`}
      >
        <span aria-hidden>{busy ? words.sending : again ? words.sendOther : words.send}</span>
        <input
          ref={input}
          type="file"
          accept={ACCEPT}
          className="sr-only"
          aria-label={label}
          disabled={busy}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            if (file) void send(file);
          }}
        />
      </label>
      {said ? (
        <p role="status" className="text-text-primary m-0 flex items-center gap-2 text-sm">
          <span aria-hidden className={`size-2 shrink-0 rounded-full ${said.error ? "bg-error" : "bg-success"}`} />
          {said.text}
        </p>
      ) : null}
    </div>
  );
}
