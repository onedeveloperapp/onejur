// The way back from a panel opened by its own address (a reload, a link sent): the page it slides out of, named, so a
// full page is never a dead end (/equipe/admitir, /equipe/convidar, a person, the vacancy's panels).
import { ArrowLeftIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="text-text-secondary-dark inline-flex items-center gap-1.5 self-start text-sm no-underline"
    >
      <ArrowLeftIcon size={16} aria-hidden />
      {label}
    </Link>
  );
}
