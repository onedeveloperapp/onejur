"use client";

// Applying to a vacancy by its public link (parity TR-068): the name, the e-mail, the WhatsApp and the résumé (a PDF or a
// Word document), and the agreement to the talent bank, unticked, whose very words are sent and kept with it. Nothing a
// selection may not ask is asked. The résumé goes straight to its reserved address; once sent, the page stays sent on
// this device and says what comes next. What was typed stays when the sending is refused.
import { formatMobileBrInput } from "@onejur/fields";
import { putSigned } from "@onejur/storage/put";
import { useRef, useState, useSyncExternalStore } from "react";
import { HIRING_LIMITS as L, RESUME_ACCEPT } from "../../../../domains/equipe/client.candidatura.ts";
import { applyAction, startApplicationAction } from "./actions.ts";

export interface ApplyWords {
  form: string;
  name: string;
  email: string;
  phone: string;
  resume: string;
  resumeHint: string;
  resumeChoose: string;
  /** "Arquivo: {name}" */
  resumeChosen: string;
  bank: string;
  privacy: string;
  send: string;
  sending: string;
  sentTitle: string;
  sent: string;
  sentBank: string;
  failed: string;
  errors: Record<string, string>;
}

const FIELD = "bg-background-paper text-text-primary border-grey-200 h-12 rounded-lg border px-3 text-base";
const LABEL = "text-text-primary text-sm font-semibold";

/** Where this device keeps that it applied, so the page stays sent: the token's own key, nothing of the person. */
const sentKey = (token: string) => `vaga:${token}:enviada`;

export function ApplyForm({ token, accent, words }: { token: string; accent: string; words: ApplyWords }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [phone, setPhone] = useState("");
  const [bank, setBank] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentNow, setSent] = useState<{ bank: boolean } | null>(null);
  // What this device kept of a candidacy sent before; a browser that keeps nothing shows the form again (the
  // database refuses the same e-mail twice).
  const kept = useSyncExternalStore(
    (notify) => {
      window.addEventListener("storage", notify);
      return () => window.removeEventListener("storage", notify);
    },
    () => {
      try {
        return window.localStorage.getItem(sentKey(token));
      } catch {
        return null;
      }
    },
    () => null,
  );
  const sent = sentNow ?? (kept ? { bank: kept === "banco" } : null);

  const fail = (code: string) => {
    setError(words.errors[code] ?? words.failed);
    setBusy(false);
  };

  if (sent) {
    return (
      <div role="status" className="flex flex-col gap-2">
        <h2 className="text-text-primary m-0 flex items-center gap-2 text-lg font-extrabold">
          <span aria-hidden className="bg-success size-2.5 shrink-0 rounded-full" />
          {words.sentTitle}
        </h2>
        <p className="text-text-secondary-dark m-0 text-base">{words.sent}</p>
        {sent.bank ? <p className="text-text-secondary-dark m-0 text-sm">{words.sentBank}</p> : null}
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        if (!file) return fail("resume_missing");
        setBusy(true);
        setError(null);
        void (async () => {
          try {
            const mime = file.type || "application/octet-stream";
            const started = await startApplicationAction(token, {
              name: file.name.slice(0, L.fileName.max) || "curriculo",
              mime,
              bytes: file.size,
            });
            if (!started.ok) return fail(started.code);
            const put = await putSigned(started.data.uploadUrl, file, mime);
            if (!put.ok) return fail("file_invalid");
            const done = await applyAction(token, {
              name: String(data.get("name") ?? ""),
              email: String(data.get("email") ?? ""),
              phone,
              bank,
              bank_text: bank ? words.bank : "",
              file: started.data.fileId,
            });
            if (!done.ok) return fail(done.code);
            try {
              window.localStorage.setItem(sentKey(token), bank ? "banco" : "sim");
            } catch {
              // Kept only on this page's state.
            }
            setSent({ bank });
          } catch {
            fail("failed");
          }
        })();
      }}
    >
      <h2 className="text-text-primary m-0 text-lg font-extrabold">{words.form}</h2>
      <label className="flex flex-col gap-1.5">
        <span className={LABEL}>{words.name}</span>
        <input
          name="name"
          required
          minLength={L.name.min}
          maxLength={L.name.max}
          autoComplete="name"
          className={FIELD}
        />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className={LABEL}>{words.email}</span>
        <input name="email" type="email" required maxLength={L.email.max} autoComplete="email" className={FIELD} />
      </label>
      <label className="flex flex-col gap-1.5">
        <span className={LABEL}>{words.phone}</span>
        <input
          name="phone"
          type="tel"
          inputMode="tel"
          required
          autoComplete="tel-national"
          placeholder="(00) 00000-0000"
          value={phone}
          onChange={(event) => setPhone(formatMobileBrInput(event.target.value))}
          className={FIELD}
        />
      </label>
      <div className="flex flex-col gap-1.5">
        <span className={LABEL}>{words.resume}</span>
        <label className="border-grey-200 text-text-primary inline-flex h-12 cursor-pointer items-center justify-center rounded-lg border px-5 text-base font-bold">
          {file ? words.resumeChosen.replace("{name}", file.name) : words.resumeChoose}
          <input
            ref={fileInput}
            type="file"
            accept={RESUME_ACCEPT}
            className="sr-only"
            onChange={(event) => setFile(event.currentTarget.files?.[0] ?? null)}
          />
        </label>
        <span className="text-text-muted text-xs">{words.resumeHint}</span>
      </div>
      <label className="text-text-primary flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          name="bank"
          className="mt-0.5 size-5 shrink-0"
          checked={bank}
          onChange={(event) => setBank(event.target.checked)}
        />
        <span>{words.bank}</span>
      </label>
      <p className="text-text-muted m-0 text-xs">{words.privacy}</p>
      {error ? (
        <p role="alert" className="text-text-primary m-0 flex items-center gap-2 text-sm">
          <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={busy}
        className="inline-flex h-12 w-full items-center justify-center rounded-lg text-base font-bold text-white"
        style={{ backgroundColor: accent, opacity: busy ? 0.6 : 1 }}
      >
        {busy ? words.sending : words.send}
      </button>
    </form>
  );
}
