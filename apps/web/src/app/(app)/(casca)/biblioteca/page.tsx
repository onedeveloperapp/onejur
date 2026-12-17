// The firm's library (parity IA-051, IA-053, IA-054, IA-055, IA-059, IA-060; docs/PLANO.md F5, /biblioteca): first what
// waits on a person (a use OneJur cannot write for lack of a model, a model made of a document that asks, waits to be
// checked or was refused), each one press from its answer; then what is in force for each use, before any list (the
// petition of each of the firm's areas, or of the module chosen, and the power of attorney: the firm's model, the
// platform's or none, said in the colour of attention); then a model made by OneJur of a document the firm already
// uses, since a registration starts from documents; the firm's models (one per use is the one OneJur writes from, each
// opened on its own page) and the platform's; and the verified sources a piece may cite, the firm's (a sócio or an
// advogado adds one as a piece cites it, with the official address where it was checked, or retires it saying why)
// and the platform's, general first. The "Área" filter (?area=, ?modulo=) is offered only where the firm has more
// than one area or a module, and is applied on the server, so the tiles and the lists agree. A piece is approved only
// when all it cites is here; ?fonte= opens the form of a source with the citation a piece came to register.
import { BooksIcon, FileArrowUpIcon, FileTextIcon, HourglassIcon, StackIcon } from "@phosphor-icons/react/ssr";
import { MODEL_DOCUMENTS } from "@onejur/rules/modelos";
import Link from "next/link";
import {
  bibliotecaHas as has,
  bibliotecaRefusal as refusal,
  bibliotecaWords as t,
  readLibrary,
  usesInForce,
  usesWithout,
  type FirmModel,
  type LibrarySource,
  type PlatformModel,
  type UseInForce,
  type UseLine,
} from "../../../../domains/biblioteca/index.ts";
import { LiveTopics } from "../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../infra/session.ts";
import { ConfirmButton } from "../../../../ui/acts-menu.tsx";
import { ButtonLink } from "../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { cn } from "../../../../ui/cn.ts";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { InfoHint } from "../../../../ui/info-hint.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { shownDay } from "../../../../ui/time.ts";
import { retireSourceAction } from "./actions.ts";
import { ImportPanel, type ImportShown } from "./import-panel.tsx";
import { importDocuments, importsShown, importWords } from "./import-words.ts";
import { documentWords, modelUse } from "./modelos/words.ts";
import { SourceForm, type SourceWords } from "./source-form.tsx";

export const metadata = { title: t("library.title") };

const ERRORS = [
  "not_allowed",
  "not_in_visit",
  "citation_none",
  "citation_many",
  "citation_no_norm",
  "citation_no_issuer",
  "citation_no_year",
  "citation_unreadable",
  "source_title",
  "source_url",
  "source_exists",
  "source_not_found",
  "retire_reason",
] as const;

/** How many of the platform's sources show before "Ver as outras". */
const PLATFORM_FIRST = 5;

function formWords(): SourceWords {
  return {
    open: t("sources.add"),
    citation: t("sources.citation"),
    citationHint: t("sources.citation_hint"),
    title: t("sources.title_field"),
    quote: t("sources.quote"),
    quoteBefore: t("sources.quote_before"),
    inForce: t("sources.in_force"),
    url: t("sources.url"),
    note: t("sources.note"),
    save: t("sources.save"),
    saving: t("sources.saving"),
    cancel: t("sources.cancel"),
    saved: t("sources.saved", { citation: "{citation}" }),
    failed: t("error.failed"),
    errors: Object.fromEntries(ERRORS.map((code) => [code, refusal(code)])),
  };
}

function kindWords(kind: string): string | null {
  const key = `kind.${kind}`;
  return has(key) ? t(key) : null;
}

/** A source in one line (its citation, its kind, its title); its passage, its check and its acts open under it. */
function Source({ source, canWrite }: { source: LibrarySource; canWrite: boolean }) {
  const retired = source.retired_at !== null;
  return (
    <li className="border-grey-100 flex flex-col gap-1 border-t py-3 first:border-t-0 first:pt-0">
      <span className="flex flex-wrap items-center gap-2">
        <span className={retired ? "text-text-muted font-semibold" : "text-text-primary font-semibold"}>
          {source.citation}
        </span>
        {kindWords(source.kind) ? <Chip>{kindWords(source.kind)}</Chip> : null}
      </span>
      <span className="text-text-secondary-dark text-sm">{source.title}</span>
      {retired ? (
        <span className="text-text-muted text-sm">
          {t("sources.retired", { day: shownDay(source.retired_at!), reason: source.retired_reason ?? "" })}
        </span>
      ) : null}
      <details className="text-sm">
        <summary className="text-text-secondary-dark cursor-pointer">{t("sources.detail")}</summary>
        <div className="mt-2 flex flex-col gap-2">
          {source.quote ? <p className="text-text-primary m-0 whitespace-pre-line">{source.quote}</p> : null}
          {source.quote_before ? (
            <p className="text-text-muted m-0 whitespace-pre-line">
              {t("sources.quote_before")}: {source.quote_before}
            </p>
          ) : null}
          {source.note ? <span className="text-text-muted">{source.note}</span> : null}
          <span className="text-text-muted text-xs">
            {[
              source.platform
                ? t("sources.checked_on", { day: shownDay(source.verified_at) })
                : t("sources.checked_by", { name: source.verified_by ?? "", day: shownDay(source.verified_at) }),
              source.in_force_from
                ? t("sources.in_force_from", { day: shownDay(`${source.in_force_from}T12:00:00Z`) })
                : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
          <span className="flex flex-wrap items-center gap-3">
            <a
              href={source.source_url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary text-sm font-semibold"
            >
              {t("sources.official")}
            </a>
            {canWrite && !source.platform && !retired && source.id ? (
              <ConfirmButton
                variant="text"
                act={{
                  key: `retire-${source.id}`,
                  label: t("sources.retire"),
                  title: t("sources.retire_confirm"),
                  line: t("sources.retire_hint"),
                  confirm: t("sources.retire_confirm"),
                  note: { label: t("sources.retire_reason"), minLength: 4, maxLength: 500 },
                  run: retireSourceAction.bind(null, source.id),
                }}
                words={{
                  back: t("sources.cancel"),
                  confirm: t("sources.retire_confirm"),
                  save: t("sources.retire_confirm"),
                  working: t("sources.saving"),
                  failed: t("error.failed"),
                  errors: Object.fromEntries(ERRORS.map((code) => [code, refusal(code)])),
                }}
              />
            ) : null}
          </span>
        </div>
      </details>
    </li>
  );
}

/** The use a default answers: what it writes, for which lawsuit, which piece and which module. */
const defaultSlot = (model: {
  document: string;
  proceeding_kind: string | null;
  piece_kind: string | null;
  module_key: string | null;
}) => [model.document, model.proceeding_kind ?? "", model.piece_kind ?? "", model.module_key ?? ""].join("|");

/** What sits behind the "i" of a firm's model: who prepared it, and where it came from. */
function aboutModel(model: FirmModel): string | null {
  if (model.prepared && model.from_platform) return t("models.prepared_copied_hint");
  if (model.prepared) return t("models.prepared_hint");
  if (model.from_platform) return t("models.copied_hint");
  return null;
}

/** A model in one line: its name, its one state on the right (the most urgent), what it writes and for which use. */
function ModelRow({
  model,
  href,
  writes,
}: {
  model: FirmModel | PlatformModel;
  href: string;
  /** Whether OneJur writes from it now. */
  writes: boolean;
}) {
  const firm = "area_name" in model ? model : null;
  const kind = documentWords(model.document);
  const below = [
    kind && !model.name.toLowerCase().startsWith(kind.toLowerCase()) ? kind : null,
    modelUse(model) || null,
  ]
    .filter(Boolean)
    .join(" · ");
  const about = firm ? aboutModel(firm) : null;
  const provisional = "provisional" in model && model.provisional;
  return (
    <li className="border-grey-100 flex items-start justify-between gap-3 border-t py-3 first:border-t-0 first:pt-0">
      <span className="flex min-w-0 flex-col gap-1">
        <span className="flex items-center gap-1">
          <Link href={href} className="text-text-primary hover:text-primary font-semibold">
            {model.name}
          </Link>
          {about ? <InfoHint text={about} openLabel={t("models.about")} closeLabel={t("models.about_close")} /> : null}
        </span>
        {below ? <span className="text-text-secondary-dark text-sm">{below}</span> : null}
        {firm ? (
          <span className="text-text-muted text-xs">
            {firm.updated_by
              ? t("models.changed_by", { name: firm.updated_by, day: shownDay(firm.updated_at) })
              : t("models.changed_on", { day: shownDay(firm.updated_at) })}
          </span>
        ) : null}
      </span>
      {writes ? (
        <Chip tone="success" className="shrink-0">
          {t("models.default")}
        </Chip>
      ) : provisional ? (
        <Chip tone="warning" className="shrink-0">
          {t("models.provisional")}
        </Chip>
      ) : null}
    </li>
  );
}

/** The address of the library in the view chosen, with what else the link asks. */
function libraryHref(view: { area: string | null; module: string | null }, extra: Record<string, string> = {}) {
  const query = new URLSearchParams();
  if (view.area) query.set("area", view.area);
  if (view.module) query.set("modulo", view.module);
  for (const [key, value] of Object.entries(extra)) query.set(key, value);
  const text = query.toString();
  return `/biblioteca${text ? `?${text}` : ""}`;
}

/** The areas to choose: every area together by default, then each of the firm's areas, then each of its modules. */
function AreaFilter({
  areas,
  modules,
  view,
}: {
  areas: { id: string; name: string }[];
  modules: { key: string; name: string }[];
  view: { area: string | null; module: string | null };
}) {
  const chips = [
    { key: "todas", name: t("filter.all"), href: "/biblioteca", chosen: !view.area && !view.module },
    ...areas.map((area) => ({
      key: area.id,
      name: area.name,
      href: libraryHref({ area: area.id, module: null }),
      chosen: view.area === area.id,
    })),
    ...modules.map((module) => ({
      key: module.key,
      name: module.name,
      href: libraryHref({ area: null, module: module.key }),
      chosen: view.module === module.key,
    })),
  ];
  return (
    <nav aria-label={t("filter.label")} className="flex flex-wrap items-center gap-2">
      {chips.map((chip) => (
        <Link
          key={chip.key}
          href={chip.href}
          aria-current={chip.chosen ? "page" : undefined}
          className={cn(
            "inline-flex h-10 items-center rounded-full border px-4 text-sm font-semibold no-underline",
            chip.chosen ? "border-primary bg-primary-tint text-text-primary" : "border-grey-100 text-text-primary",
          )}
        >
          {chip.name}
        </Link>
      ))}
    </nav>
  );
}

/** The name of a use: "Petição de Consumidor", "Petição", "Procuração". */
function useTitle(use: UseInForce): string {
  if (use.document === "procuracao") return t("uses.power");
  const name = use.area?.name ?? use.module?.name ?? null;
  return name ? t("uses.petition_of", { name }) : t("uses.petition");
}

/** The sentence of one line of a use: the firm's model, the platform's, its general text, or none. */
function lineWords(line: UseLine): string {
  if (line.source === "firm" && line.model) return t("uses.firm", { name: line.model.name });
  if (line.source === "platform" && line.model) {
    return line.model.provisional
      ? t("uses.platform_provisional", { name: line.model.name })
      : t("uses.platform", { name: line.model.name });
  }
  if (line.source === "platform") return t("uses.platform_text");
  return t("uses.none");
}

function UseTile({ use, sendHref, suffix }: { use: UseInForce; sendHref: string | null; suffix: string }) {
  const own = use.lines.every((line) => line.source === "firm");
  return (
    <li className="border-grey-100 flex flex-col gap-2 rounded-lg border p-4">
      <span className="text-text-primary font-semibold">{useTitle(use)}</span>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {use.lines.map((line) => (
          <li key={line.kind ?? "ambos"} className="flex flex-col gap-0.5 text-sm">
            {line.kind ? <span className="text-text-muted text-xs">{t(`proceeding.${line.kind}`)}</span> : null}
            <span className="flex items-start gap-2">
              {line.source === "none" ? (
                <span aria-hidden className="bg-warning mt-1.5 size-2 shrink-0 rounded-full" />
              ) : null}
              {line.model ? (
                <Link
                  href={`/biblioteca/modelos/${line.model.id}${suffix}`}
                  className="text-text-primary hover:text-primary"
                >
                  {lineWords(line)}
                </Link>
              ) : (
                <span className="text-text-primary">{lineWords(line)}</span>
              )}
            </span>
          </li>
        ))}
      </ul>
      {sendHref && !own ? (
        <span>
          <ButtonLink variant="outline" size="sm" href={sendHref}>
            {t("uses.send")}
          </ButtonLink>
        </span>
      ) : null}
    </li>
  );
}

/** The sentence of a use OneJur cannot write, with the kind of lawsuit when only one kind lacks its model. */
function missingWords(use: UseInForce): string[] {
  const name = use.area?.name ?? use.module?.name ?? null;
  const none = use.lines.filter((line) => line.source === "none");
  if (none.length === use.lines.length) {
    return [name ? t("waits.petition_of", { name }) : t("waits.petition")];
  }
  return none.map((line) => {
    const where = t(`waits.where_${line.kind ?? "juizado"}`);
    return name ? t("waits.petition_kind_of", { name, where }) : t("waits.petition_kind", { where });
  });
}

/** What a request that waits on a person asks: its answer, its check, or a look at why it was refused. */
function requestAct(request: ImportShown): string | null {
  if (request.status === "asking") return t("waits.answer");
  if (request.status === "ready" || (request.status === "saved" && request.savedAlone)) return t("waits.check");
  if (request.status === "refused" || request.status === "failed") return t("waits.see");
  return null;
}

export default async function LibraryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const chosen =
    typeof params.modulo === "string" && /^[a-z][a-z0-9_-]{1,39}$/u.test(params.modulo) ? params.modulo : null;
  const asked = typeof params.documento === "string" ? params.documento : "";
  const initialExpected = (MODEL_DOCUMENTS as readonly string[]).includes(asked) ? asked : "";
  const citation = typeof params.fonte === "string" ? params.fonte.trim().slice(0, 300) : "";
  const header = <PageHeader title={t("library.title")} hint={t("library.hint")} />;
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readLibrary(claims, chosen).catch(() => null);
  if (!read || !read.viewer.ok || !read.library || !read.models) {
    return (
      <>
        {header}
        <CardFailed what={t("sources.title")} />
      </>
    );
  }
  const { sources, can_write: canWrite } = read.library;
  const models = read.models;
  const area = models.module ? null : (models.areas.find((a) => a.id === params.area)?.id ?? null);
  const view = { area, module: models.module };
  const suffix = models.module ? `?modulo=${encodeURIComponent(models.module)}` : "";
  const firmSources = sources.filter((s) => !s.platform);
  const liveSources = firmSources.filter((s) => !s.retired_at);
  const retiredSources = firmSources.filter((s) => s.retired_at);
  const platformSources = sources.filter((s) => s.platform);
  // The firm's models of the view: an area's own and the general ones, when an area is chosen.
  const firmModels = area ? models.firm.filter((m) => m.area_id === null || m.area_id === area) : models.firm;
  const canSend = models.can_write && models.firm.length < models.max;
  const requests = importsShown(read.imports ?? [], models, suffix);
  // Where the firm has a default of its own for a use (with no area or problem, which only narrow it), OneJur writes
  // from that one, not from the platform's.
  const firmDefaults = new Set(
    models.firm.filter((m) => m.is_default && !m.area_id && !m.problem).map((m) => defaultSlot(m)),
  );
  const uses = usesInForce({
    firm: models.firm,
    platform: models.platform,
    areas: models.areas,
    module: models.module ? { key: models.module, name: models.module_name ?? models.module } : null,
    area,
  });
  const sendHref = (document: string) =>
    canSend ? `${libraryHref(view, { documento: document })}#do-documento` : null;
  const waits = models.can_write
    ? [
        ...usesWithout(uses).flatMap((use) =>
          missingWords(use).map((line, at) => ({
            key: `${use.key}:${at}`,
            line,
            act: canSend ? t("uses.send") : null,
            href: sendHref(use.document),
          })),
        ),
        ...requests.flatMap((request) => {
          const act = requestAct(request);
          return act ? [{ key: request.id, line: request.state, act, href: `#pedido-${request.id}` }] : [];
        }),
      ]
    : [];
  const showFilter = models.modules.length > 0 || models.areas.length > 1;
  const addActs = canSend ? (
    <span className="flex flex-wrap items-center gap-3">
      <ButtonLink variant="outline" href={`${libraryHref(view)}#do-documento`}>
        {t("models.add_document")}
      </ButtonLink>
      <Link href={`/biblioteca/modelos/novo${suffix}`} className="text-text-secondary-dark text-sm font-semibold">
        {t("models.add_hand")}
      </Link>
    </span>
  ) : null;
  return (
    <>
      {header}
      {showFilter ? <AreaFilter areas={models.areas} modules={models.modules} view={view} /> : null}
      {waits.length > 0 ? (
        <Card>
          <CardTitle icon={<HourglassIcon size={22} aria-hidden />} aside={String(waits.length)}>
            {t("waits.title")}
          </CardTitle>
          <ul className="m-0 flex list-none flex-col p-0">
            {waits.map((wait) => (
              <li
                key={wait.key}
                className="border-grey-100 flex flex-wrap items-center justify-between gap-3 border-t py-3 first:border-t-0 first:pt-0"
              >
                <span className="text-text-primary min-w-0 flex-1 text-sm">{wait.line}</span>
                {wait.act && wait.href ? (
                  <ButtonLink variant="outline" size="sm" href={wait.href}>
                    {wait.act}
                  </ButtonLink>
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
      <Card>
        <CardTitle icon={<StackIcon size={22} aria-hidden />} hint={t("uses.hint")}>
          {t("uses.title")}
        </CardTitle>
        <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 md:grid-cols-2">
          {uses.map((use) => (
            <UseTile
              key={use.key}
              use={use}
              sendHref={models.can_write ? sendHref(use.document) : null}
              suffix={suffix}
            />
          ))}
        </ul>
      </Card>
      {models.can_write || requests.length > 0 ? (
        <Card id="do-documento" className="scroll-mt-24">
          <CardTitle icon={<FileArrowUpIcon size={22} aria-hidden />}>{t("imports.title")}</CardTitle>
          <ImportPanel
            requests={requests}
            documents={importDocuments()}
            module={models.module}
            initialExpected={initialExpected}
            canWrite={canSend}
            words={importWords()}
          />
        </Card>
      ) : null}
      <Card>
        <CardTitle
          icon={<FileTextIcon size={22} aria-hidden />}
          aside={area ? String(firmModels.length) : t("models.count", { count: models.firm.length, max: models.max })}
        >
          {t("models.title")}
        </CardTitle>
        {!models.can_write ? (
          <p className="text-text-muted m-0 text-sm">{t("models.read_only")}</p>
        ) : models.firm.length >= models.max ? (
          <p className="text-text-primary m-0 text-sm">{t("models.limit", { max: models.max })}</p>
        ) : firmModels.length > 0 ? (
          addActs
        ) : null}
        {firmModels.length === 0 ? (
          <EmptyState
            icon={<FileTextIcon size={32} />}
            title={t("models.empty_title")}
            line={t("models.empty_line")}
            action={addActs}
          />
        ) : (
          <ul className="flex flex-col">
            {firmModels.map((model) => (
              <ModelRow
                key={model.id}
                model={model}
                href={`/biblioteca/modelos/${model.id}${suffix}`}
                writes={model.is_default}
              />
            ))}
          </ul>
        )}
      </Card>
      <Card>
        <CardTitle
          icon={<FileTextIcon size={22} aria-hidden />}
          aside={String(models.platform.length)}
          hint={t("models.platform_hint")}
        >
          {t("models.platform")}
        </CardTitle>
        <ul className="flex flex-col">
          {models.platform.map((model) => (
            <ModelRow
              key={model.id}
              model={model}
              href={`/biblioteca/modelos/${model.id}${suffix}`}
              writes={model.is_default && !firmDefaults.has(defaultSlot(model))}
            />
          ))}
        </ul>
      </Card>
      <Card>
        <CardTitle icon={<BooksIcon size={22} aria-hidden />} aside={String(liveSources.length)}>
          {t("sources.firm")}
        </CardTitle>
        {!canWrite ? <p className="text-text-muted m-0 text-sm">{t("sources.read_only")}</p> : null}
        {canWrite && (liveSources.length > 0 || citation) ? (
          <SourceForm key={citation} words={formWords()} initial={citation} />
        ) : null}
        {liveSources.length === 0 ? (
          citation ? null : (
            <EmptyState
              icon={<BooksIcon size={32} />}
              title={t("sources.empty_title")}
              line={t("sources.empty_line")}
              action={canWrite ? <SourceForm words={formWords()} /> : null}
            />
          )
        ) : (
          <ul className="flex flex-col">
            {liveSources.map((source) => (
              <Source key={source.id ?? source.key} source={source} canWrite={canWrite} />
            ))}
          </ul>
        )}
        {retiredSources.length > 0 ? (
          <details className="text-sm">
            <summary className="text-text-secondary-dark cursor-pointer font-semibold">
              {t("sources.retired_title", { count: retiredSources.length })}
            </summary>
            <ul className="mt-2 flex flex-col">
              {retiredSources.map((source) => (
                <Source key={source.id ?? source.key} source={source} canWrite={canWrite} />
              ))}
            </ul>
          </details>
        ) : null}
      </Card>
      <Card>
        <CardTitle icon={<BooksIcon size={22} aria-hidden />} aside={String(platformSources.length)}>
          {t("sources.platform")}
        </CardTitle>
        <ul className="flex flex-col">
          {platformSources.slice(0, PLATFORM_FIRST).map((source) => (
            <Source key={source.key} source={source} canWrite={false} />
          ))}
        </ul>
        {platformSources.length > PLATFORM_FIRST ? (
          <details className="text-sm">
            <summary className="text-text-secondary-dark cursor-pointer font-semibold">
              {t("sources.more", { count: platformSources.length - PLATFORM_FIRST })}
            </summary>
            <ul className="mt-2 flex flex-col">
              {platformSources.slice(PLATFORM_FIRST).map((source) => (
                <Source key={source.key} source={source} canWrite={false} />
              ))}
            </ul>
          </details>
        ) : null}
      </Card>
      <LiveTopics topics={["biblioteca"]} />
    </>
  );
}
