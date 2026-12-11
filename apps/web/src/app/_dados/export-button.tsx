"use client";

// "Baixar": the person's own data as a file the browser saves, with nothing kept on the way.
import { useState, useTransition } from "react";
import { Button } from "../../ui/button.tsx";
import { Notice } from "../../ui/notice.tsx";
import { exportMyDataAction } from "../actions/my-data.ts";

export interface ExportWords {
  go: string;
  going: string;
  done: string;
  failed: string;
  errors: Record<string, string>;
}

export function ExportButton({ name, words }: { name: string; words: ExportWords }) {
  const [pending, start] = useTransition();
  const [said, setSaid] = useState<{ ok: boolean; line: string } | null>(null);
  const save = () =>
    start(async () => {
      setSaid(null);
      const { code, file } = await exportMyDataAction();
      if (code || !file) {
        setSaid({ ok: false, line: (code && words.errors[code]) || words.failed });
        return;
      }
      const address = URL.createObjectURL(new Blob([file], { type: "application/json" }));
      const link = document.createElement("a");
      link.href = address;
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(address), 10_000);
      setSaid({ ok: true, line: words.done });
    });
  return (
    <div className="flex flex-col items-start gap-3">
      <Button variant="outline" onClick={save} disabled={pending}>
        {pending ? words.going : words.go}
      </Button>
      {said ? <Notice tone={said.ok ? "success" : "error"}>{said.line}</Notice> : null}
    </div>
  );
}
