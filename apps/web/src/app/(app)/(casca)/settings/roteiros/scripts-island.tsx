"use client";

// The cards of the areas' scripts on the settings' page: the setup's own, with the act they call for at the foot,
// publishing the drafts marked or asking OneJur for the changes typed.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { fillTemplate } from "../../../../../ui/fill-template.ts";
import type { StepState } from "../../configurar/actions.ts";
import { useScriptsStep, type ScriptsData } from "../../configurar/setup-scripts.tsx";
import type { SetupWord, SetupWords } from "../../configurar/setup-words.ts";

export function ScriptsIsland({
  data,
  words,
}: {
  data: ScriptsData;
  words: Pick<SetupWords, "say" | "errors" | "failed">;
}) {
  const router = useRouter();
  const [refused, setRefused] = useState<StepState | null>(null);
  const [busy, start] = useTransition();
  const w = (key: SetupWord, values?: Readonly<Record<string, string | number>>) =>
    values ? fillTemplate(words.say[key], values) : words.say[key];
  const refusal = (code: string) => words.errors[code] ?? words.failed;
  const scripts = useScriptsStep({
    data,
    w,
    settle: (state) => {
      setRefused(state.code ? state : null);
      if (state.code) return false;
      router.refresh();
      return true;
    },
    said: (field) => (refused?.code && refused.field === field ? refusal(refused.code) : null),
    refusal,
  });
  const count = scripts.toPublish.length;
  const label = scripts.asking
    ? w("setup.scripts_ask")
    : count === 1
      ? w("setup.scripts_publish_only_one")
      : count > 1
        ? w("setup.scripts_publish_only_many", { count })
        : null;
  return (
    <>
      {scripts.content}
      {label ? (
        <Button
          className="self-start"
          disabled={busy || !scripts.canAdvance}
          onClick={() => start(async () => void (await scripts.save(false)))}
        >
          {busy ? scripts.busyLabel : label}
        </Button>
      ) : null}
    </>
  );
}
