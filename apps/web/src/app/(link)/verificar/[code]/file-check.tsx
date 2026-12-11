"use client";

// The visitor compares the file they hold with the one issued (parity CA-059): its SHA-256 is computed here, in the
// browser, and the file never leaves it.
import { useState } from "react";

export interface FileCheckWords {
  pick: string;
  hint: string;
  reading: string;
  same: string;
  different: string;
  failed: string;
}

const hex = (buffer: ArrayBuffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");

export function FileCheck({ sha256, words }: { sha256: string; words: FileCheckWords }) {
  const [said, setSaid] = useState<{ text: string; tone: "ok" | "bad" | "info" } | null>(null);

  const check = async (file: File) => {
    setSaid({ text: words.reading, tone: "info" });
    try {
      const digest = hex(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()));
      setSaid(digest === sha256 ? { text: words.same, tone: "ok" } : { text: words.different, tone: "bad" });
    } catch {
      setSaid({ text: words.failed, tone: "bad" });
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <label className="border-grey-200 text-text-primary-dark inline-flex h-11 cursor-pointer items-center justify-center self-start rounded-lg border px-4 text-sm font-semibold">
        {words.pick}
        <input
          type="file"
          accept="application/pdf"
          className="sr-only"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            if (file) void check(file);
          }}
        />
      </label>
      <p className="text-text-muted m-0 text-sm">{words.hint}</p>
      {said ? (
        <p role="status" className="text-text-primary m-0 flex items-center gap-2 text-sm font-semibold">
          <span
            aria-hidden
            className={`size-2 shrink-0 rounded-full ${said.tone === "ok" ? "bg-success" : said.tone === "bad" ? "bg-error" : "bg-info"}`}
          />
          {said.text}
        </p>
      ) : null}
    </div>
  );
}
