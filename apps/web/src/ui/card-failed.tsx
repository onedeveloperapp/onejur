// A part that could not be read (D2, approved): the card says so in its own place, with "Tentar de novo", and the other
// cards stay. A failed read is never drawn as an empty list.
import { cn } from "./cn.ts";
import { RetryButton } from "./retry-button.tsx";
import { say } from "./words.ts";

/**
 * `what` names what could not be read, in the sentence "Não foi possível ler {what} agora": "os prazos". Without a
 * title it is the body of a part that already has one (a drawer, a tab).
 */
export function CardFailed({ title, what, className }: { title?: string; what: string; className?: string }) {
  return (
    <section
      className={cn("border-grey-100 bg-background-paper flex flex-col gap-2.5 rounded-xl border p-5", className)}
    >
      {title ? <h2 className="text-text-primary text-base font-bold">{title}</h2> : null}
      <p role="status" className="text-text-secondary-dark text-sm">
        {say("card.failed", { what })}
      </p>
      <RetryButton label={say("retry")} busyLabel={say("retry.busy")} />
    </section>
  );
}
