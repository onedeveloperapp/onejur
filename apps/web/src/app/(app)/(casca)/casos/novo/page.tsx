// "Abrir um caso à mão" opened by its own address (parity CA-001): the same body the panel over /casos shows.
import { Suspense } from "react";
import { casesWords as t } from "../../../../../domains/casos/index.ts";
import { Card } from "../../../../../ui/card.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { OpenBody, OpenSkeleton } from "../open-parts.tsx";

export const metadata = { title: t("open.title") };

export default function OpenCasePage() {
  return (
    <>
      <PageHeader title={t("open.title")} />
      <Card>
        <Suspense fallback={<OpenSkeleton />}>
          <OpenBody />
        </Suspense>
      </Card>
    </>
  );
}
