"use client";

// A link of the menu (docs/PLANO.md 4.6; the canvas): the page the person is on is marked, for the eye and for a
// reader (aria-current), and so is any page under it.
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { cn } from "./cn.ts";

export function NavLink({ href, children }: { href: string; children: ReactNode }) {
  const path = usePathname();
  const active = path === href || path.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "flex h-11 shrink-0 items-center gap-3 rounded-md px-3 whitespace-nowrap no-underline",
        active
          ? "bg-primary-tint text-primary-dark hover:text-primary-dark font-bold"
          : "text-text-primary hover:bg-grey-25 hover:text-text-primary font-semibold",
      )}
    >
      {children}
    </Link>
  );
}
