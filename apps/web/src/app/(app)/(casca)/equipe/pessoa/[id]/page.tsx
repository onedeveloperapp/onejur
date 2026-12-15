// A person of the Time opened by their own address (parity TR-062, TR-063): the same body the panel over /equipe shows.
import { Suspense } from "react";
import { t } from "../../../../../../domains/equipe/index.ts";
import { Card } from "../../../../../../ui/card.tsx";
import { PageHeader } from "../../../../../../ui/page-header.tsx";
import { PanelSkeleton, PersonBody } from "../../pessoas-parts.tsx";

export const metadata = { title: t("pessoas.tab.time") };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <>
      <PageHeader title={t("pessoas.tab.time")} />
      <Card>
        <Suspense fallback={<PanelSkeleton />}>
          {UUID.test(id) ? (
            <PersonBody id={id} />
          ) : (
            <p className="text-text-secondary-dark">{t("time.person_not_found")}</p>
          )}
        </Suspense>
      </Card>
    </>
  );
}
