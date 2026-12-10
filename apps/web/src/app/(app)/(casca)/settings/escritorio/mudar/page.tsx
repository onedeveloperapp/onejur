// The firm's data opened by its own address (parity ID-021, ID-022): the same body the panel over the page shows.
import { Suspense } from "react";
import { identityWords as t } from "../../../../../../domains/identidade/index.ts";
import { Card } from "../../../../../../ui/card.tsx";
import { PageHeader } from "../../../../../../ui/page-header.tsx";
import { OfficeBody, OfficeSkeleton } from "../office-parts.tsx";

export const metadata = { title: t("firm.change_title") };

export default function ChangeOfficePage() {
  return (
    <>
      <PageHeader title={t("firm.change_title")} />
      <Card>
        <Suspense fallback={<OfficeSkeleton />}>
          <OfficeBody inPanel={false} />
        </Suspense>
      </Card>
    </>
  );
}
