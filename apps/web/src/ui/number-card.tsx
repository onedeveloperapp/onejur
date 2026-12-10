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
  const body = (
    <>
      <span className="text-text-primary text-base font-bold">{title}</span>
      <span className="text-text-primary-dark text-4xl font-extrabold tabular-nums">{value}</span>
      {line ? <span className="text-text-muted text-sm">{line}</span> : null}
    </>
  );
  const box = "border-grey-100 bg-background-paper flex flex-col gap-2.5 rounded-xl border p-5";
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
