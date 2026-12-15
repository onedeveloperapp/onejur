// "Editar a vaga" opened by its own address (parity TR-067): the same body the panel over /equipe/vagas shows.
import { t } from "../../../../../../../domains/equipe/index.ts";
import { Card } from "../../../../../../../ui/card.tsx";
import { PageHeader } from "../../../../../../../ui/page-header.tsx";
import { VacancyBody } from "../../parts.tsx";

export const metadata = { title: t("vagas.form.title_edit") };

export default async function EditVacancyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <>
      <PageHeader title={t("vagas.form.title_edit")} />
      <Card>
        <VacancyBody id={id} />
      </Card>
    </>
  );
}
