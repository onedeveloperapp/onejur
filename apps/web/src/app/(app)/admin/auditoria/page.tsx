// The operator's console of the trails (parity OP-021): two tabs in the address, what was done (every firm's acts and
// the console's, with what each action means, its author, its firm and what it kept) and the entries (each sign-in
// with the device, the address and the second factor, each support visit with the operator who opened it). Read a
// page of fifty at a time in the database, with a search where every word typed must match; the dossier opens one
// firm's trail. Only the operator reads it.
import { MagnifyingGlassIcon } from "@phosphor-icons/react/ssr";
import { deviceName } from "../../../../domains/identidade/index.ts";
import {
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
import { PageHeader } from "../../../../ui/page-header.tsx";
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
  if (search) query.set("busca", search);
  if (page > 1) query.set("pagina", String(page));
  const text = query.toString();
  return text ? `/admin/auditoria?${text}` : "/admin/auditoria";
}

/** What an event kept, short: "motivo: Perdeu o aparelho · horas: 4". */
function kept(metadata: Record<string, unknown>): string {
  const text = Object.entries(metadata)
    .map(([key, value]) => `${key}: ${typeof value === "string" ? value : JSON.stringify(value)}`)
    .join(" · ");
  return text.length > 240 ? `${text.slice(0, 239)}…` : text;
}

function DoneRow({ row }: { row: AuditEventRow }) {
  const author =
    row.actor_type === "system" || row.actor_type === "ai"
      ? t(`trails.actor.${row.actor_type}`)
      : [row.actor_name ?? row.actor_email ?? t("trails.deleted"), t(`trails.actor.${row.actor_type}`)].join(", ");
  const detail = [
    row.entity_type
      ? t("trails.entity", { type: row.entity_type, id: row.entity_name ?? row.entity_id ?? "" }).trim()
      : null,
    kept(row.metadata) || null,
  ].filter(Boolean);
  return (
    <li className="border-grey-100 flex flex-col gap-0.5 border-t py-3 first:border-t-0 first:pt-0">
      <span className="text-text-primary font-semibold">{row.description}</span>
      <span className="text-text-secondary-dark text-sm">
        {[when(row.at), author, row.firm_name ?? t("trails.no_firm")].join(" · ")}
      </span>
      <span className="text-text-muted text-sm break-words">{[row.action, ...detail].join(" · ")}</span>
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
  const search = (query.busca ?? "").trim().slice(0, 120);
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
    <form action="/admin/auditoria" method="get" className="flex flex-wrap items-end gap-2">
      {tab !== "feito" ? <input type="hidden" name="aba" value={tab} /> : null}
      {firm ? <input type="hidden" name="escritorio" value={firm} /> : null}
      <label className="flex min-w-60 flex-1 flex-col gap-1.5">
        <span className="text-text-primary text-sm font-semibold">{t("trails.search")}</span>
        <input
          name="busca"
          type="search"
          defaultValue={search}
          maxLength={120}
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
              <p className="text-text-muted">{search ? t("trails.none_matching") : t("trails.none")}</p>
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
            <p className="text-text-muted">{search ? t("trails.none_matching") : t("trails.none")}</p>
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
