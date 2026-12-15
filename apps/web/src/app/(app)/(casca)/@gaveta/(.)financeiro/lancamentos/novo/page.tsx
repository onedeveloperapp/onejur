// "Novo lançamento" in the side panel (FI-002, FI-007): the link of "Adicionar", of the books' home or of the entries,
// intercepted, opens it over the page; what was saved is said in the panel, ready for the next one.
import { XIcon } from "@phosphor-icons/react/ssr";
import { financeiroWords as t } from "../../../../../../../domains/financeiro/index.ts";
import { Drawer } from "../../../../../../../ui/drawer.tsx";
import { say } from "../../../../../../../ui/words.ts";
import { EntryBody } from "../../../../financeiro/lancamentos/novo/entry-body.tsx";

export default async function NewEntryDrawer({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const { tipo } = await searchParams;
  return (
    <Drawer title={t("entry.title")} closeLabel={say("drawer.close")} closeIcon={<XIcon size={20} aria-hidden />} wide>
      <EntryBody kind={tipo ?? "receita"} />
    </Drawer>
  );
}
