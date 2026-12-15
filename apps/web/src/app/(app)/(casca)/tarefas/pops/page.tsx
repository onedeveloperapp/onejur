// The firm's POPs (parity TR-032, TR-033): what is in force for each event first (a confirmed deadline of each act, a
// case opened, which OneJur applies by itself, an admission, an exit, by hand), each POP with its steps, when each falls
// and who does it, and how many times it was applied; then the archived ones with why. A new POP starts from the firm's
// written procedure, read by OneJur (which may err) and given back at once; writing by hand stays below it. Who decides
// for the firm and the controladoria write; everyone of the firm reads. The page follows the firm's tasks by itself.
import { ArrowLeftIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { Pops } from "../../../../../domains/tarefas/client.ts";
import { readPopsPage, tarefasIslandWords, tarefasWords as t } from "../../../../../domains/tarefas/index.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { LiveLine } from "../../../../../ui/live-line.tsx";
import { liveWords } from "../../../../../ui/live-words.ts";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import {
  archivePopAction,
  finishPopFileAction,
  forgetPopFileAction,
  readPopFileAction,
  savePopAction,
  startPopFileAction,
} from "../actions.ts";

export const metadata = { title: t("pops.page_title") };

export default async function PopsPage() {
  const claims = await currentClaims();
  if (!claims) return null;
  const back = (
    <Link href="/tarefas" className="text-text-secondary-dark inline-flex items-center gap-1.5 text-sm no-underline">
      <ArrowLeftIcon size={16} aria-hidden />
      {t("pops.back")}
    </Link>
  );
  const read = await readPopsPage(claims).catch(() => null);
  if (!read?.viewer.ok || !read.page) {
    return (
      <>
        {back}
        <PageHeader title={t("pops.page_title")} hint={t("pops.page_hint")} />
        <CardFailed what={t("pops.what")} />
      </>
    );
  }
  const readOnly = Boolean(read.viewer.visit);
  const errors = tarefasIslandWords(["error."]);
  return (
    <>
      {back}
      <PageHeader title={t("pops.page_title")} hint={t("pops.page_hint")} aside={<LiveLine words={liveWords()} />} />
      <Pops
        page={{ ...read.page, can_edit: read.page.can_edit && !readOnly }}
        words={tarefasIslandWords(["pops.", "panel.", "field.", "new.", "error."])}
        readWords={{
          choose: t("pops.read_choose"),
          lead: t("pops.read_lead"),
          sending: t("pops.read_sending"),
          reading: t("pops.read_reading"),
          slow: t("pops.read_slow"),
          failed: t("error.failed"),
          errors: Object.fromEntries(Object.entries(errors).map(([key, text]) => [key.slice("error.".length), text])),
        }}
        actsWords={{
          back: t("acts.back"),
          confirm: t("acts.confirm"),
          save: t("acts.confirm"),
          working: t("acts.working"),
          failed: t("error.failed"),
          errors: Object.fromEntries(Object.entries(errors).map(([key, text]) => [key.slice("error.".length), text])),
        }}
        actions={{
          save: savePopAction,
          archive: archivePopAction,
          read: { start: startPopFileAction, finish: finishPopFileAction, request: readPopFileAction },
          forget: forgetPopFileAction,
        }}
      />
      <LiveTopics topics={["tarefas"]} />
    </>
  );
}
