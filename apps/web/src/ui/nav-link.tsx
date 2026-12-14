"use client";

// A link of the menu (docs/PLANO.md 4.6; the canvas): the page the person is on is marked, for the eye and for a
// reader (aria-current), and so is any page under it, unless the link is exact (a menu whose first page is the
// parent of the others, as the settings' Perfil at /settings). An address that opens over the page (`over`, the drawer's) keeps
// the mark on the page under it, which is still the page the person is on.
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { cn } from "./cn.ts";

const within = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

export function NavLink({
  href,
  over = [],
  exact = false,
  children,
}: {
  href: string;
  over?: readonly string[];
  exact?: boolean;
  children: ReactNode;
}) {
  const path = usePathname();
  const overlay = over.some((prefix) => within(path, prefix));
  // The page under an overlay is the last address that was not one (React's "adjusting state when a prop changes").
  const [page, setPage] = useState(overlay ? null : path);
  if (!overlay && page !== path) setPage(path);
  // A link may open its page in a way of its own (the Agenda's month, `?modo=mes`): the mark follows the page.
  const target = href.split("?")[0] ?? href;
  const active = page !== null && (exact ? page === target : within(page, target));
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-11 shrink-0 items-center gap-3 rounded-md px-3 whitespace-nowrap no-underline",
        active
          ? "bg-primary-tint text-primary-strong hover:text-primary-strong font-bold"
          : "text-text-primary hover:bg-grey-25 hover:text-text-primary font-semibold",
      )}
    >
      {children}
    </Link>
  );
}
