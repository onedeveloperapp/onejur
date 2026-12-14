"use client";

// The one button of the e-mail's stop page: what came of it is said in its place, with the way to the Agenda, where the
// e-mail is turned on again.
import { useState, useTransition } from "react";
import { Button, ButtonLink } from "../../../../ui/button.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { stopAction } from "./actions.ts";

export function StopButton({
  token,
  words,
}: {
  token: string;
  words: { stop: string; stopping: string; stopped: string; failed: string; agenda: string };
}) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<"ready" | "stopped" | "failed">("ready");
  if (state === "stopped") {
    return (
      <>
        <Notice tone="success">{words.stopped}</Notice>
        <ButtonLink href="/agenda?modo=mes" variant="outline" className="self-start">
          {words.agenda}
        </ButtonLink>
      </>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <Button
        className="self-start"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const outcome = await stopAction(token).catch(() => ({ ok: false }));
            setState(outcome.ok ? "stopped" : "failed");
          })
        }
      >
        {pending ? words.stopping : words.stop}
      </Button>
      {state === "failed" ? <Notice tone="warning">{words.failed}</Notice> : null}
    </div>
  );
}
