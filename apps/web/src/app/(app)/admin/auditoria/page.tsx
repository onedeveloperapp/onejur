// The operator's console of the trails (parity OP-021): two tabs in the address, what was done (every firm's acts and
// the console's, with what each action means, its author, its firm and what it kept) and the entries (each sign-in
// with the device, the address and the second factor, each support visit with the operator who opened it). Read a
// page of fifty at a time in the database, with a search where every word typed must match, which travels in the
// request and a short cookie of this console, never in the address (search.ts); the dossier opens one firm's trail.
// Every value the database keeps is said in words (views/trail.ts), the record as it was written one click away. Only
// the operator reads it.
import { ListMagnifyingGlassIcon, MagnifyingGlassIcon } from "@phosphor-icons/react/ssr";
import { deviceName } from "../../../../domains/identidade/index.ts";
import {
  entityWord,
  keptFacts,
  operatorWords as t,
  readAccessEvents,
  readAuditEvents,
  type AccessEventRow,
  type AuditEventRow,
} from "../../../../domains/operador/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { ButtonLink, buttonClass } from "../../../../ui/button.tsx";
import { Card } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { cn } from "../../../../ui/cn.ts";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { searchConsoleAction } from "../search-action.ts";
import { CONSOLE_SEARCH_MARK, CONSOLE_SEARCH_MAX, consoleSearch } from "../search.ts";
import { LOCALE } from "@onejur/content";

export const metadata = { title: t("console.trails") };

const ZONE = "America/Sao_Paulo";
const DAY = new Intl.DateTimeFormat(LOCALE, { timeZone: ZONE, day: "2-digit", month: "2-digit", year: "numeric" });
const TIME = new Intl.DateTimeFormat(LOCALE, { timeZone: ZONE, hour: "2-digit", minute: "2-digit" });
const when = (value: string) => {
  const at = new Date(value);
  return t("trails.when", { day: DAY.format(at), time: TIME.format(at) });
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

type Tab = "feito" | "entradas";
type Search = { aba?: string; busca?: string; pagina?: string; escritorio?: string };

function address(tab: Tab, search: string, page = 1, firm: string | null = null): string {
  const query = new URLSearchParams();
  if (tab !== "feito") query.set("aba", tab);
  if (firm) query.set("escritorio", firm);
  if (search) query.set("busca", CONSOLE_SEARCH_MARK);
  if (page > 1) query.set("pagina", String(page));
  const text = query.toString();
  return text ? `/admin/auditoria?${text}` : "/admin/auditoria";
}

/** The thing an event touched, in words: its kind, and its name while it is a person or a firm that still exists. */
function entityLine(row: AuditEventRow): string | null {
  if (!row.entity_type) return null;
  const type = entityWord(row.entity_type);
  return row.entity_name ? t("trails.entity", { type, name: row.entity_name }) : type;
}

function DoneRow({ row }: { row: AuditEventRow }) {
  const author =
    row.actor_type === "system" || row.actor_type === "ai"
      ? t(`trails.actor.${row.actor_type}`)
      : [row.actor_name ?? row.actor_email ?? t("trails.deleted"), t(`trails.actor.${row.actor_type}`)].join(", ");
  const facts = keptFacts(row.metadata);
  const entity = entityLine(row);
  const record = [
    { label: t("trails.record_action"), value: row.action },
    row.entity_type
      ? { label: t("trails.record_entity"), value: [row.entity_type, row.entity_id].filter(Boolean).join(" ") }
      : null,
  ].filter((line): line is { label: string; value: string } => line !== null);
  return (
    <li className="border-grey-100 flex flex-col gap-0.5 border-t py-3 first:border-t-0 first:pt-0">
      <span className="text-text-primary font-semibold">{row.description}</span>
      <span className="text-text-secondary-dark text-sm">
        {[when(row.at), author, row.firm_name ?? t("trails.no_firm")].join(" · ")}
      </span>
      {entity ? <span className="text-text-secondary-dark text-sm break-words">{entity}</span> : null}
      {facts.length > 0 ? (
        <dl className="text-text-muted flex flex-wrap gap-x-4 gap-y-0.5 text-sm">
          {facts.map((fact) => (
            <div key={fact.key} className="flex min-w-0 gap-1">
              <dt>{fact.label}:</dt>
              <dd className="text-text-secondary-dark break-words">{fact.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      <details className="text-sm">
        <summary className="text-primary-strong w-fit cursor-pointer font-semibold">{t("trails.record")}</summary>
        <dl className="text-text-muted mt-1 flex flex-col gap-0.5">
          {record.map((line) => (
            <div key={line.label} className="flex min-w-0 gap-1">
              <dt>{line.label}:</dt>
              <dd className="font-mono text-xs leading-5 break-words">{line.value}</dd>
            </div>
          ))}
        </dl>
        {Object.keys(row.metadata).length > 0 ? (
          <>
            <p className="text-text-muted mt-1">{t("trails.record_kept")}</p>
            <pre className="bg-grey-25 border-grey-100 text-text-primary mt-1 max-h-60 overflow-auto rounded-md border p-2 font-mono text-xs whitespace-pre-wrap">
              {JSON.stringify(row.metadata, null, 2)}
            </pre>
          </>
        ) : null}
      </details>
    </li>
  );
}

function EntryRow({ row }: { row: AccessEventRow }) {
  const who = row.name ?? row.email ?? t("trails.deleted");
  if (row.kind === "visit") {
    return (
      <li className="border-grey-100 flex flex-col gap-0.5 border-t py-3 first:border-t-0 first:pt-0">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-text-primary font-semibold">{t("trails.visit", { name: who })}</span>
          {row.live ? <Chip tone="warning">{t("trails.visit_live")}</Chip> : null}
        </span>
        <span className="text-text-secondary-dark text-sm">
          {t("trails.visit_by", {
            operator: row.operator_name ?? t("trails.deleted"),
            firm: row.firm_name ?? t("trails.no_firm"),
          })}
        </span>
        <span className="text-text-muted text-sm">
          {[
            row.ended_at
              ? `${when(row.at)} ${t("trails.visit_until", { time: TIME.format(new Date(row.ended_at)) })}`
              : when(row.at),
            t("trails.visit_reason", { reason: row.reason }),
          ].join(" · ")}
        </span>
      </li>
    );
  }
  return (
    <li className="border-grey-100 flex flex-col gap-0.5 border-t py-3 first:border-t-0 first:pt-0">
      <span className="text-text-primary font-semibold">{who}</span>
      <span className="text-text-secondary-dark text-sm break-words">
        {[row.name ? row.email : null, deviceName(row.agent), row.ip ? t("trails.ip", { ip: row.ip }) : null]
          .filter(Boolean)
          .join(" · ")}
      </span>
      <span className="text-text-muted text-sm">
        {[when(row.at), row.factor_at ? t("trails.factor") : t("trails.no_factor")].join(" · ")}
      </span>
    </li>
  );
}

function TrailEmpty({ search, clear }: { search: string; clear: string }) {
  return search ? (
    <EmptyState
      icon={<MagnifyingGlassIcon size={32} aria-hidden />}
      title={t("trails.none_matching")}
      action={
        <ButtonLink href={clear} variant="outline" size="sm">
          {t("firms.clear")}
        </ButtonLink>
      }
    />
  ) : (
    <EmptyState icon={<ListMagnifyingGlassIcon size={32} aria-hidden />} title={t("trails.none")} />
  );
}

function Pager({
  tab,
  search,
  page,
  more,
  firm,
}: {
  tab: Tab;
  search: string;
  page: number;
  more: boolean;
  firm: string | null;
}) {
  if (page <= 1 && !more) return null;
  return (
    <div className="flex items-center justify-between gap-3">
      {page > 1 ? (
        <ButtonLink href={address(tab, search, page - 1, firm)} variant="outline" size="sm">
          {t("firms.prev")}
        </ButtonLink>
      ) : (
        <span />
      )}
      <span className="text-text-muted text-sm">{t("trails.page", { page })}</span>
      {more ? (
        <ButtonLink href={address(tab, search, page + 1, firm)} variant="outline" size="sm">
          {t("firms.next")}
        </ButtonLink>
      ) : (
        <span />
      )}
    </div>
  );
}

export default async function AdminTrails({ searchParams }: { searchParams: Promise<Search> }) {
  const query = await searchParams;
  const tab: Tab = query.aba === "entradas" ? "entradas" : "feito";
  const search = await consoleSearch("auditoria", query.busca);
  const page = Math.max(1, Number.parseInt(query.pagina ?? "1", 10) || 1);
  const firm = tab === "feito" && query.escritorio && UUID.test(query.escritorio) ? query.escritorio : null;
  const claims = await currentClaims();
  const header = <PageHeader title={t("console.trails")} hint={t("trails.hint")} />;
  const tabs = (
    <nav aria-label={t("console.trails")} className="flex flex-wrap gap-2">
      {(["feito", "entradas"] as const).map((key) => (
        <ButtonLink
          key={key}
          href={address(key, "")}
          variant={key === tab ? "primary" : "outline"}
          size="sm"
          aria-current={key === tab ? "page" : undefined}
        >
          {key === "feito" ? t("trails.tab_done") : t("trails.tab_entries")}
        </ButtonLink>
      ))}
    </nav>
  );
  const form = (
    <form action={searchConsoleAction} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="console" value="auditoria" />
      {tab !== "feito" ? <input type="hidden" name="aba" value={tab} /> : null}
      {firm ? <input type="hidden" name="escritorio" value={firm} /> : null}
      <label className="flex min-w-60 flex-1 flex-col gap-1.5">
        <span className="text-text-primary text-sm font-semibold">{t("trails.search")}</span>
        <input
          name="busca"
          type="search"
          defaultValue={search}
          maxLength={CONSOLE_SEARCH_MAX}
          autoComplete="off"
          aria-describedby="trails-search-hint"
          className="bg-background-paper text-text-primary border-grey-200 h-11 rounded-md border px-3 text-base"
        />
      </label>
      <button type="submit" className={buttonClass("primary", "md", "gap-2")}>
        <MagnifyingGlassIcon size={18} aria-hidden />
        {t("firms.search_go")}
      </button>
      {search ? (
        <ButtonLink href={address(tab, "", 1, firm)} variant="text">
          {t("firms.clear")}
        </ButtonLink>
      ) : null}
      <p id="trails-search-hint" className="text-text-muted w-full text-sm">
        {t("trails.search_hint")}
      </p>
    </form>
  );

  if (tab === "entradas") {
    const read = claims ? await readAccessEvents(claims, { search, page }).catch(() => null) : null;
    return (
      <>
        {header}
        {tabs}
        {!read ? (
          <CardFailed title={t("trails.tab_entries")} what={t("trails.what_entries")} />
        ) : (
          <Card>
            {form}
            {read.entries.rows.length === 0 ? (
              <TrailEmpty search={search} clear={address(tab, "")} />
            ) : (
              <ul className="flex flex-col">
                {read.entries.rows.map((row) => (
                  <EntryRow key={`${row.kind}-${row.at}-${row.user_id}`} row={row} />
                ))}
              </ul>
            )}
            <Pager tab={tab} search={search} page={page} more={read.entries.more} firm={null} />
          </Card>
        )}
      </>
    );
  }

  const read = claims ? await readAuditEvents(claims, { search, page, firm }).catch(() => null) : null;
  return (
    <>
      {header}
      {tabs}
      {!read ? (
        <CardFailed title={t("trails.tab_done")} what={t("trails.what_done")} />
      ) : (
        <Card>
          {read.trail.firm ? (
            <p className={cn("flex flex-wrap items-center gap-2 text-sm", "text-text-secondary-dark")}>
              {t("trails.firm_only", { firm: read.trail.firm })}
              <ButtonLink href={address("feito", search)} variant="text" size="sm">
                {t("trails.all_firms")}
              </ButtonLink>
            </p>
          ) : null}
          {form}
          {read.trail.rows.length === 0 ? (
            <TrailEmpty search={search} clear={address(tab, "", 1, firm)} />
          ) : (
            <ul className="flex flex-col">
              {read.trail.rows.map((row) => (
                <DoneRow key={row.id} row={row} />
              ))}
            </ul>
          )}
          <Pager tab={tab} search={search} page={page} more={read.trail.more} firm={firm} />
        </Card>
      )}
    </>
  );
}
