// The invitation opened by its own address (parity ID-017): the same body the panel over /equipe shows.
import { Suspense } from "react";
import { identityWords as t } from "../../../../../domains/identidade/index.ts";
import { t as equipeWords } from "../../../../../domains/equipe/index.ts";
import { Card } from "../../../../../ui/card.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { BackLink } from "../back-link.tsx";
import { InviteBody, InviteSkeleton } from "../team-parts.tsx";

export const metadata = { title: t("team.invite_title") };

export default function InvitePage() {
  return (
    <>
      <BackLink href="/equipe" label={equipeWords("time.back")} />
      <PageHeader title={t("team.invite_title")} />
      <Card>
        <Suspense fallback={<InviteSkeleton />}>
          <InviteBody />
        </Suspense>
      </Card>
    </>
  );
}
