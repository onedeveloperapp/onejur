// The registration at the bar opened by its own address (parity ID-020): the same body the panel over the list shows.
import { Suspense } from "react";
import { identityWords as t } from "../../../../../../domains/identidade/index.ts";
import { Card } from "../../../../../../ui/card.tsx";
import { PageHeader } from "../../../../../../ui/page-header.tsx";
import { AddRegistrationBody, AddRegistrationSkeleton } from "../practice-parts.tsx";

export const metadata = { title: t("practice.add_title") };

export default function AddRegistrationPage() {
  return (
    <>
      <PageHeader title={t("practice.add_title")} />
      <Card>
        <Suspense fallback={<AddRegistrationSkeleton />}>
          <AddRegistrationBody inPanel={false} />
        </Suspense>
      </Card>
    </>
  );
}
