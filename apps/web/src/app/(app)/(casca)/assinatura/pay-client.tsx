"use client";

// The parts of paying that act in the browser (parity ID-049): copying the Pix code, said done where it was pressed,
// and, on a machine whose provider lives in memory, playing what the person would do at the provider. A simulated
// payment arrives as the provider's webhook would and the worker applies it; the page follows the change by itself.
import { useState, useTransition } from "react";
import { Button } from "../../../../ui/button.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { simulateAction } from "./actions.ts";

export function CopyCode({ code, words }: { code: string; words: { copy: string; copied: string } }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <code className="border-grey-200 bg-grey-25 text-text-primary block max-h-24 overflow-auto rounded-md border p-3 text-xs break-all">
        {code}
      </code>
      <Button
        variant="outline"
        size="sm"
        className="self-start"
        onClick={() => {
          void navigator.clipboard?.writeText(code).then(() => setCopied(true));
        }}
      >
        {copied ? words.copied : words.copy}
      </Button>
      <span role="status" className="sr-only">
        {copied ? words.copied : ""}
      </span>
    </div>
  );
}

export interface SimulateWords {
  line: string;
  pay: string;
  overdue: string;
  working: string;
  done: string;
  failed: string;
  errors: Record<string, string>;
}

export function Simulate({ words }: { words: SimulateWords }) {
  const [pending, start] = useTransition();
  const [said, setSaid] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const run = (act: "pay" | "overdue") =>
    start(async () => {
      const { code } = await simulateAction(act);
      setSaid(
        code ? { tone: "error", text: words.errors[code] ?? words.failed } : { tone: "success", text: words.done },
      );
    });
  return (
    <div className="border-grey-200 flex flex-col gap-3 rounded-md border border-dashed p-4">
      <p className="text-text-secondary-dark text-sm">{words.line}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" disabled={pending} onClick={() => run("pay")}>
          {pending ? words.working : words.pay}
        </Button>
        <Button variant="text" size="sm" disabled={pending} onClick={() => run("overdue")}>
          {words.overdue}
        </Button>
      </div>
      {said ? <Notice tone={said.tone}>{said.text}</Notice> : null}
    </div>
  );
}
