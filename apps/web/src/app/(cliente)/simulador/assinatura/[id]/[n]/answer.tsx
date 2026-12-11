"use client";

// The signer's two buttons on the stand-in's page: sign or refuse; the page reads itself again after.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../../../../ui/button.tsx";
import { answerAction } from "./actions.ts";

export function Answer({
  id,
  position,
  words,
}: {
  id: string;
  position: number;
  words: { sign: string; refuse: string; signed: string; refused: string; failed: string };
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [said, setSaid] = useState<string | null>(null);
  const run = (answer: "sign" | "refuse") =>
    start(async () => {
      const result = await answerAction(id, position, answer);
      setSaid(result.ok ? (answer === "sign" ? words.signed : words.refused) : words.failed);
      router.refresh();
    });
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-3">
        <Button disabled={pending} onClick={() => run("sign")}>
          {words.sign}
        </Button>
        <Button variant="outline" disabled={pending} onClick={() => run("refuse")}>
          {words.refuse}
        </Button>
      </div>
      {said ? (
        <p role="status" className="text-text-primary m-0 text-sm">
          {said}
        </p>
      ) : null}
    </div>
  );
}
