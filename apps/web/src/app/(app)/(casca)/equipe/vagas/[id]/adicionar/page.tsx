// "Adicionar candidato" opened by its own address (parity TR-070): the same body the panel over /equipe/vagas shows.
import { t } from "../../../../../../../domains/equipe/index.ts";
import { Card } from "../../../../../../../ui/card.tsx";
import { PageHeader } from "../../../../../../../ui/page-header.tsx";
import { BackLink } from "../../../back-link.tsx";
import { AddCandidateBody } from "../../parts.tsx";

export const metadata = { title: t("vagas.add.title") };

export default async function AddCandidatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <>
      <BackLink href={`/equipe/vagas?vaga=${id}`} label={t("vagas.back_list")} />
      <PageHeader title={t("vagas.add.title")} />
      <Card>
        <AddCandidateBody id={id} />
      </Card>
    </>
  );
}
