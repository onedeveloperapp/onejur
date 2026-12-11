// One decision of "O que o OneJur decide" opened by its own address (parity IA-019): the same body the side panel over
// the page shows.
import { Suspense } from "react";
import { iaWords as t } from "../../../../../../domains/ia/index.ts";
import { Card } from "../../../../../../ui/card.tsx";
import { PageHeader } from "../../../../../../ui/page-header.tsx";
import { ChoiceBody, ChoiceSkeleton } from "../autonomy-parts.tsx";

export const metadata = { title: t("autonomy.change_title") };

export default async function ChangeDecisionPage({ params }: { params: Promise<{ decisao: string }> }) {
  const { decisao } = await params;
  return (
    <>
      <PageHeader title={t("autonomy.change_title")} />
      <Card>
        <Suspense fallback={<ChoiceSkeleton />}>
          <ChoiceBody decision={decisao} inPanel={false} />
        </Suspense>
      </Card>
    </>
  );
}
