// The frame of the logged area (docs/PLANO.md 4.6; the canvas's home): the menu on the left (a strip on top on a phone),
// the header over the content, the notices of the frame under it, and the page. The first bytes carry all of it, so a
// page that loads shows its skeleton inside the frame, never a blank screen.
import type { ReactNode } from "react";

export function Shell({
  brand,
  menu,
  menuLabel,
  skipLabel,
  menuFoot,
  header,
  notices,
  children,
}: {
  brand: ReactNode;
  menu: ReactNode;
  /** What closes the menu on a wide screen (the plan's indicator); a phone's strip leaves it out. */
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
      <nav
        aria-label={menuLabel}
        className="border-grey-100 bg-background-paper flex shrink-0 flex-col gap-3 border-b px-4 pt-4 pb-2 md:sticky md:top-0 md:h-dvh md:w-60 md:gap-5 md:border-r md:border-b-0 md:py-6"
      >
        <div className="px-2">{brand}</div>
        <ul className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 md:flex-col md:overflow-visible">{menu}</ul>
        {menuFoot ? <div className="hidden md:mt-auto md:block">{menuFoot}</div> : null}
      </nav>
      <div className="flex min-w-0 flex-1 flex-col">
        {header}
        {notices}
        <main id="conteudo" className="flex w-full max-w-[1080px] flex-col gap-6 p-4 md:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
