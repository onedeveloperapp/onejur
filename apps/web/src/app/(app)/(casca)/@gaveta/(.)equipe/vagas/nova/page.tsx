// "Nova vaga" in the side panel (parity TR-067): the button of /equipe/vagas, intercepted, opens it over the page;
// saved, the page opens on the vacancy.
import { XIcon } from "@phosphor-icons/react/ssr";
import { t } from "../../../../../../../domains/equipe/index.ts";
import { Drawer } from "../../../../../../../ui/drawer.tsx";
import { say } from "../../../../../../../ui/words.ts";
import { VacancyBody } from "../../../../equipe/vagas/parts.tsx";

export default function NewVacancyDrawer() {
  return (
    <Drawer
      title={t("vagas.form.title_new")}
      closeLabel={say("drawer.close")}
      closeIcon={<XIcon size={20} aria-hidden />}
    >
      <VacancyBody id={null} />
    </Drawer>
  );
}
