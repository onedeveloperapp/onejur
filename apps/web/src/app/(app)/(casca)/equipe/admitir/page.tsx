// The admission opened by its own address (parity TR-061): the same body the panel over /equipe shows.
import { Suspense } from "react";
import { t } from "../../../../../domains/equipe/index.ts";
import { Card } from "../../../../../ui/card.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { BackLink } from "../back-link.tsx";
import { AdmitBody, PanelSkeleton } from "../pessoas-parts.tsx";

export const metadata = { title: t("time.admit_title") };

export default function AdmitPage() {
  return (
    <>
      <BackLink href="/equipe" label={t("time.back")} />
      <PageHeader title={t("time.admit_title")} />
      <Card>
        <Suspense fallback={<PanelSkeleton />}>
          <AdmitBody />
        </Suspense>
      </Card>
    </>
  );
}
