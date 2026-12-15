// A number at a glance (docs/PLANO.md 4.6; the canvas's "Prazos desta semana"): the title, the number and one line
// under it. A card that counts a list opens that list, so its link goes where the number came from.
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "./cn.ts";

export function NumberCard({
  title,
  value,
  line,
  href,
  className,
}: {
  title: string;
  value: number | string;
  line?: ReactNode;
  href?: string;
  className?: string;
}) {
  // An amount of money, or any long value, never breaks across lines: it steps down to the width its card has, every
  // amount by the same steps, so a row of amounts reads at one size; a million steps down once more.
  const text = String(value);
  const size =
    !text.includes("R$") && text.length <= 8
      ? "text-4xl"
      : text.length > 13
        ? "text-2xl @min-[19rem]:text-3xl"
        : "text-2xl @min-[15rem]:text-3xl @min-[19rem]:text-4xl";
  const body = (
    <>
      <span className="text-text-primary text-base font-bold">{title}</span>
      <span className={cn("text-text-primary-dark font-extrabold whitespace-nowrap tabular-nums", size)}>{value}</span>
      {line ? <span className="text-text-muted text-sm">{line}</span> : null}
    </>
  );
  const box = "border-grey-100 bg-background-paper @container flex min-w-0 flex-col gap-2.5 rounded-xl border p-5";
  return href ? (
    <Link
      href={href}
      className={cn(box, "text-text-primary hover:border-grey-300 hover:text-text-primary no-underline", className)}
    >
      {body}
    </Link>
  ) : (
    <section className={cn(box, className)}>{body}</section>
  );
}
