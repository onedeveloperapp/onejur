// Facts of different kinds, each under its name (the product rule "who owes what, where, and with what": never a run
// joined by a dot), as a deadline and a publication show theirs; a fact with no value is left out, never "—". The same
// shape as the approvals' and the lawsuits' facts; the kit has no FactGrid yet.
import type { ReactNode } from "react";

export function Facts({ facts }: { facts: readonly (readonly [string, ReactNode])[] }) {
  const shown = facts.filter(([, value]) => value !== null && value !== undefined && value !== "" && value !== false);
  if (shown.length === 0) return null;
  return (
    <dl className="m-0 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
      {shown.map(([label, value]) => (
        <div key={label} className="flex min-w-0 flex-col">
          <dt className="text-text-muted text-xs">{label}</dt>
          <dd className="text-text-primary m-0 break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
