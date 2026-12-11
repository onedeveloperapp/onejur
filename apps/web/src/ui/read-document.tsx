"use client";

// A form that starts from a document (docs/PLANO.md 4.7; parity IA-064; the product rule that a registration starts
// from documents): the person picks the file, a photo is made smaller in the browser, the bytes go to their reserved
// address, OneJur is asked to read them, and the island waits for the reading, then hands the form what passed its
// checks. What came of it is said in the island's own line, in the words the form gives back; what was read stays
// editable in the form. It asks the reading again every second and a half, for two minutes at most after the act.
import { putSigned } from "@onejur/storage/put";
import { useEffect, useId, useRef, useState } from "react";
import { buttonClass } from "./button.tsx";

export type Outcome<T> = { ok: true; data: T } | { ok: false; code: string };

/** What the island asks of the page's server actions. */
export interface ReadDocumentActions {
  /** Reserves the upload of a file to be read and signs its address. */
  start: (file: {
    name: string;
    mime: string;
    bytes: number;
  }) => Promise<Outcome<{ fileId: string; uploadUrl: string }>>;
  /** The bytes reached the address. */
  finish: (fileId: string) => Promise<Outcome<unknown>>;
  /** Asks OneJur to read the file; answers the reading's id. */
  request: (fileId: string) => Promise<Outcome<{ reading: string | null }>>;
}

/** The island's words, given by the page: no island carries a catalog. */
export interface ReadDocumentWords {
  /** The button that picks the file ("Preencher pelo comprovante"). */
  choose: string;
  /** One line beside it: what OneJur does with the document. */
  lead: string;
  sending: string;
  reading: string;
  /** Still reading after two minutes. */
  slow: string;
  /** The reading failed with a code the errors do not name. */
  failed: string;
  /** Words of a refusal or a failure, by code. */
  errors: Record<string, string>;
}

const TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
const WORD = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
/** The longest side and the most bytes a photo goes with: the model reads it as well, and it goes faster. */
const LONGEST = 2000;
const MOST_IMAGE_BYTES = 3_500_000;
const EVERY_MS = 1_500;
const AT_MOST_MS = 120_000;

const now = () => Date.now();

/** A photo made smaller (a JPEG of 2000 pixels at most) when it is larger than that; anything else as it is. */
export async function smaller(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) return file;
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, LONGEST / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size <= MOST_IMAGE_BYTES) {
    bitmap.close();
    return file;
  }
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  return blob ?? file;
}

type Step = { at: "idle" } | { at: "sending" } | { at: "reading" } | { at: "said"; text: string; error: boolean };

export function ReadDocument({
  actions,
  words,
  onRead,
  word = false,
}: {
  actions: ReadDocumentActions;
  words: ReadDocumentWords;
  /** What passed the form's checks: the form fills its fields and answers the sentence the island says. */
  /** The reading's result and the id of the file it read. */
  onRead: (result: Record<string, unknown>, fileId: string) => string;
  /** A Word document is read too. */
  word?: boolean;
}) {
  const types = word ? [...TYPES, WORD] : TYPES;
  const inputId = useId();
  const [step, setStep] = useState<Step>({ at: "idle" });
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const fail = (code: string) => {
    if (alive.current) setStep({ at: "said", text: words.errors[code] ?? words.failed, error: true });
  };

  async function wait(reading: string, fileId: string): Promise<void> {
    const until = now() + AT_MOST_MS;
    while (alive.current && now() < until) {
      await new Promise((resolve) => setTimeout(resolve, EVERY_MS));
      const response = await fetch(`/api/leituras/${reading}`, { cache: "no-store" }).catch(() => null);
      if (!response) continue;
      const answer = (await response.json().catch(() => null)) as {
        status?: string;
        result?: Record<string, unknown> | null;
        code?: string | null;
        down?: string | null;
      } | null;
      if (!response.ok) return fail(answer?.code ?? "failed");
      if (answer?.status === "done" && answer.result) {
        if (alive.current) setStep({ at: "said", text: onRead(answer.result, fileId), error: false });
        return;
      }
      if (answer?.status === "failed") return fail(answer.code ?? "failed");
      if (answer?.status === "waiting" && answer.down) {
        if (alive.current) setStep({ at: "said", text: answer.down, error: true });
        return;
      }
    }
    if (alive.current) setStep({ at: "said", text: words.slow, error: true });
  }

  async function send(picked: File) {
    // Some browsers say nothing of a Word document's type: its name does.
    const said = picked.type || (word && /\.docx$/iu.test(picked.name) ? WORD : "");
    if (!types.includes(said) && !said.startsWith("image/")) return fail("type_not_allowed");
    setStep({ at: "sending" });
    const blob = await smaller(picked);
    const mime = blob === picked ? said : blob.type;
    if (!types.includes(mime)) return fail("type_not_allowed");
    const name = blob === picked ? picked.name : `${picked.name.replace(/\.[^.]*$/u, "")}.jpg`;
    const started = await actions.start({ name: name.slice(0, 200) || "documento", mime, bytes: blob.size });
    if (!started.ok) return fail(started.code);
    const put = await putSigned(started.data.uploadUrl, blob, mime);
    if (!put.ok) return fail("upload_failed");
    const finished = await actions.finish(started.data.fileId);
    if (!finished.ok) return fail(finished.code);
    const asked = await actions.request(started.data.fileId);
    if (!asked.ok || !asked.data.reading) return fail(asked.ok ? "failed" : asked.code);
    if (alive.current) setStep({ at: "reading" });
    await wait(asked.data.reading, started.data.fileId);
  }

  const busy = step.at === "sending" || step.at === "reading";
  return (
    <div className="border-grey-100 bg-grey-25 flex flex-col gap-2 rounded-lg border p-4">
      <p className="text-text-secondary-dark text-sm">{words.lead}</p>
      <div className="flex flex-wrap items-center gap-3">
        <label
          htmlFor={inputId}
          aria-disabled={busy}
          className={buttonClass("outline", "md", busy ? "pointer-events-none opacity-60" : "cursor-pointer")}
        >
          {words.choose}
        </label>
        <input
          id={inputId}
          type="file"
          accept={[...types, ...(word ? [".docx"] : [])].join(",")}
          className="sr-only"
          disabled={busy}
          onChange={(event) => {
            const picked = event.target.files?.[0];
            event.target.value = "";
            if (picked) void send(picked).catch(() => fail("failed"));
          }}
        />
        <p
          role="status"
          className={
            step.at === "said" && step.error
              ? "text-text-primary flex items-center gap-1.5 text-sm"
              : "text-text-secondary-dark text-sm"
          }
        >
          {step.at === "said" && step.error ? (
            <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
          ) : null}
          {step.at === "sending"
            ? words.sending
            : step.at === "reading"
              ? words.reading
              : step.at === "said"
                ? step.text
                : null}
        </p>
      </div>
    </div>
  );
}
