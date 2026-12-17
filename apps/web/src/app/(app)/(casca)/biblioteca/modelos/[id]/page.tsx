// A model of the library on its own page (parity IA-053, IA-054, IA-058), also downloaded as Word: the firm's,
// changed or removed by a sócio or an advogado, with whether OneJur writes from it; or the platform's, read as it is,
// with "Versão provisória" until the curator reviews it, and copied to the firm's library to change it. A module's
// model is read only by a firm that has the module; the page keeps the module chosen in its links.
import { ArrowLeftIcon, FileTextIcon } from "@phosphor-icons/react/ssr";
import { attorneyPowers } from "@onejur/rules/modelos";
import Link from "next/link";
import { notFound } from "next/navigation";
import { bibliotecaWords as t, readModel } from "../../../../../../domains/biblioteca/index.ts";
import { currentClaims } from "../../../../../../infra/session.ts";
import { ConfirmButton } from "../../../../../../ui/acts-menu.tsx";
import { ButtonLink, buttonClass } from "../../../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../../ui/chip.tsx";
import { InfoHint } from "../../../../../../ui/info-hint.tsx";
import { PageHeader } from "../../../../../../ui/page-header.tsx";
import { shownDay } from "../../../../../../ui/time.ts";
import { removeModelAction } from "../../actions.ts";
import { ModelForm } from "../model-form.tsx";
import { chosenModule, documentWords, errorWords, formOptions, formWords, libraryHref, modelUse } from "../words.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

export const metadata = { title: t("models.title_of") };

export default async function ModelPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const query = await searchParams;
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readModel(claims, id, chosenModule(query)).catch(() => null);
  const back = (
    <Link
      href={libraryHref(chosenModule(query))}
      className="text-primary inline-flex items-center gap-1.5 text-sm font-semibold"
    >
      <ArrowLeftIcon size={16} aria-hidden />
      {t("models.back")}
    </Link>
  );
  if (!read || !read.viewer.ok || !read.models) {
    return (
      <>
        {back}
        <PageHeader title={t("models.title_of")} />
        <CardFailed what={t("models.title_of")} />
      </>
    );
  }
  const { model, models } = read;
  if (!model) {
    return (
      <>
        {back}
        <PageHeader title={t("models.title_of")} />
        <Card>
          <p className="text-text-primary m-0">{t("models.not_found")}</p>
        </Card>
      </>
    );
  }
  // The module of the model, for the links and the form, whether or not it came in the address.
  const chosen = model.module_key ?? chosenModule(query);
  const kindName = models.piece_kinds.find((kind) => kind.key === model.piece_kind)?.name ?? null;
  const areaName = models.areas.find((area) => area.id === model.area_id)?.name ?? null;
  const use = modelUse({ ...model, piece_kind_name: kindName, area_name: areaName });
  // The model as Word, on the firm's letterhead when it sent one in Word (a route of the server writes it).
  const word = (
    <a href={`/api/biblioteca/modelos/${model.id}/word`} download className={buttonClass("outline")}>
      {t("models.word")}
    </a>
  );
  // What a power of attorney grants of the special powers (IA-057), read from its words.
  const powers = model.document === "procuracao" ? attorneyPowers(model.body) : null;
  const powersLine = powers ? (
    <p className="text-text-secondary-dark m-0 text-sm">
      {[
        powers.discharge ? t("powers.discharge_yes") : t("powers.discharge_no"),
        powers.hardship ? t("powers.hardship_yes") : t("powers.hardship_no"),
      ].join(" ")}
    </p>
  ) : null;
  const head = (
    <span className="flex flex-wrap items-center gap-2">
      {documentWords(model.document) ? <Chip>{documentWords(model.document)}</Chip> : null}
      {use ? <span className="text-text-secondary-dark text-sm">{use}</span> : null}
      {model.is_default ? (
        <Chip tone="success">{t("models.default")}</Chip>
      ) : model.provisional ? (
        <Chip tone="warning">{t("models.provisional")}</Chip>
      ) : null}
      {model.prepared || model.from_platform ? (
        <InfoHint
          text={
            model.prepared && model.from_platform
              ? t("models.prepared_copied_hint")
              : model.prepared
                ? t("models.prepared_hint")
                : t("models.copied_hint")
          }
          openLabel={t("models.about")}
          closeLabel={t("models.about_close")}
        />
      ) : null}
    </span>
  );

  if (model.platform) {
    const copy = `/biblioteca/modelos/novo?de=${model.id}${chosen ? `&modulo=${encodeURIComponent(chosen)}` : ""}`;
    return (
      <>
        {back}
        <PageHeader
          title={model.name}
          aside={
            <>
              {word}
              {models.can_write && models.firm.length < models.max ? (
                <ButtonLink href={copy}>{t("models.copy")}</ButtonLink>
              ) : null}
            </>
          }
        />
        <Card>
          {head}
          {powersLine}
          <p className="text-text-muted m-0 text-sm">{t("models.platform_view")}</p>
          <div className="border-grey-100 text-text-primary rounded-lg border p-4 text-sm whitespace-pre-wrap">
            {model.body}
          </div>
        </Card>
      </>
    );
  }

  const changed = model.updated_by
    ? t("models.changed_by", { name: model.updated_by, day: shownDay(model.updated_at) })
    : t("models.changed_on", { day: shownDay(model.updated_at) });
  return (
    <>
      {back}
      <PageHeader title={model.name} aside={word} />
      {query.guardado === "1" ? (
        <p role="status" className="text-text-primary m-0 text-sm">
          {t("models.saved")}
        </p>
      ) : null}
      <Card>
        <CardTitle icon={<FileTextIcon size={22} aria-hidden />}>{t("models.title_of")}</CardTitle>
        {head}
        {powersLine}
        <span className="text-text-muted text-xs">{changed}</span>
        {models.can_write ? (
          <ModelForm
            key={model.id}
            base={model.updated_at}
            defaults={models.firm.filter((m) => m.is_default)}
            initial={{
              id: model.id,
              name: model.name,
              document: model.document,
              proceedingKind: model.proceeding_kind,
              pieceKind: model.piece_kind,
              area: model.area_id,
              module: model.module_key,
              problem: model.problem,
              body: model.body,
              isDefault: model.is_default,
              fromPlatform: model.from_platform,
            }}
            options={formOptions({ ...models, module: model.module_key ?? models.module })}
            words={formWords(models)}
          />
        ) : (
          <>
            <p className="text-text-muted m-0 text-sm">{t("models.read_only")}</p>
            <div className="border-grey-100 text-text-primary rounded-lg border p-4 text-sm whitespace-pre-wrap">
              {model.body}
            </div>
          </>
        )}
      </Card>
      {models.can_write ? (
        <span>
          <ConfirmButton
            variant="text"
            act={{
              key: `remove-${model.id}`,
              label: t("models.remove"),
              title: t("models.remove_confirm"),
              line: t("models.remove_hint"),
              confirm: t("models.remove_confirm"),
              run: removeModelAction.bind(null, model.id),
              after: libraryHref(chosen),
            }}
            words={{
              back: t("models.cancel"),
              confirm: t("models.remove_confirm"),
              save: t("models.remove_confirm"),
              working: t("models.saving"),
              failed: t("error.failed"),
              errors: errorWords(),
            }}
          />
        </span>
      ) : null}
    </>
  );
}
