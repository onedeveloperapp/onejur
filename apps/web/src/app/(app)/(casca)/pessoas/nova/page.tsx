// "Nova pessoa" opened by its own address (parity CA-095): the same body the panel over /pessoas shows.
import { casesWords as t } from "../../../../../domains/casos/index.ts";
import { Card } from "../../../../../ui/card.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { NewPersonBody } from "../../casos/open-parts.tsx";

export const metadata = { title: t("newperson.title") };

export default function NewPersonPage() {
  return (
    <>
      <PageHeader title={t("newperson.title")} />
      <Card>
        <NewPersonBody />
      </Card>
    </>
  );
}
