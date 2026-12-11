"use client";

// The papers of an area's script (parity ID-036): who manages the firm account picks up to three of the firm's own
// papers of the area (a petition, the fee contract, the list of documents it asks of clients), in PDF, Word or a photo;
// a photo is made smaller in the browser, each goes to its reserved address, and OneJur is given them and writes the
// script again reading them. While it writes, the card names the papers it reads. What came of the sending is said
// in the island's own line; the writing itself is the card's state.
import { putSigned } from "@onejur/storage/put";
import { useId, useState } from "react";
import { buttonClass } from "../../../../ui/button.tsx";
import { smaller } from "../../../../ui/read-document.tsx";
import { addScriptPapersAction, startScriptPaperAction, type StepState } from "./actions.ts";

export interface ScriptPapersWords {
  title: string;
  lead: string;
  choose: string;
  sending: string;
  /** The papers OneJur reads while it writes, with {names}. */
  reading: string;
  failed: string;
  errors: Record<string, string>;
}

const TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];
const MOST = 3;

export function ScriptPapers({
  area,
  papers,
  writing,
  words,
  settle,
}: {
  area: string;
  /** The papers sent and not yet read by a writing. */
  papers: { id: string; name: string }[];
  /** OneJur writes the script now. */
  writing: boolean;
  words: ScriptPapersWords;
  settle: (state: StepState) => boolean;
}) {
  const inputId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const room = MOST - papers.length;
  const fill = (template: string, names: string) => template.replace("{names}", names);

  async function send(files: File[]) {
    setError(null);
    if (files.length > room) return setError(words.errors.papers_too_many ?? words.failed);
    setBusy(true);
    const ids: string[] = [];
    for (const file of files) {
      const blob = await smaller(file);
      const mime = blob.type || file.type;
      const started = await startScriptPaperAction({ name: file.name, mime, bytes: blob.size });
      if (!started.ok) {
        setBusy(false);
        return setError(words.errors[started.code] ?? words.failed);
      }
      const put = await putSigned(started.uploadUrl, blob, mime);
      if (!put.ok) {
        setBusy(false);
        return setError(words.errors.upload_failed ?? words.failed);
      }
      ids.push(started.fileId);
    }
    const state = await addScriptPapersAction({ area, files: ids });
    setBusy(false);
    if (state.code) setError(words.errors[state.code] ?? words.failed);
    else settle(state);
  }

  const disabled = busy || writing || room <= 0;
  return (
    <div className="border-grey-100 bg-grey-25 flex flex-col gap-2 rounded-lg border p-4">
      <p className="text-text-primary text-sm font-semibold">{words.title}</p>
      {papers.length > 0 ? (
        <p className="text-text-secondary-dark text-sm">{fill(words.reading, papers.map((p) => p.name).join(" · "))}</p>
      ) : (
        <p className="text-text-secondary-dark text-sm">{words.lead}</p>
      )}
      {writing && papers.length > 0 ? null : (
        <div className="flex flex-wrap items-center gap-3">
          <label
            htmlFor={inputId}
            aria-disabled={disabled}
            className={buttonClass("outline", "md", disabled ? "pointer-events-none opacity-60" : "cursor-pointer")}
          >
            {words.choose}
          </label>
          <input
            id={inputId}
            type="file"
            multiple
            accept={[...TYPES, ".docx"].join(",")}
            className="sr-only"
            disabled={disabled}
            onChange={(event) => {
              const picked = Array.from(event.target.files ?? []);
              event.target.value = "";
              if (picked.length > 0)
                void send(picked).catch(() => {
                  setBusy(false);
                  setError(words.failed);
                });
            }}
          />
          <p role="status" className="text-text-secondary-dark flex items-center gap-1.5 text-sm">
            {error ? <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" /> : null}
            {busy ? words.sending : error}
          </p>
        </div>
      )}
    </div>
  );
}
