// The frame of the logged area (docs/PLANO.md 4.6; the canvas's home): the menu on the left (on a phone, a button with
// the page's name that opens the list), the header over the content, the notices of the frame under it, and the page,
// centred on a wide screen. The first bytes carry all of it, so a page that loads shows its skeleton inside the frame,
// never a blank screen.
import type { ReactNode } from "react";
import { ShellNav } from "./shell-nav.tsx";
import { say, template } from "./words.ts";

export function Shell({
  brand,
  menu,
  pages = [],
  menuLabel,
  skipLabel,
  menuFoot,
  header,
  notices,
  children,
}: {
  brand: ReactNode;
  /** The menu's items (`<li>`). */
  menu: ReactNode;
  /** The menu's pages by their names, so the phone's button names the page the person is on. */
  pages?: readonly { href: string; label: string }[];
  /** What closes the menu (the plan's indicator), on a computer and in the phone's list. */
  menuFoot?: ReactNode;
  menuLabel: string;
  skipLabel: string;
  header: ReactNode;
  notices?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <a
        href="#conteudo"
        className="bg-background-paper sr-only z-30 rounded-md px-4 py-3 font-semibold focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        {skipLabel}
      </a>
      <ShellNav
        brand={brand}
        pages={pages}
        foot={menuFoot}
        words={{
          menu: menuLabel,
          close: say("frame.menu_close"),
          setup: say("frame.setup"),
          step: template("frame.setup_step"),
        }}
      >
        {menu}
      </ShellNav>
      <div className="flex min-w-0 flex-1 flex-col">
        {header}
        {notices}
        <main id="conteudo" className="flex w-full max-w-[1080px] flex-col gap-6 p-4 md:p-8 xl:mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
