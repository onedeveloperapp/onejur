// Who pays, opened by its own address (parity ID-055): the same body the panel over the page shows.
import { Suspense } from "react";
import { billingWords as t } from "../../../../../../domains/escritorio/index.ts";
import { Card } from "../../../../../../ui/card.tsx";
import { PageHeader } from "../../../../../../ui/page-header.tsx";
import { PayerBody, PayerSkeleton } from "../payer-parts.tsx";

export const metadata = { title: t("payer.change_title") };

export default function PayerPage() {
  return (
    <>
      <PageHeader title={t("payer.change_title")} />
      <Card>
        <Suspense fallback={<PayerSkeleton />}>
          <PayerBody inPanel={false} />
        </Suspense>
      </Card>
    </>
  );
}
