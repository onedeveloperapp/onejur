"use client";

// "Tentar de novo" of a part that could not be read (D2, approved): it asks the server for the page again, so every
// part is read anew, and says it is reading while it waits.
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { buttonClass } from "./button.tsx";

export function RetryButton({ label, busyLabel }: { label: string; busyLabel: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      aria-disabled={pending || undefined}
      onClick={() => {
        if (!pending) start(() => router.refresh());
      }}
      className={buttonClass("outline", "sm", "self-start")}
    >
      {pending ? busyLabel : label}
    </button>
  );
}
