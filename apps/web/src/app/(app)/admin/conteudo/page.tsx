// Conteúdo, the operator's console of the platform's content (parity IA-054; docs/PLANO.md F5): the models every firm
// reads and OneJur writes from where a firm has none of its own (general first, a module's with its key), each changed,
// replaced or retired, "Versão provisória" until the curator reviews it (D23); and the verified sources every firm's
// pieces may cite, saved as a piece cites them or retired saying why. A module's model changed is a new model, so a
// published version of the module keeps naming the text it was published with.
import { BooksIcon, FileTextIcon } from "@phosphor-icons/react/ssr";
import { MODEL_DOCUMENTS } from "@onejur/rules/modelos";
import Link from "next/link";
import {
  bibliotecaHas,
  bibliotecaRefusal,
  bibliotecaWords as b,
  readPlatformContent,
  type PlatformContent,
} from "../../../../domains/biblioteca/index.ts";
import { operatorWords as t } from "../../../../domains/operador/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { ConfirmButton } from "../../../../ui/acts-menu.tsx";
import { ButtonLink } from "../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { shownDay } from "../../../../ui/time.ts";
import { retirePlatformModelAction, retirePlatformSourceAction } from "./actions.ts";
import { PlatformModelForm, PlatformSourceForm, type ContentWords } from "./content-forms.tsx";

export const metadata = { title: t("content.title") };

const ERRORS = [
  "not_operator",
  "model_name",
  "model_document",
  "model_piece",
  "model_module",
  "model_body",
  "model_marks",
  "model_not_found",
  "citation_none",
  "citation_many",
  "citation_no_norm",
  "citation_no_issuer",
  "citation_no_year",
  "citation_unreadable",
  "source_title",
  "source_url",
  "source_not_found",
  "retire_reason",
] as const;

const doc = (document: string) => (bibliotecaHas(`doc.${document}`) ? b(`doc.${document}` as never) : document);

function words(): ContentWords {
  return {
    name: b("models.name"),
    document: b("models.document"),
    kind: b("models.kind"),
    kindAny: b("models.kind_any"),
    pieceKind: b("models.piece_kind"),
    module: t("content.module"),
    moduleNone: t("content.module_none"),
    body: b("models.body"),
    marks: b("models.marks"),
    marksUnknown: b("models.marks_unknown", { marks: "{marks}" }),
    instructions: t("content.instructions"),
    isDefault: t("content.is_default"),
    provisional: t("content.provisional"),
    save: b("models.save"),
    saving: b("models.saving"),
    saved: b("models.saved"),
    citation: b("sources.citation"),
    title: b("sources.title_field"),
    quote: b("sources.quote"),
    quoteBefore: b("sources.quote_before"),
    url: b("sources.url"),
    note: b("sources.note"),
    inForce: b("sources.in_force"),
    saveSource: b("sources.save"),
    savedSource: b("sources.saved", { citation: "{citation}" }),
    failed: b("error.failed"),
    errors: Object.fromEntries(
      ERRORS.map((code) => [code, code === "not_operator" ? t("content.not_operator") : bibliotecaRefusal(code)]),
    ),
  };
}

const actWords = (back: string, confirm: string) => ({
  back,
  confirm,
  save: confirm,
  working: b("models.saving"),
  failed: b("error.failed"),
  errors: words().errors,
});

function Models({ content, editing }: { content: PlatformContent; editing: string | null }) {
  const options = {
    documents: MODEL_DOCUMENTS.map((value) => ({ value, label: doc(value) })),
    kinds: [
      { value: "juizado", label: b("proceeding.juizado") },
      { value: "comum", label: b("proceeding.comum") },
    ],
    pieceKinds: content.piece_kinds.map((k) => ({ value: k.key, label: k.name })),
    modules: content.modules.map((m) => ({ value: m.key, label: m.name })),
  };
  const moduleName = (key: string | null) => content.modules.find((m) => m.key === key)?.name ?? null;
  const live = content.models.filter((m) => !m.retired_at);
  return (
    <Card>
      <CardTitle icon={<FileTextIcon size={22} aria-hidden />} aside={String(live.length)}>
        {t("content.models")}
      </CardTitle>
      <span>
        <ButtonLink variant="outline" href="/admin/conteudo?modelo=novo#novo">
          {t("content.model_new")}
        </ButtonLink>
      </span>
      {editing === "novo" ? (
        <div id="novo">
          <PlatformModelForm
            initial={{
              id: null,
              name: "",
              document: "procuracao",
              proceedingKind: null,
              pieceKind: null,
              module: null,
              body: "",
              instructions: "",
              isDefault: false,
              provisional: true,
            }}
            {...options}
            words={words()}
          />
        </div>
      ) : null}
      <ul className="m-0 flex list-none flex-col p-0">
        {content.models.map((model) => (
          <li
            key={model.id}
            id={`modelo-${model.id}`}
            className="border-grey-100 flex flex-col gap-2 border-t py-3 first:border-t-0"
          >
            <span className="flex flex-wrap items-center gap-2">
              <span className={model.retired_at ? "text-text-muted line-through" : "text-text-primary font-semibold"}>
                {model.name}
              </span>
              <Chip>{doc(model.document)}</Chip>
              {moduleName(model.module_key) ? <Chip>{moduleName(model.module_key)}</Chip> : null}
              {model.is_default && !model.retired_at ? <Chip tone="success">{t("content.default")}</Chip> : null}
              {model.provisional && !model.retired_at ? <Chip tone="warning">{b("models.provisional")}</Chip> : null}
              {model.retired_at ? <Chip>{t("content.retired_on", { day: shownDay(model.retired_at) })}</Chip> : null}
            </span>
            {!model.retired_at ? (
              editing === model.id ? (
                <PlatformModelForm
                  initial={{
                    id: model.id,
                    name: model.name,
                    document: model.document,
                    proceedingKind: model.proceeding_kind,
                    pieceKind: model.piece_kind,
                    module: model.module_key,
                    body: model.body,
                    instructions: model.instructions ?? "",
                    isDefault: model.is_default,
                    provisional: model.provisional,
                  }}
                  {...options}
                  words={words()}
                />
              ) : (
                <span className="flex flex-wrap items-center gap-3">
                  <Link
                    href={`/admin/conteudo?modelo=${model.id}#modelo-${model.id}`}
                    className="text-primary text-sm font-semibold"
                  >
                    {t("content.edit")}
                  </Link>
                  <ConfirmButton
                    variant="text"
                    act={{
                      key: `retirar-${model.id}`,
                      label: t("content.retire"),
                      title: t("content.retire_model"),
                      line: t("content.retire_model_line"),
                      confirm: t("content.retire"),
                      run: retirePlatformModelAction.bind(null, model.id),
                    }}
                    words={actWords(t("content.back"), t("content.retire"))}
                  />
                </span>
              )
            ) : null}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Sources({ content }: { content: PlatformContent }) {
  const modules = content.modules.map((m) => ({ value: m.key, label: m.name }));
  return (
    <Card>
      <CardTitle icon={<BooksIcon size={22} aria-hidden />} aside={String(content.sources.length)}>
        {t("content.sources")}
      </CardTitle>
      <PlatformSourceForm modules={modules} words={words()} />
      <ul className="m-0 flex list-none flex-col p-0">
        {content.sources.map((source) => (
          <li key={source.key} className="border-grey-100 flex flex-col gap-1 border-t py-3 first:border-t-0">
            <span className={source.retired_at ? "text-text-muted line-through" : "text-text-primary font-semibold"}>
              {source.citation}
            </span>
            <span className="text-text-secondary-dark text-sm">{source.title}</span>
            {source.retired_at ? (
              <span className="text-text-muted text-sm">
                {b("sources.retired", { day: shownDay(source.retired_at), reason: source.retired_reason ?? "" })}
              </span>
            ) : (
              <span>
                <ConfirmButton
                  variant="text"
                  act={{
                    key: `retirar-${source.key}`,
                    label: t("content.retire"),
                    title: b("sources.retire_confirm"),
                    line: b("sources.retire_hint"),
                    confirm: b("sources.retire_confirm"),
                    note: { label: b("sources.retire_reason"), minLength: 4, maxLength: 500 },
                    run: retirePlatformSourceAction.bind(null, source.key),
                  }}
                  words={actWords(t("content.back"), b("sources.retire_confirm"))}
                />
              </span>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

export default async function ContentPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const editing = typeof query.modelo === "string" ? query.modelo : null;
  const header = <PageHeader title={t("content.title")} hint={t("content.hint")} />;
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readPlatformContent(claims).catch(() => null);
  if (!read?.viewer.ok || !read.content) {
    return (
      <>
        {header}
        <CardFailed what={t("content.title")} />
      </>
    );
  }
  return (
    <>
      {header}
      <Models content={read.content} editing={editing} />
      <Sources content={read.content} />
    </>
  );
}
