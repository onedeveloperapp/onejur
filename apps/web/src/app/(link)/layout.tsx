// The light root layout (docs/PLANO.md 4.6): sign in, sign up, password, second factor and the pages by token.
import type { ReactNode } from "react";
import { rootClass } from "../../ui/font.ts";
import "../globals.css";
import { LOCALE } from "@onejur/content";

export default function LinkLayout({ children }: { children: ReactNode }) {
  return (
    <html lang={LOCALE} className={rootClass}>
      <body className="min-h-dvh">
        <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6">{children}</main>
      </body>
    </html>
  );
}
