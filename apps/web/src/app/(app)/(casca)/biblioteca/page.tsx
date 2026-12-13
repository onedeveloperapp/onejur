// The firm's library (parity IA-051, IA-053, IA-054, IA-055, IA-059, IA-060; docs/PLANO.md F5, /biblioteca): a model
// made by OneJur of a document the firm already uses, first, since a registration starts from documents; the models
// OneJur writes from, the firm's (one per use is the one OneJur writes from, each opened on its own page) and the
// platform's, which OneJur writes from where the firm has none of the same use; and the verified sources a
// piece may cite, the firm's (a sócio or an advogado adds one as a piece cites it, with the official address where it
// was checked, or retires it saying why) and the platform's, general first: a module's only once a person chose that
// module (?modulo=) and the firm has it. A piece is approved only when all it cites is here.
import { BooksIcon, FileArrowUpIcon, FileTextIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  bibliotecaHas as has,
  bibliotecaRefusal as refusal,
  bibliotecaWords as t,
  readLibrary,
  type FirmModel,
  type LibrarySource,
  type PlatformModel,
} from "../../../../domains/biblioteca/index.ts";
import { LiveTopics } from "../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../infra/session.ts";
import { ConfirmButton } from "../../../../ui/acts-menu.tsx";
import { ButtonLink } from "../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { shownDay } from "../../../../ui/time.ts";
import { retireSourceAction } from "./actions.ts";
import { ImportPanel } from "./import-panel.tsx";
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

function Source({ source, canWrite }: { source: LibrarySource; canWrite: boolean }) {
  const retired = source.retired_at !== null;
  return (
    <li className="border-grey-100 flex flex-col gap-1.5 border-t py-3 first:border-t-0 first:pt-0">
      <span className="flex flex-wrap items-center gap-2">
        <span className={retired ? "text-text-muted font-semibold line-through" : "text-text-primary font-semibold"}>
          {source.citation}
        </span>
        {kindWords(source.kind) ? <Chip>{kindWords(source.kind)}</Chip> : null}
      </span>
      <span className="text-text-secondary-dark text-sm">{source.title}</span>
      {source.quote ? (
        <details className="text-sm">
          <summary className="text-text-secondary-dark cursor-pointer">{t("sources.quote")}</summary>
          <p className="text-text-primary m-0 mt-1 whitespace-pre-line">{source.quote}</p>
          {source.quote_before ? (
            <p className="text-text-muted m-0 mt-2 whitespace-pre-line">
              {t("sources.quote_before")}: {source.quote_before}
            </p>
          ) : null}
        </details>
      ) : null}
      {source.note ? <span className="text-text-muted text-sm">{source.note}</span> : null}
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
      {retired ? (
        <span className="text-text-muted text-sm">
          {t("sources.retired", { day: shownDay(source.retired_at!), reason: source.retired_reason ?? "" })}
        </span>
      ) : null}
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
  const use = modelUse(model);
  // What the model writes, unless its name already says it.
  const kind = documentWords(model.document);
  return (
    <li className="border-grey-100 flex flex-col gap-1.5 border-t py-3 first:border-t-0 first:pt-0">
      <span className="flex flex-wrap items-center gap-2">
        <Link href={href} className="text-text-primary hover:text-primary font-semibold">
          {model.name}
        </Link>
        {kind && !model.name.toLowerCase().startsWith(kind.toLowerCase()) ? <Chip>{kind}</Chip> : null}
        {writes ? <Chip tone="success">{t("models.default")}</Chip> : null}
        {"provisional" in model && model.provisional ? <Chip tone="warning">{t("models.provisional")}</Chip> : null}
        {firm?.prepared ? <Chip tone="info">{t("models.prepared")}</Chip> : null}
        {firm?.from_platform ? <Chip>{t("models.copied")}</Chip> : null}
      </span>
      {use ? <span className="text-text-secondary-dark text-sm">{use}</span> : null}
      {firm ? (
        <span className="text-text-muted text-xs">
          {firm.updated_by
            ? t("models.changed_by", { name: firm.updated_by, day: shownDay(firm.updated_at) })
            : t("models.changed_on", { day: shownDay(firm.updated_at) })}
        </span>
      ) : null}
    </li>
  );
}

export default async function LibraryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const chosen =
    typeof params.modulo === "string" && /^[a-z][a-z0-9_-]{1,39}$/u.test(params.modulo) ? params.modulo : null;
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
  const firm = sources.filter((s) => !s.platform);
  const platform = sources.filter((s) => s.platform);
  const models = read.models;
  const suffix = chosen && models.module ? `?modulo=${encodeURIComponent(chosen)}` : "";
  // Where the firm has a default of its own for a use (with no area or problem, which only narrow it), OneJur writes
  // from that one, not from the platform's.
  const firmDefaults = new Set(
    models.firm.filter((m) => m.is_default && !m.area_id && !m.problem).map((m) => defaultSlot(m)),
  );
  return (
    <>
      {header}
      {models.can_write || (read.imports ?? []).length > 0 ? (
        <Card id="do-documento">
          <CardTitle icon={<FileArrowUpIcon size={22} aria-hidden />}>{t("imports.title")}</CardTitle>
          <ImportPanel
            requests={importsShown(read.imports ?? [], models, suffix)}
            documents={importDocuments()}
            module={models.module}
            canWrite={models.can_write && models.firm.length < models.max}
            words={importWords()}
          />
        </Card>
      ) : null}
      <Card>
        <CardTitle
          icon={<FileTextIcon size={22} aria-hidden />}
          aside={t("models.count", { count: models.firm.length, max: models.max })}
        >
          {t("models.title")}
        </CardTitle>
        {models.can_write ? (
          models.firm.length < models.max ? (
            <span>
              <ButtonLink variant="outline" href={`/biblioteca/modelos/novo${suffix}`}>
                {t("models.add")}
              </ButtonLink>
            </span>
          ) : (
            <p className="text-text-primary m-0 text-sm">{t("models.limit", { max: models.max })}</p>
          )
        ) : (
          <p className="text-text-muted m-0 text-sm">{t("models.read_only")}</p>
        )}
        {models.firm.length === 0 ? (
          <EmptyState icon={<FileTextIcon size={32} />} title={t("models.empty_title")} line={t("models.empty_line")} />
        ) : (
          <ul className="flex flex-col">
            {models.firm.map((model) => (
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
        <CardTitle icon={<BooksIcon size={22} aria-hidden />} aside={String(firm.filter((s) => !s.retired_at).length)}>
          {t("sources.firm")}
        </CardTitle>
        {canWrite ? (
          <SourceForm words={formWords()} />
        ) : (
          <p className="text-text-muted m-0 text-sm">{t("sources.read_only")}</p>
        )}
        {firm.length === 0 ? (
          <EmptyState icon={<BooksIcon size={32} />} title={t("sources.empty_title")} line={t("sources.empty_line")} />
        ) : (
          <ul className="flex flex-col">
            {firm.map((source) => (
              <Source key={source.id ?? source.key} source={source} canWrite={canWrite} />
            ))}
          </ul>
        )}
      </Card>
      <Card>
        <CardTitle icon={<BooksIcon size={22} aria-hidden />} aside={String(platform.length)}>
          {t("sources.platform")}
        </CardTitle>
        <ul className="flex flex-col">
          {platform.map((source) => (
            <Source key={source.key} source={source} canWrite={false} />
          ))}
        </ul>
      </Card>
      <LiveTopics topics={["biblioteca"]} />
    </>
  );
}
