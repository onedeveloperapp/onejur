// A candidate opened by their own address (parity TR-070): the same body the panel over /equipe/vagas shows.
import { t } from "../../../../../../../domains/equipe/index.ts";
import { Card } from "../../../../../../../ui/card.tsx";
import { PageHeader } from "../../../../../../../ui/page-header.tsx";
import { BackLink } from "../../../back-link.tsx";
import { CandidateBody } from "../../parts.tsx";

export const metadata = { title: t("vagas.candidate.title") };

export default async function CandidatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <>
      <BackLink href="/equipe/vagas" label={t("vagas.back_list")} />
      <PageHeader title={t("vagas.candidate.title")} />
      <Card>
        <CandidateBody id={id} />
      </Card>
    </>
  );
}
