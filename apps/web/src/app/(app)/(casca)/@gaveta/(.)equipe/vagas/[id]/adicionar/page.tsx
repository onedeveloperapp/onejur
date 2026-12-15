// "Adicionar candidato" in the side panel (parity TR-070): the board's button, intercepted, opens it over the page.
import { XIcon } from "@phosphor-icons/react/ssr";
import { t } from "../../../../../../../../domains/equipe/index.ts";
import { Drawer } from "../../../../../../../../ui/drawer.tsx";
import { say } from "../../../../../../../../ui/words.ts";
import { AddCandidateBody } from "../../../../../equipe/vagas/parts.tsx";

export default async function AddCandidateDrawer({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Drawer title={t("vagas.add.title")} closeLabel={say("drawer.close")} closeIcon={<XIcon size={20} aria-hidden />}>
      <AddCandidateBody id={id} />
    </Drawer>
  );
}
