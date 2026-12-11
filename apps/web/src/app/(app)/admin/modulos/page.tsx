// Módulos, the operator's console of the module versioned as data (parity IA-025 to IA-031; the owner, 2026-11-11):
// each module with the version in force (or that it has none, and its work reads the general texts), the tasks its
// version pins with the version of instructions each reads, what changed since the latest published in what is in
// force now, the draft with what it changes and the acts to publish or discard it, the act to prepare the next one
// with a note, and every version with its state, the withdrawn ones with their reason, and the act to withdraw a
// published one for a defect (never the last). The cases each version carries join with F3.
import { DotsThreeIcon, StackIcon } from "@phosphor-icons/react/ssr";
import {
  draftOf,
  iaRefusals,
  iaWords as t,
  latestPublished,
  manifestChanges,
  readModuleVersions,
  type ManifestChange,
  type ModuleVersionRow,
  type ModuleVersions,
} from "../../../../domains/ia/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { ActsMenu, ConfirmButton, type ActsWords, type MenuAct } from "../../../../ui/acts-menu.tsx";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import type { Tone } from "../../../../ui/tone.ts";
import { discardAction, draftAction, publishAction, withdrawAction } from "./actions.ts";
import { LOCALE } from "@onejur/content";

export const metadata = { title: t("modules.title") };

const DAY = new Intl.DateTimeFormat(LOCALE, {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
/** A moment, as a day in Brasília ("11/12/2026"). */
const dayOf = (at: Date | string) => DAY.format(new Date(at));

const MENU_ICON = <DotsThreeIcon size={22} weight="bold" aria-hidden />;
const CODES = [
  "not_operator",
  "note_invalid",
  "reason_invalid",
  "not_a_draft",
  "not_published",
  "last_published",
  "module_unknown",
  "version_unknown",
];
const NOTE = { label: t("modules.prepare_note"), hint: t("modules.prepare_note_hint"), minLength: 3, maxLength: 1000 };
const REASON = {
  label: t("modules.withdraw_reason"),
  hint: t("modules.withdraw_reason_hint"),
  minLength: 3,
  maxLength: 1000,
};
const STATUS_TONE: Record<ModuleVersionRow["status"], Tone> = {
  draft: "warning",
  published: "success",
  withdrawn: "neutral",
};

function actsWords(): ActsWords {
  return {
    back: t("modules.back"),
    confirm: t("modules.confirm"),
    save: t("modules.confirm"),
    working: t("modules.working"),
    failed: t("error.failed"),
    errors: iaRefusals(CODES),
  };
}

/** A version of instructions in the console's words: "v6, do módulo", never an id. */
function promptName(module: ModuleVersions, id: string | null): string {
  if (!id) return t("modules.prompt_none");
  const label = module.prompts[id];
  if (!label) return t("modules.prompt_none");
  return label.module
    ? t("modules.prompt_label_module", { version: label.version })
    : t("modules.prompt_label", { version: label.version });
}

function changeLine(module: ModuleVersions, change: ManifestChange): string {
  if (change.area === "prompts") {
    const task = module.tasks.find((item) => item.key === change.key)?.name ?? change.key;
    return t("modules.change_prompt", {
      task,
      from: promptName(module, change.from),
      to: promptName(module, change.to),
    });
  }
  return change.area === "documents"
    ? t("modules.change_document", { key: change.key })
    : t("modules.change_piece", { key: change.key });
}

function Changes({ module, title, changes }: { module: ModuleVersions; title: string; changes: ManifestChange[] }) {
  return (
    <div className="flex flex-col gap-1.5">
      <h3 className="text-text-primary text-sm font-bold">{title}</h3>
      <ul className="text-text-secondary-dark flex list-disc flex-col gap-1 pl-5 text-sm">
        {changes.map((change) => (
          <li key={`${change.area}:${change.key}`}>{changeLine(module, change)}</li>
        ))}
      </ul>
    </div>
  );
}

function statusWord(status: ModuleVersionRow["status"]): string {
  return status === "draft"
    ? t("modules.status_draft")
    : status === "published"
      ? t("modules.status_published")
      : t("modules.status_withdrawn");
}

function ModuleCard({ module }: { module: ModuleVersions }) {
  const latest = latestPublished(module);
  const draft = draftOf(module);
  const next = Math.max(0, ...module.versions.map((v) => v.version)) + 1;
  const sinceLatest = manifestChanges(latest?.manifest ?? null, module.now);
  const publishedCount = module.versions.filter((v) => v.status === "published").length;
  const prepare: MenuAct = {
    key: `prepare-${module.key}`,
    label: draft ? t("modules.prepare_again") : t("modules.prepare", { version: next }),
    title: t("modules.prepare_title", { version: draft?.version ?? next, module: module.name }),
    line: t("modules.prepare_line"),
    note: NOTE,
    run: draftAction.bind(null, module.key),
  };
  return (
    <Card>
      <CardTitle
        icon={<StackIcon size={22} aria-hidden />}
        aside={
          <Chip tone={module.state === "available" ? "success" : "neutral"}>
            {module.state === "available" ? t("modules.state_available") : t("modules.state_coming_soon")}
          </Chip>
        }
      >
        {module.name}
      </CardTitle>
      <p className="text-text-primary text-sm font-semibold">
        {latest?.publishedAt
          ? t("modules.in_force", { version: latest.version, day: dayOf(latest.publishedAt) })
          : t("modules.none")}
      </p>

      {module.tasks.length ? (
        <details className="text-sm">
          <summary className="text-primary-strong w-fit cursor-pointer font-semibold">
            {t("modules.tasks", { count: module.tasks.length })}
          </summary>
          <ul className="text-text-secondary-dark mt-1.5 flex flex-col gap-1">
            {module.tasks.map((task) => (
              <li key={task.key}>
                {task.name} · {promptName(module, (latest?.manifest ?? module.now).prompts[task.key] ?? null)}
              </li>
            ))}
          </ul>
        </details>
      ) : (
        <p className="text-text-muted text-sm">{t("modules.no_tasks")}</p>
      )}

      {draft ? (
        <section className="border-grey-100 bg-grey-25 flex flex-col gap-3 rounded-lg border p-4">
          <div className="flex flex-col gap-0.5">
            <h3 className="text-text-primary text-base font-bold">{t("modules.draft", { version: draft.version })}</h3>
            {draft.createdAt ? (
              <p className="text-text-muted text-sm">
                {draft.createdByName
                  ? t("modules.draft_by", { name: draft.createdByName, day: dayOf(draft.createdAt) })
                  : t("modules.draft_on", { day: dayOf(draft.createdAt) })}
              </p>
            ) : null}
            <p className="text-text-primary text-sm">{draft.note}</p>
          </div>
          {(() => {
            const changes = manifestChanges(latest?.manifest ?? null, draft.manifest);
            return changes.length ? (
              <Changes
                module={module}
                title={latest ? t("modules.changes_draft", { version: draft.version }) : t("modules.changes_first")}
                changes={changes}
              />
            ) : latest ? (
              <p className="text-text-muted text-sm">{t("modules.no_changes", { version: latest.version })}</p>
            ) : null;
          })()}
          <div className="flex flex-wrap gap-2">
            <ConfirmButton
              variant="primary"
              act={{
                key: `publish-${draft.id}`,
                label: t("modules.publish", { version: draft.version }),
                title: t("modules.publish_title", { version: draft.version, module: module.name }),
                line: t("modules.publish_line"),
                run: publishAction.bind(null, draft.id),
              }}
              words={actsWords()}
            />
            <ConfirmButton
              act={{
                key: `discard-${draft.id}`,
                label: t("modules.discard"),
                title: t("modules.discard_title", { version: draft.version }),
                line: t("modules.discard_line"),
                run: discardAction.bind(null, draft.id),
              }}
              words={actsWords()}
            />
            <ConfirmButton variant="text" act={prepare} words={actsWords()} />
          </div>
        </section>
      ) : (
        <div className="flex flex-col gap-3">
          {sinceLatest.length ? (
            <Changes
              module={module}
              title={latest ? t("modules.changes_since", { version: latest.version }) : t("modules.changes_first")}
              changes={sinceLatest}
            />
          ) : latest ? (
            <p className="text-text-muted text-sm">{t("modules.no_changes", { version: latest.version })}</p>
          ) : null}
          <ConfirmButton act={prepare} words={actsWords()} className="self-start" />
        </div>
      )}

      {module.versions.some((v) => v.status !== "draft") ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-text-primary text-sm font-bold">{t("modules.history")}</h3>
          <ul className="flex flex-col">
            {module.versions
              .filter((v) => v.status !== "draft")
              .map((version) => (
                <li
                  key={version.id}
                  className="border-grey-100 flex items-start justify-between gap-3 border-t py-2.5 first:border-t-0"
                >
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-text-primary text-sm font-bold">
                        {t("modules.prompt_label", { version: version.version })}
                      </span>
                      <Chip tone={STATUS_TONE[version.status]}>{statusWord(version.status)}</Chip>
                    </div>
                    <p className="text-text-secondary-dark text-sm">{version.note}</p>
                    <p className="text-text-muted text-xs">
                      {version.status === "withdrawn" && version.withdrawnAt
                        ? t("modules.withdrawn_on", {
                            day: dayOf(version.withdrawnAt),
                            reason: version.withdrawReason ?? "",
                          })
                        : version.publishedAt
                          ? t("modules.published_on", { day: dayOf(version.publishedAt) })
                          : null}
                    </p>
                  </div>
                  {version.status === "published" && publishedCount > 1 ? (
                    <ActsMenu
                      label={t("modules.acts", { version: version.version })}
                      icon={MENU_ICON}
                      acts={[
                        {
                          key: `withdraw-${version.id}`,
                          label: t("modules.withdraw"),
                          title: t("modules.withdraw_title", { version: version.version, module: module.name }),
                          line: t("modules.withdraw_line"),
                          note: REASON,
                          run: withdrawAction.bind(null, version.id),
                        },
                      ]}
                      words={actsWords()}
                    />
                  ) : null}
                </li>
              ))}
          </ul>
        </div>
      ) : null}
    </Card>
  );
}

export default async function ModulesPage() {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readModuleVersions(claims).catch(() => null);
  const header = <PageHeader title={t("modules.title")} hint={t("modules.hint")} />;
  if (!read) {
    return (
      <>
        {header}
        <CardFailed title={t("modules.title")} what={t("modules.what")} />
      </>
    );
  }
  return (
    <>
      {header}
      {read.modules.map((module) => (
        <ModuleCard key={module.key} module={module} />
      ))}
    </>
  );
}
