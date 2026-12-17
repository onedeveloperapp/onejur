// The operator's accounts with no firm (parity OP-006): those that neither founded nor joined one, with the tiles
// counting what each filter lists, from the same flags the rows carry, and the filter and the page in the address;
// what is searched (a name, an e-mail) travels in the request and a short cookie of this console, never in the address
// (search.ts). Each account's menu gives or takes the operator role (OP-001), zeroes the second factor (OP-015) or blocks
// it (OP-014); never on the operator who reads, and never a block or a factor of another operator. The account, never
// content.
import { DotsThreeIcon, MagnifyingGlassIcon, UserCircleIcon } from "@phosphor-icons/react/ssr";
import {
  ACCOUNT_FILTERS,
  operatorRefusals,
  operatorWords as t,
  readAccounts,
  type AccountFilter,
  type AccountRow,
} from "../../../../domains/operador/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { ActsMenu, type ActsWords, type MenuAct, type MenuLink } from "../../../../ui/acts-menu.tsx";
import { ButtonLink, buttonClass } from "../../../../ui/button.tsx";
import { Card } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { cn } from "../../../../ui/cn.ts";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { NumberCard } from "../../../../ui/number-card.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { searchConsoleAction } from "../search-action.ts";
import { CONSOLE_SEARCH_MARK, CONSOLE_SEARCH_MAX, consoleSearch } from "../search.ts";
import { resetAccountFactorsAction, setBlockedAccountAction, setOperatorAction } from "./actions.ts";
import { LOCALE } from "@onejur/content";

export const metadata = { title: t("console.accounts") };

const DAY = new Intl.DateTimeFormat(LOCALE, {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const day = (value: string) => DAY.format(new Date(value));
const MENU_ICON = <DotsThreeIcon size={22} weight="bold" aria-hidden />;
const NOTE = { label: t("dossier.note"), hint: t("dossier.note_hint"), minLength: 8, maxLength: 500 };
const CODES = ["note_invalid", "reason_invalid", "act_self", "act_operator", "operator_in_firm", "person_not_found"];

type Search = { filtro?: string; busca?: string; pagina?: string };

function address(filter: AccountFilter, search: string, page = 1): string {
  const query = new URLSearchParams();
  if (filter !== "all") query.set("filtro", filter);
  if (search) query.set("busca", CONSOLE_SEARCH_MARK);
  if (page > 1) query.set("pagina", String(page));
  const text = query.toString();
  return text ? `/admin/contas?${text}` : "/admin/contas";
}

function actsWords(): ActsWords {
  return {
    back: t("dossier.back_dialog"),
    confirm: t("dossier.confirm"),
    save: t("dossier.save"),
    working: t("dossier.working"),
    failed: t("error.failed"),
    errors: operatorRefusals(CODES),
  };
}

/** A ban with no end is written by the login service as a hundred years: said as blocked, never as a date. */
function blockedFact(until: string): string {
  const years = (new Date(until).getTime() - Date.now()) / (365.25 * 24 * 3600 * 1000);
  return years > 50 ? t("dossier.blocked") : t("dossier.banned", { day: day(until) });
}

function facts(account: AccountRow): string[] {
  const out = [
    t("accounts.created", { day: day(account.created_at) }),
    account.last_sign_in_at ? t("accounts.last", { day: day(account.last_sign_in_at) }) : t("accounts.never"),
    t("accounts.provider", {
      provider: account.provider === "google" ? t("accounts.provider.google") : t("accounts.provider.email"),
    }),
    account.factors === 0
      ? t("dossier.no_factor")
      : account.factors === 1
        ? t("dossier.factor_one")
        : t("dossier.factors", { count: account.factors }),
  ];
  if (account.invitations > 0) {
    out.push(
      account.invitations === 1
        ? t("accounts.invitations_one")
        : t("accounts.invitations", { count: account.invitations }),
    );
  }
  if (!account.confirmed) out.push(t("dossier.unconfirmed"));
  if (account.banned_until) out.push(blockedFact(account.banned_until));
  return out;
}

function acts(account: AccountRow): (MenuAct | MenuLink)[] {
  if (account.me) return [];
  const name = account.name ?? account.email ?? "";
  const list: (MenuAct | MenuLink)[] = [
    account.operator
      ? {
          key: `take-${account.user_id}`,
          label: t("accounts.take_operator"),
          title: t("accounts.take_title", { name }),
          line: t("accounts.take_line"),
          note: NOTE,
          run: setOperatorAction.bind(null, account.user_id, false),
        }
      : {
          key: `make-${account.user_id}`,
          label: t("accounts.make_operator"),
          title: t("accounts.make_title", { name }),
          line: t("accounts.make_line"),
          note: NOTE,
          run: setOperatorAction.bind(null, account.user_id, true),
        },
  ];
  if (account.operator) return list;
  if (account.factors > 0) {
    list.push({
      key: `reset-${account.user_id}`,
      label: t("dossier.reset"),
      title: t("dossier.reset_title", { name }),
      line: t("dossier.reset_line"),
      note: NOTE,
      run: resetAccountFactorsAction.bind(null, account.user_id),
    });
  }
  const blocked = Boolean(account.banned_until);
  list.push({
    key: `${blocked ? "unblock" : "block"}-${account.user_id}`,
    label: blocked ? t("dossier.unblock") : t("dossier.block"),
    title: blocked ? t("dossier.unblock_title", { name }) : t("dossier.block_title", { name }),
    line: blocked ? t("dossier.unblock_line") : t("dossier.block_line"),
    note: NOTE,
    run: setBlockedAccountAction.bind(null, account.user_id, !blocked),
  });
  list.push({
    key: `delete-${account.user_id}`,
    label: t("deletion.menu"),
    href: `/admin/contas/${account.user_id}/excluir`,
  });
  return list;
}

function Row({ account }: { account: AccountRow }) {
  return (
    <li className="border-grey-100 flex items-start gap-3 border-t py-3 first:border-t-0">
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-text-primary font-semibold">{account.name ?? t("accounts.no_name")}</span>
          {account.me ? <Chip tone="primary">{t("accounts.you")}</Chip> : null}
          {account.operator ? <Chip tone="info">{t("dossier.operator")}</Chip> : null}
        </span>
        {account.email ? <span className="text-text-secondary-dark text-sm break-words">{account.email}</span> : null}
        <span className="text-text-muted text-sm">{facts(account).join(" · ")}</span>
      </span>
      <ActsMenu
        label={account.name ?? account.email ?? t("accounts.no_name")}
        icon={MENU_ICON}
        acts={acts(account)}
        words={actsWords()}
      />
    </li>
  );
}

export default async function AdminAccounts({ searchParams }: { searchParams: Promise<Search> }) {
  const query = await searchParams;
  const filter = (ACCOUNT_FILTERS as readonly string[]).includes(query.filtro ?? "")
    ? (query.filtro as AccountFilter)
    : "all";
  const search = await consoleSearch("contas", query.busca);
  const page = Math.max(1, Number.parseInt(query.pagina ?? "1", 10) || 1);
  const claims = await currentClaims();
  const read = claims ? await readAccounts(claims, { filter, search, page }).catch(() => null) : null;
  const header = <PageHeader title={t("console.accounts")} hint={t("accounts.hint")} />;
  if (!read) {
    return (
      <>
        {header}
        <CardFailed title={t("console.accounts")} what={t("accounts.what")} />
      </>
    );
  }
  const { accounts } = read;
  const pages = Math.max(1, Math.ceil(accounts.matching / accounts.size));
  return (
    <>
      {header}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {ACCOUNT_FILTERS.map((key) => (
          <NumberCard
            key={key}
            title={t(`accounts.filter.${key}`)}
            value={accounts.totals[key]}
            href={address(key, search)}
            className={cn(key === filter && "border-primary")}
          />
        ))}
      </div>
      <Card>
        <form action={searchConsoleAction} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="console" value="contas" />
          {filter !== "all" ? <input type="hidden" name="filtro" value={filter} /> : null}
          <label className="flex min-w-60 flex-1 flex-col gap-1.5">
            <span className="text-text-primary text-sm font-semibold">{t("firms.search")}</span>
            <input
              name="busca"
              type="search"
              defaultValue={search}
              maxLength={CONSOLE_SEARCH_MAX}
              autoComplete="off"
              className="bg-background-paper text-text-primary border-grey-200 h-11 rounded-md border px-3 text-base"
            />
          </label>
          <button type="submit" className={buttonClass("primary", "md", "gap-2")}>
            <MagnifyingGlassIcon size={18} aria-hidden />
            {t("firms.search_go")}
          </button>
          {search ? (
            <ButtonLink href={address(filter, "")} variant="text">
              {t("firms.clear")}
            </ButtonLink>
          ) : null}
        </form>
        {accounts.totals.all === 0 && !search ? (
          <EmptyState
            icon={<UserCircleIcon size={32} aria-hidden />}
            title={t("accounts.empty")}
            line={t("accounts.empty_line")}
          />
        ) : accounts.rows.length === 0 ? (
          <EmptyState
            icon={<MagnifyingGlassIcon size={32} aria-hidden />}
            title={search ? t("accounts.none_matching") : t("accounts.none_in_view")}
            action={
              search ? (
                <ButtonLink href={address(filter, "")} variant="outline" size="sm">
                  {t("firms.clear")}
                </ButtonLink>
              ) : (
                <ButtonLink href={address("all", "")} variant="outline" size="sm">
                  {t("accounts.show_all")}
                </ButtonLink>
              )
            }
          />
        ) : (
          <>
            <p className="text-text-muted text-sm">
              {accounts.matching === 1
                ? t("accounts.matching_one")
                : t("accounts.matching", { count: accounts.matching })}
            </p>
            <ul className="flex flex-col">
              {accounts.rows.map((account) => (
                <Row key={account.user_id} account={account} />
              ))}
            </ul>
            {pages > 1 ? (
              <div className="flex items-center justify-between gap-3">
                {page > 1 ? (
                  <ButtonLink href={address(filter, search, page - 1)} variant="outline" size="sm">
                    {t("firms.prev")}
                  </ButtonLink>
                ) : (
                  <span />
                )}
                <span className="text-text-muted text-sm">{t("firms.page", { page, pages })}</span>
                {page < pages ? (
                  <ButtonLink href={address(filter, search, page + 1)} variant="outline" size="sm">
                    {t("firms.next")}
                  </ButtonLink>
                ) : (
                  <span />
                )}
              </div>
            ) : null}
          </>
        )}
      </Card>
    </>
  );
}
