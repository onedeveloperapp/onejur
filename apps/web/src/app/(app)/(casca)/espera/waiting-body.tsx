// What waits for the person, read when it is shown (the drawer, its page and the home): a read that fails says so in
// its own place, with "Tentar de novo", never as an empty list.
import { readWaiting, Waiting } from "../../../../domains/plataforma/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Skeleton } from "../../../../ui/skeleton.tsx";
import { say } from "../../../../ui/words.ts";
import { BellSeen } from "./bell-seen.tsx";

export async function WaitingBody({
  notices = true,
  leaveOut = [],
}: {
  notices?: boolean;
  /** Kinds another card of the same screen already shows (the home's "Deixe o escritório pronto"). */
  leaveOut?: readonly string[];
}) {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readWaiting(claims).catch(() => null);
  if (!read || !read.viewer.ok) return <CardFailed what={say("waiting.what")} className="border-0 p-0" />;
  return (
    <>
      <Waiting
        attention={read.attention.filter((row) => !leaveOut.includes(row.kind))}
        bell={notices ? read.bell : []}
        decisions={read.attention.some((row) => row.kind === "ai.approval_waiting") ? "/aprovacoes" : undefined}
      />
      {notices && read.bell.some((n) => n.is_new) ? <BellSeen /> : null}
    </>
  );
}

export function WaitingSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-3">
      <span className="sr-only">{say("loading")}</span>
      <Skeleton className="h-[18px] w-48" />
      <Skeleton className="h-11 rounded-md" />
      <Skeleton className="h-11 rounded-md" />
    </div>
  );
}
