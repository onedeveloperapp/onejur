// "Nova pessoa" in the side panel (parity CA-095; the product rule "every registration opens in a panel at the side"):
// the link on /pessoas or in "Adicionar", intercepted, opens it over the page; registering goes to the person's page.
import { XIcon } from "@phosphor-icons/react/ssr";
import { casesWords as t } from "../../../../../../domains/casos/index.ts";
import { Drawer } from "../../../../../../ui/drawer.tsx";
import { say } from "../../../../../../ui/words.ts";
import { NewPersonBody } from "../../../casos/open-parts.tsx";

export default function NewPersonDrawer() {
  return (
    <Drawer title={t("newperson.title")} closeLabel={say("drawer.close")} closeIcon={<XIcon size={20} aria-hidden />}>
      <NewPersonBody />
    </Drawer>
  );
}
