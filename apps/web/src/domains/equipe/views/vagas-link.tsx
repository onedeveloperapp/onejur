"use client";

// The vacancy's public link, to copy and publish wherever the firm wishes (parity TR-067, TR-068).
import { useState } from "react";
import { Button } from "../../../ui/button.tsx";

export function VacancyLink({ link, words }: { link: string; words: { copy: string; copied: string } }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <code className="bg-grey-50 text-text-primary min-w-0 flex-1 rounded-md px-3 py-2 font-mono text-xs break-all">
        {link}
      </code>
      <Button
        variant="outline"
        size="sm"
        onClick={() => {
          void navigator.clipboard.writeText(link).then(() => setCopied(true));
        }}
      >
        {copied ? words.copied : words.copy}
      </Button>
    </div>
  );
}
