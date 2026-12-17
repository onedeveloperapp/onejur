// A person of the Time opened by their own address (parity TR-062, TR-063): the same body the panel over /equipe shows,
// under the person's name (the page and the tab say whose it is), with the way back to the Time.
import { Suspense } from "react";
import { t } from "../../../../../../domains/equipe/index.ts";
import { Card } from "../../../../../../ui/card.tsx";
import { PageHeader } from "../../../../../../ui/page-header.tsx";
import { BackLink } from "../../back-link.tsx";
import { PanelSkeleton, PersonBody, personName } from "../../pessoas-parts.tsx";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const name = UUID.test(id) ? await personName(id) : null;
  return { title: name ?? t("pessoas.tab.time") };
}

export default async function PersonPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const name = UUID.test(id) ? await personName(id) : null;
  return (
    <>
      <BackLink href="/equipe" label={t("time.back")} />
      <PageHeader title={name ?? t("pessoas.tab.time")} />
      <Card>
        <Suspense fallback={<PanelSkeleton />}>
          {UUID.test(id) ? (
            <PersonBody id={id} named={name !== null} />
          ) : (
            <p className="text-text-secondary-dark">{t("time.person_not_found")}</p>
          )}
        </Suspense>
      </Card>
    </>
  );
}
