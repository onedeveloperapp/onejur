"use client";

// Sending one document the case asks (parity CA-071): the client picks a photo or a PDF, a photo is made smaller on
// the phone, the bytes go to the reserved address and the page says it arrived. A document that is not essential may
// be answered "Não tenho". The page then reads again and, while the firm's check runs, follows it (Follow).
import { putSigned } from "@onejur/storage/put";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { smaller } from "../../../../ui/smaller.ts";
import { finishUploadAction, notHaveAction, startUploadAction } from "./actions.ts";

export interface SendWords {
  send: string;
  sendOther: string;
  notHave: string;
  sending: string;
  sent: string;
  failed: string;
  /** Words of a refusal, by code. */
  errors: Record<string, string>;
}

const ACCEPT = "image/*,application/pdf";

export function SendDocument({
  token,
  need,
  again,
  optional,
  accent,
  words,
}: {
  token: string;
  need: string;
  /** A file was sent already (refused): the button says to send another. */
  again: boolean;
  optional: boolean;
  accent: string;
  words: SendWords;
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
      const started = await startUploadAction(token, {
        need,
        name: name.slice(0, 200) || "documento",
        mime,
        bytes: body.size,
      });
      if (!started.ok) return fail(started.code);
      const put = await putSigned(started.data.uploadUrl, body, mime);
      if (!put.ok) return fail("failed");
      const done = await finishUploadAction(token, started.data.fileId);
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

  const notHave = () => {
    setBusy(true);
    setSaid(null);
    start(async () => {
      const done = await notHaveAction(token, need);
      setBusy(false);
      if (!done.ok) return fail(done.code);
      router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <label
          className="inline-flex h-12 cursor-pointer items-center justify-center rounded-lg px-5 text-base font-bold text-white"
          style={{ backgroundColor: accent, opacity: busy ? 0.6 : 1 }}
        >
          {busy ? words.sending : again ? words.sendOther : words.send}
          <input
            ref={input}
            type="file"
            accept={ACCEPT}
            className="sr-only"
            disabled={busy}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              if (file) void send(file);
            }}
          />
        </label>
        {optional ? (
          <button
            type="button"
            onClick={notHave}
            disabled={busy}
            className="text-text-primary-dark h-12 rounded-lg px-3 text-base font-semibold underline underline-offset-4"
          >
            {words.notHave}
          </button>
        ) : null}
      </div>
      {said ? (
        <p role="status" className="text-text-primary m-0 flex items-center gap-2 text-sm">
          <span aria-hidden className={`size-2 shrink-0 rounded-full ${said.error ? "bg-error" : "bg-success"}`} />
          {said.text}
        </p>
      ) : null}
    </div>
  );
}
