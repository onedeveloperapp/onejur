// A candidate's panel over the board (parity TR-070): a card's name, intercepted, opens it over the page.
import { XIcon } from "@phosphor-icons/react/ssr";
import { t } from "../../../../../../../../domains/equipe/index.ts";
import { Drawer } from "../../../../../../../../ui/drawer.tsx";
import { say } from "../../../../../../../../ui/words.ts";
import { CandidateBody } from "../../../../../equipe/vagas/parts.tsx";

export default async function CandidateDrawer({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Drawer
      title={t("vagas.candidate.title")}
      closeLabel={say("drawer.close")}
      closeIcon={<XIcon size={20} aria-hidden />}
      wide
    >
      <CandidateBody id={id} />
    </Drawer>
  );
}
