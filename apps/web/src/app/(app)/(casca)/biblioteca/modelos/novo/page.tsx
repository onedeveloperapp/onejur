// A new model of the firm's library (parity IA-053, IA-054): written from scratch, or a copy of a platform's model the
// firm may read (?de=), which keeps its text and its use and becomes the firm's to change. In a module chosen
// (?modulo=) the model is that module's. Only a sócio or an advogado, and only under the firm's limit.
import { ArrowLeftIcon, FileTextIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { bibliotecaWords as t, readModel } from "../../../../../../domains/biblioteca/index.ts";
import { currentClaims } from "../../../../../../infra/session.ts";
import { Card, CardTitle } from "../../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../../ui/card-failed.tsx";
import { PageHeader } from "../../../../../../ui/page-header.tsx";
import { ModelForm } from "../model-form.tsx";
import { chosenModule, formOptions, formWords, libraryHref } from "../words.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

export const metadata = { title: t("models.new_title") };

export default async function NewModelPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const from = typeof query.de === "string" && UUID.test(query.de) ? query.de : null;
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readModel(claims, from, chosenModule(query)).catch(() => null);
  const ok = read && read.viewer.ok && read.models;
  // Only a platform's model is copied here; the firm's own is changed on its page.
  const source = ok && read.model?.platform ? read.model : null;
  const chosen = source?.module_key ?? chosenModule(query);
  const back = (
    <Link href={libraryHref(chosen)} className="text-primary inline-flex items-center gap-1.5 text-sm font-semibold">
      <ArrowLeftIcon size={16} aria-hidden />
      {t("models.back")}
    </Link>
  );
  const title = source ? t("models.copy_title", { name: source.name }) : t("models.new_title");
  if (!ok) {
    return (
      <>
        {back}
        <PageHeader title={title} />
        <CardFailed what={t("models.title")} />
      </>
    );
  }
  const models = read.models!;
  // A module's model only where the firm has the module: the read names it only then.
  const scope = source?.module_key ?? models.module;
  if (!models.can_write || models.firm.length >= models.max) {
    return (
      <>
        {back}
        <PageHeader title={title} />
        <Card>
          <p className="text-text-primary m-0">
            {models.can_write ? t("models.limit", { max: models.max }) : t("models.read_only")}
          </p>
        </Card>
      </>
    );
  }
  return (
    <>
      {back}
      <PageHeader title={title} />
      <Card>
        <CardTitle icon={<FileTextIcon size={22} aria-hidden />}>{t("models.title_of")}</CardTitle>
        <ModelForm
          base={source?.id ?? ""}
          defaults={models.firm.filter((m) => m.is_default)}
          initial={{
            id: null,
            name: source?.name ?? "",
            document: source?.document ?? "peticao",
            proceedingKind: source?.proceeding_kind ?? null,
            pieceKind: source?.piece_kind ?? null,
            area: null,
            module: scope,
            problem: null,
            body: source?.body ?? "",
            isDefault: true,
            fromPlatform: source?.id ?? null,
          }}
          options={formOptions({ ...models, module: scope })}
          words={formWords(models)}
        />
      </Card>
    </>
  );
}
