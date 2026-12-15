// "Decidir" a line opened by its own address (FI-018): the same body the panel over the conciliation shows.
import { financeiroWords as t } from "../../../../../../../domains/financeiro/index.ts";
import { Card } from "../../../../../../../ui/card.tsx";
import { PageHeader } from "../../../../../../../ui/page-header.tsx";
import { DecideBody } from "./decide-body.tsx";

export const metadata = { title: t("extrato.decide_form.title") };

export default async function DecideLinePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <>
      <PageHeader title={t("extrato.decide_form.title")} />
      <Card>
        <DecideBody id={id} />
      </Card>
    </>
  );
}
