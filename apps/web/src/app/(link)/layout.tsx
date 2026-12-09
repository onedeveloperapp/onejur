// The light root layout (docs/PLANO.md 4.6): sign in, sign up, password, second factor and the pages by token.
import type { ReactNode } from "react";
import "../globals.css";

export default function LinkLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="min-h-dvh bg-neutral-50 text-neutral-900 antialiased">
        <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6">{children}</main>
      </body>
    </html>
  );
}
