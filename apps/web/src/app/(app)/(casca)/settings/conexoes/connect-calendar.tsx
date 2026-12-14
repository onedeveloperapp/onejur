"use client";

// "Ligar a agenda Google" (parity TB-055): the person is sent to Google's consent and comes back to this page.
import { useState } from "react";
import { Button } from "../../../../../ui/button.tsx";
import { connectCalendarAction } from "./calendar-actions.ts";

export function ConnectCalendar({
  words,
}: {
  words: { connect: string; going: string; failed: string; unavailable: string };
}) {
  const [going, setGoing] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  return (
    <span className="flex flex-col gap-2">
      <span>
        <Button
          size="sm"
          disabled={going}
          onClick={async () => {
            setGoing(true);
            setSaid(null);
            const r = await connectCalendarAction().catch(() => ({ code: "failed" as string | null, url: undefined }));
            if (r.code || !r.url) {
              setGoing(false);
              return setSaid(r.code === "calendar_unavailable" ? words.unavailable : words.failed);
            }
            window.location.assign(r.url);
          }}
        >
          {going ? words.going : words.connect}
        </Button>
      </span>
      {said ? (
        <span className="text-text-primary text-sm" role="status">
          {said}
        </span>
      ) : null}
    </span>
  );
}
