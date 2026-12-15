// "Editar a vaga" in the side panel (parity TR-067): the link of the vacancy's card, intercepted, opens it over the page.
import { XIcon } from "@phosphor-icons/react/ssr";
import { t } from "../../../../../../../../domains/equipe/index.ts";
import { Drawer } from "../../../../../../../../ui/drawer.tsx";
import { say } from "../../../../../../../../ui/words.ts";
import { VacancyBody } from "../../../../../equipe/vagas/parts.tsx";

export default async function EditVacancyDrawer({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <Drawer
      title={t("vagas.form.title_edit")}
      closeLabel={say("drawer.close")}
      closeIcon={<XIcon size={20} aria-hidden />}
    >
      <VacancyBody id={id} />
    </Drawer>
  );
}
