// One option of a choice drawn as a card (docs/PLANO.md 4.6): a radio the whole card selects, its title, one line
// under it and, on the right, a short fact (a price). The chosen card takes the primary's line and tint, a disabled one
// says why in its line. The closest parts are Card (the surface) and SelectField (a choice); neither shows what each
// option means beside it, which a plan or a way to pay needs. A group of these sits in a fieldset with its legend.
import type { InputHTMLAttributes, ReactNode } from "react";
import { cn } from "./cn.ts";

export function ChoiceCard({
  title,
  line,
  aside,
  className,
  ...radio
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "title"> & {
  name: string;
  value: string;
  title: ReactNode;
  line?: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <label
      className={cn(
        "border-grey-200 bg-background-paper flex cursor-pointer items-start gap-3 rounded-md border p-4",
        "has-[:checked]:border-primary has-[:checked]:bg-primary-tint has-[:focus-visible]:outline-primary has-[:focus-visible]:outline-2",
        "has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60",
        className,
      )}
    >
      <input type="radio" className="accent-primary mt-1 size-4 shrink-0" {...radio} />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-text-primary text-base font-bold">{title}</span>
        {line ? <span className="text-text-secondary-dark text-sm">{line}</span> : null}
      </span>
      {aside ? <span className="text-text-primary shrink-0 text-sm font-semibold tabular-nums">{aside}</span> : null}
    </label>
  );
}
