"use client";

// "Baixar os dados" (parity CA-098): the file is asked here, so a refusal stays on the card in words (who may take it,
// and that a support visit takes nothing) instead of a blank page; the file is saved once it came.
import { DownloadSimpleIcon } from "@phosphor-icons/react/ssr";
import { useState } from "react";
import { Button } from "../../../../../ui/button.tsx";

export interface ExportWords {
  export: string;
  exporting: string;
  failed: string;
}

export function ExportData({ person, words }: { person: string; words: ExportWords }) {
  const [state, setState] = useState<"idle" | "working" | "failed">("idle");
  async function take() {
    setState("working");
    try {
      const response = await fetch(`/pessoas/${person}/dados`, { cache: "no-store" });
      if (!response.ok) {
        setState("failed");
        return;
      }
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "dados-da-pessoa.json";
      link.click();
      URL.revokeObjectURL(url);
      setState("idle");
    } catch {
      setState("failed");
    }
  }
  return (
    <span className="flex flex-col items-start gap-2">
      <Button variant="outline" disabled={state === "working"} onClick={take}>
        <DownloadSimpleIcon size={18} aria-hidden />
        {state === "working" ? words.exporting : words.export}
      </Button>
      {state === "failed" ? (
        <p role="alert" className="text-text-primary m-0 flex items-center gap-2 text-sm">
          <span aria-hidden className="bg-error size-2 shrink-0 rounded-full" />
          {words.failed}
        </p>
      ) : null}
    </span>
  );
}
