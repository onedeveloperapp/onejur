// A task of the AI layer, for the operator (parity IA-013, IA-029, IA-073): what it is (its lanes, its ceiling,
// whether it only watches or may be revised), its general text and the text of each module whose version pins it,
// every version with its model, effort, limit, note, day and runs, the text and the schema behind "Ver", and the form
// of a new version, opened on the general text in force. The general text goes into force at once; a module's reaches
// the module's work only through the module's next published version, which the form and the module's section say.
import { FileTextIcon } from "@phosphor-icons/react/ssr";
import { notFound } from "next/navigation";
import Link from "next/link";
import {
  EFFORTS,
  iaRefusals,
  iaWords as t,
  inForce,
  readAiTask,
  type AiTaskPage,
  type TaskVersion,
} from "../../../../../../domains/ia/index.ts";
import { currentClaims } from "../../../../../../infra/session.ts";
import { Card, CardTitle } from "../../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../../ui/chip.tsx";
import { EmptyState } from "../../../../../../ui/empty-state.tsx";
import { Notice } from "../../../../../../ui/notice.tsx";
import { PageHeader } from "../../../../../../ui/page-header.tsx";
import { TextForm, type TextFormWords } from "./text-form.tsx";
import { LOCALE } from "@onejur/content";

const DAY = new Intl.DateTimeFormat(LOCALE, {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const COUNT = new Intl.NumberFormat(LOCALE);
const CODES = [
  "not_operator",
  "task_unknown",
  "module_task",
  "provider_invalid",
  "provider_without_key",
  "model_invalid",
  "effort_invalid",
  "max_tokens_invalid",
  "prompt_invalid",
  "schema_invalid",
  "schema_lost",
  "note_invalid",
];

export async function generateMetadata({ params }: { params: Promise<{ tarefa: string }> }) {
  const { tarefa } = await params;
  return { title: decodeURIComponent(tarefa) };
}

function effortWord(effort: string | null): string {
  return effort ? t(`effort.${effort}` as Parameters<typeof t>[0]) : "";
}

function VersionRow({ version }: { version: TaskVersion }) {
  const counted = version.runs === 1 ? t("task.runs_one") : t("task.runs", { count: COUNT.format(version.runs) });
  const percent = version.runs ? Math.round((version.cut / version.runs) * 100) : 0;
  const cut = !version.cut
    ? null
    : version.cut === 1
      ? t("task.cut_one", { percent })
      : t("task.cut", { count: COUNT.format(version.cut), percent });
  const runs = cut ? `${counted} · ${cut}` : counted;
  const line = version.effort
    ? t("task.version_line", {
        model: version.model,
        effort: effortWord(version.effort),
        tokens: COUNT.format(version.maxTokens),
        runs,
      })
    : t("task.version_line_no_effort", {
        model: version.model,
        tokens: COUNT.format(version.maxTokens),
        runs,
      });
  return (
    <li className="border-grey-100 flex flex-col gap-1 border-t py-3 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-text-primary text-sm font-bold">{t("task.version", { version: version.version })}</span>
        {version.active ? <Chip tone="success">{t("task.in_force")}</Chip> : null}
      </div>
      <span className="text-text-secondary-dark text-sm">{line}</span>
      {version.note ? <span className="text-text-primary text-sm">{version.note}</span> : null}
      {version.createdAt ? (
        <span className="text-text-muted text-xs">
          {t("task.written", { day: DAY.format(new Date(version.createdAt)) })}
        </span>
      ) : null}
      <details className="text-sm">
        <summary className="text-primary-strong w-fit cursor-pointer font-semibold">{t("task.show_text")}</summary>
        <div className="mt-2 flex flex-col gap-2">
          <h4 className="text-text-primary text-xs font-bold">{t("task.text")}</h4>
          <pre className="bg-grey-25 border-grey-100 text-text-primary max-h-96 overflow-auto rounded-md border p-3 font-mono text-xs whitespace-pre-wrap">
            {version.systemPrompt}
          </pre>
          <h4 className="text-text-primary text-xs font-bold">{t("task.schema")}</h4>
          <pre className="bg-grey-25 border-grey-100 text-text-primary max-h-96 overflow-auto rounded-md border p-3 font-mono text-xs">
            {JSON.stringify(version.outputSchema, null, 2)}
          </pre>
        </div>
      </details>
    </li>
  );
}

function TextCard({ title, hint, versions }: { title: string; hint?: string; versions: TaskVersion[] }) {
  return (
    <Card>
      <CardTitle hint={hint}>{title}</CardTitle>
      {versions.length ? (
        <ul className="flex flex-col">
          {versions.map((version) => (
            <VersionRow key={version.id} version={version} />
          ))}
        </ul>
      ) : (
        <EmptyState icon={<FileTextIcon size={32} aria-hidden />} title={t("task.none")} />
      )}
    </Card>
  );
}

function formWords(): TextFormWords {
  return {
    target: t("task.f_target"),
    provider: t("task.f_provider"),
    model: t("task.f_model"),
    effort: t("task.f_effort"),
    tokens: t("task.f_tokens"),
    prompt: t("task.f_prompt"),
    schema: t("task.f_schema"),
    schemaHint: t("task.f_schema_hint"),
    note: t("task.f_note"),
    noteHint: t("task.f_note_hint"),
    save: t("task.f_save"),
    saving: t("task.f_saving"),
    // The form says which version it wrote: the placeholder goes through for it to fill.
    saved: t("task.f_saved", { version: "{version}" }),
    lost: t("task.f_lost", { paths: "{paths}" }),
    failed: t("error.failed"),
    errors: iaRefusals(CODES),
  };
}

function NewText({ task }: { task: AiTaskPage }) {
  const base = inForce(task, null) ?? task.versions[0] ?? null;
  const missing = (["anthropic", "gemini"] as const).filter((provider) => task.keys[provider] === false);
  return (
    <Card>
      <CardTitle>{t("task.new")}</CardTitle>
      {missing.map((provider) => (
        <Notice key={provider} tone="warning">
          {t("task.no_key", { provider: provider === "gemini" ? "Gemini" : "Anthropic" })}
        </Notice>
      ))}
      <TextForm
        task={task.key}
        targets={[
          { value: "", label: t("task.f_target_general") },
          ...task.modules.map((module) => ({
            value: module.key,
            label: t("task.f_target_module", { module: module.name }),
          })),
        ]}
        values={{
          provider: base?.provider ?? "anthropic",
          model: base?.model ?? "",
          effort: base?.effort ?? "low",
          maxTokens: String(base?.maxTokens ?? 2048),
          prompt: base?.systemPrompt ?? "",
          schema: JSON.stringify(base?.outputSchema ?? { type: "object", required: [], properties: {} }, null, 2),
        }}
        efforts={[
          ...EFFORTS.map((effort) => ({ value: effort, label: effortWord(effort) })),
          { value: "", label: t("task.f_effort_none") },
        ]}
        models={task.models}
        words={formWords()}
      />
    </Card>
  );
}

export default async function AiTaskPageView({ params }: { params: Promise<{ tarefa: string }> }) {
  const { tarefa } = await params;
  const key = decodeURIComponent(tarefa);
  if (!/^[a-z][a-z0-9_.]{2,80}$/u.test(key)) notFound();
  const claims = await currentClaims();
  if (!claims) return null;
  const task = await readAiTask(claims, key).catch(() => undefined);
  if (task === null) notFound();
  const back = (
    <Link href="/admin/ia" className="text-text-secondary-dark text-sm font-semibold">
      {`← ${t("task.back")}`}
    </Link>
  );
  if (!task) {
    return (
      <>
        {back}
        <CardFailed title={key} what={t("task.what")} />
      </>
    );
  }
  return (
    <>
      {back}
      <PageHeader title={task.name} aside={<span className="text-text-muted font-mono text-xs">{task.key}</span>} />
      <div className="flex flex-wrap items-center gap-2">
        <Chip>{t("task.lanes", { lanes: task.lanes.join(", ") })}</Chip>
        {task.shadow ? <Chip>{t("console.shadow")}</Chip> : null}
        {task.revisable ? <Chip>{t("task.revisable")}</Chip> : null}
        {task.active ? null : <Chip>{t("console.inactive")}</Chip>}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="flex flex-col gap-6">
          <TextCard title={t("task.general")} versions={task.versions.filter((v) => v.module === null)} />
          {task.modules.map((module) => (
            <TextCard
              key={module.key}
              title={t("task.module", { module: module.name })}
              hint={t("task.module_hint")}
              versions={task.versions.filter((v) => v.module === module.key)}
            />
          ))}
        </div>
        <NewText task={task} />
      </div>
    </>
  );
}
