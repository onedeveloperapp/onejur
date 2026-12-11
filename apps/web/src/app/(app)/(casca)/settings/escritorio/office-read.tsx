"use client";

// What OneJur read of the firm in its papers, on "Dados do escritório", until a person confirms it (parity ID-023):
// which data, that the reading may be wrong, and "Está certo", the whole of the decision; a wrong one is changed in
// the side panel, whose save confirms the rest.
import { useState, useTransition } from "react";
import { Button, ButtonLink } from "../../../../../ui/button.tsx";
import { Notice } from "../../../../../ui/notice.tsx";
import { confirmOfficeAction } from "./actions.ts";

export interface OfficeReadWords {
  line: string;
  right: string;
  confirming: string;
  change: string;
  failed: string;
  errors: Record<string, string>;
}

export function OfficeRead({ words }: { words: OfficeReadWords }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="border-primary-light bg-primary-tint flex flex-col gap-3 rounded-lg border p-4">
      <p className="text-text-primary text-sm">{words.line}</p>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          size="sm"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const { code } = await confirmOfficeAction().catch(() => ({ code: "failed" }));
              setError(code ? (words.errors[code] ?? words.failed) : null);
            })
          }
        >
          {pending ? words.confirming : words.right}
        </Button>
        <ButtonLink href="/settings/escritorio/mudar" variant="text" size="sm">
          {words.change}
        </ButtonLink>
      </div>
      {error ? <Notice tone="error">{error}</Notice> : null}
    </div>
  );
}
