"use client";

// A value of the filing sheet copied as the court's field takes it: the button says "Copiado" where it was pressed,
// for a moment, and a reader hears it.
import { CheckIcon, CopyIcon } from "@phosphor-icons/react/ssr";
import { useEffect, useState } from "react";
import { Button } from "../../../../../../../ui/button.tsx";

export function CopyButton({
  value,
  label,
  copyWord,
  copiedWord,
}: {
  value: string;
  /** What the button copies, for a reader: "Copiar CPF". */
  label: string;
  copyWord: string;
  copiedWord: string;
}) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);
  return (
    <Button
      variant="text"
      size="sm"
      aria-label={copied ? copiedWord : label}
      onClick={() => {
        void navigator.clipboard
          ?.writeText(value)
          .then(() => setCopied(true))
          .catch(() => setCopied(false));
      }}
      className="shrink-0"
    >
      {copied ? <CheckIcon size={16} aria-hidden /> : <CopyIcon size={16} aria-hidden />}
      <span aria-live="polite">{copied ? copiedWord : copyWord}</span>
    </Button>
  );
}
