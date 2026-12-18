"use client";

// A lawyer attaches the proofs and documents of a lawsuit (the user, 2026-12-17: the petition came ready with its
// proofs, and each one sent took the petition's place): one or several PDFs or photos at once, each reserved, sent
// straight to storage and kept as the lawsuit's, in the order chosen. The filing package takes them after the client's
// documents. What came of it is said in its own line; the page then reads again.
import { putSigned } from "@onejur/storage/put";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { finishAttachmentAction, startAttachmentAction } from "./actions.ts";

export interface AttachWords {
  attach: string;
  label: string;
  /** "Enviando {done} de {total}". */
  sending: string;
  /** "{count} anexos enviados." */
  sent: string;
  sentOne: string;
  /** "{name}: {why}". */
  failedOne: string;
  failed: string;
  errors: Record<string, string>;
}

const ACCEPT = ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";

function typeOf(file: File): string {
  if (file.type) return file.type;
  if (/\.pdf$/iu.test(file.name)) return "application/pdf";
  if (/\.jpe?g$/iu.test(file.name)) return "image/jpeg";
  if (/\.png$/iu.test(file.name)) return "image/png";
  return "application/octet-stream";
}

const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/gu, (_, key: string) => String(values[key] ?? ""));

/**
 * A refusal that may pass by itself: a request that did not come back, or the database too busy to answer within the
 * web's limits (a lock waited past lock_timeout, a statement past statement_timeout, a serialization or deadlock). The
 * user, 2026-12-18: files 7 and 8 failed while the worker built the lawsuit's package, and the first "4" seemed lost.
 */
function passing(code: string): boolean {
  return code === "failed" || /^sql_(55P03|57014|40001|40P01|08)/u.test(code);
}

type Outcome<T> = { ok: true; data: T } | { ok: false; code: string };

/**
 * A call asked again, twice at most, while its refusal may pass by itself. Both calls are safe to repeat: a finish said
 * twice is the same attachment, and a reservation never used is forgotten.
 */
async function again<T>(call: () => Promise<Outcome<T>>): Promise<Outcome<T>> {
  let last: Outcome<T> = await call().catch(() => ({ ok: false, code: "failed" }));
  for (const wait of [1500, 4000]) {
    if (last.ok || !passing(last.code)) return last;
    await new Promise((resolve) => setTimeout(resolve, wait));
    last = await call().catch(() => ({ ok: false, code: "failed" }));
  }
  return last;
}

export function AttachFiles({ caseId, lawsuit, words }: { caseId: string; lawsuit: string; words: AttachWords }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const [said, setSaid] = useState<{ text: string; error: boolean }[]>([]);
  const [, start] = useTransition();

  const sendOne = async (file: File): Promise<string | null> => {
    const mime = typeOf(file);
    const started = await again(() =>
      startAttachmentAction(caseId, {
        lawsuit,
        name: file.name.slice(0, 200) || "anexo",
        mime,
        bytes: file.size,
      }),
    );
    if (!started.ok) return started.code;
    const put = await putSigned(started.data.uploadUrl, file, mime);
    if (!put.ok) return "failed";
    const fileId = started.data.fileId;
    const done = await again(() => finishAttachmentAction(caseId, lawsuit, fileId));
    return done.ok ? null : done.code;
  };

  const send = async (files: File[]) => {
    setSaid([]);
    const lines: { text: string; error: boolean }[] = [];
    let ok = 0;
    for (const [index, file] of files.entries()) {
      setBusy({ done: index + 1, total: files.length });
      const code = await sendOne(file).catch(() => "failed");
      if (code === null) ok += 1;
      else
        lines.push({
          text: fill(words.failedOne, { name: file.name, why: words.errors[code] ?? words.failed }),
          error: true,
        });
    }
    if (ok > 0) lines.unshift({ text: ok === 1 ? words.sentOne : fill(words.sent, { count: ok }), error: false });
    setSaid(lines);
    setBusy(null);
    if (input.current) input.current.value = "";
    if (ok > 0) start(() => router.refresh());
  };

  return (
    <div className="flex flex-col gap-1.5">
      <label
        className={`text-primary focus-within:ring-primary w-fit cursor-pointer rounded-md text-sm font-semibold focus-within:ring-2 ${busy ? "opacity-60" : ""}`}
      >
        <span aria-hidden>{busy ? fill(words.sending, busy) : words.attach}</span>
        <input
          ref={input}
          type="file"
          multiple
          accept={ACCEPT}
          className="sr-only"
          aria-label={words.label}
          disabled={busy !== null}
          onChange={(event) => {
            const files = Array.from(event.currentTarget.files ?? []);
            if (files.length > 0) void send(files);
          }}
        />
      </label>
      {said.map((line) => (
        <p key={line.text} role="status" className="text-text-primary m-0 flex items-center gap-2 text-sm">
          <span aria-hidden className={`size-2 shrink-0 rounded-full ${line.error ? "bg-error" : "bg-success"}`} />
          {line.text}
        </p>
      ))}
    </div>
  );
}
