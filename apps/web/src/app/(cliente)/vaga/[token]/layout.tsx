// The vacancy's public page's own frame (parity TR-068): under the root layout of the pages by token, it gives the
// page's error boundary its words, so a page that could not be drawn still says so, with a way to try again.
import type { ReactNode } from "react";
import { t } from "../../../../domains/equipe/index.ts";
import { BrokenWordsProvider } from "./words.tsx";

export default function VacancyLayout({ children }: { children: ReactNode }) {
  return (
    <BrokenWordsProvider
      words={{ title: t("vagas.page.broken_title"), line: t("vagas.page.broken_line"), retry: t("vagas.page.retry") }}
    >
      {children}
    </BrokenWordsProvider>
  );
}
