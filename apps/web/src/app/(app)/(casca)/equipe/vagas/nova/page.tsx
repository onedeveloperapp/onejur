// "Nova vaga" opened by its own address (parity TR-067): the same body the panel over /equipe/vagas shows.
import { t } from "../../../../../../domains/equipe/index.ts";
import { Card } from "../../../../../../ui/card.tsx";
import { PageHeader } from "../../../../../../ui/page-header.tsx";
import { BackLink } from "../../back-link.tsx";
import { VacancyBody } from "../parts.tsx";

export const metadata = { title: t("vagas.form.title_new") };

export default function NewVacancyPage() {
  return (
    <>
      <BackLink href="/equipe/vagas" label={t("vagas.back_list")} />
      <PageHeader title={t("vagas.form.title_new")} />
      <Card>
        <VacancyBody id={null} />
      </Card>
    </>
  );
}
