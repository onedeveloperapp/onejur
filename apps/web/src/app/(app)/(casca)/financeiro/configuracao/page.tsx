// The books' settings (FI-001, FI-004 to FI-006), for who configures them: who sees the books and at which level, the
// firm's accounts (the last digits of a number, never more), the chart of accounts (provisional until an accountant
// reviews it, D21) and the cost centers, each archived with its reason and brought back. The parts of the books add
// their own cards below (how the client pays, the fee terms, the money's path, the accountant).
import { DotsThreeVerticalIcon, PlusIcon, XIcon } from "@phosphor-icons/react/ssr";
import {
  BOOK_LEVELS,
  financeiroRefusals,
  financeiroWords as t,
  money,
  readBooksSettings,
  type BooksAccount,
  type BooksCategory,
  type BooksCenter,
  type BooksPerson,
} from "../../../../../domains/financeiro/index.ts";
import { RegisterPanel } from "../../../../../domains/financeiro/client.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { ActsMenu, type ActsWords, type MenuAct } from "../../../../../ui/acts-menu.tsx";
import { ButtonLink } from "../../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { say } from "../../../../../ui/words.ts";
import { BooksGate, booksGate } from "../books-gate.tsx";
import { archiveAction, restoreAction } from "../actions.ts";
import { NEW_ACCOUNT, type AccountValue, type AccountWords } from "../account-fields.tsx";
import { ContasCard } from "./contas-card.tsx";
import { MoneySettingsCard } from "./dinheiro-card.tsx";
import { RelatoriosCard } from "./relatorios-card.tsx";
import { AccessSelect, AccountEditor, CategoryForm, CenterForm } from "./settings-forms.tsx";

export const metadata = { title: t("settings.title") };

const MENU = <DotsThreeVerticalIcon size={20} aria-hidden />;
const CLOSE = <XIcon size={20} aria-hidden />;
const PLUS = <PlusIcon size={16} aria-hidden />;
const KINDS = ["income", "expense", "client_money", "partner_in", "partner_out"] as const;
const DRES = ["receita", "deducao", "custo", "despesa", "financeiro", "fora"] as const;
const DFCS = ["operacional", "investimento", "financiamento", "fora"] as const;

function actsWords(): ActsWords {
  return {
    back: t("open.back"),
    confirm: t("settings.archive"),
    save: t("settings.archive"),
    working: t("open.saving"),
    failed: t("error.failed"),
    errors: financeiroRefusals(),
  };
}

function accountWords(): AccountWords {
  return {
    kind: t("account.kind_label"),
    kinds: {
      bank: t("account.kind.bank"),
      cash: t("account.kind.cash"),
      card: t("account.kind.card"),
      receiving: t("account.kind.receiving"),
      custody: t("account.kind.custody"),
    },
    name: t("account.name_label"),
    institution: t("account.institution_label"),
    tail: t("account.tail_label"),
    tailHint: t("account.tail_hint"),
    opening: t("account.opening_label"),
    closing: t("account.closing_label"),
    due: t("account.due_label"),
  };
}

function registerActs(what: "account" | "category" | "cost_center", id: string, name: string, archived: boolean) {
  const acts: MenuAct[] = archived
    ? [
        {
          key: "restore",
          label: t("settings.restore"),
          title: t("settings.restore"),
          line: name,
          confirm: t("settings.restore"),
          run: restoreAction.bind(null, what, id),
        },
      ]
    : [
        {
          key: "archive",
          label: t("settings.archive"),
          title: t("settings.archive"),
          line: name,
          note: { label: t("settings.archive_reason"), minLength: 3, maxLength: 300 },
          run: archiveAction.bind(null, what, id),
        },
      ];
  return acts;
}

export default async function BooksSettingsPage() {
  const header = (
    <PageHeader
      title={t("settings.title")}
      hint={t("settings.hint")}
      aside={
        <ButtonLink href="/financeiro" variant="text" size="sm">
          {t("settings.back")}
        </ButtonLink>
      }
    />
  );
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readBooksSettings(claims).catch(() => null);
  if (!read || !read.viewer.ok) {
    return (
      <>
        {header}
        <CardFailed what={t("settings.what")} />
      </>
    );
  }
  const gate = booksGate(read.viewer, "configures");
  if (gate) {
    return (
      <>
        {header}
        <BooksGate state={gate} viewer={read.viewer} />
      </>
    );
  }
  if (!read.registers) {
    return (
      <>
        {header}
        <CardFailed what={t("settings.what")} />
      </>
    );
  }
  const { registers, people } = read;
  return (
    <>
      {header}
      <AccessCard people={people} me={read.viewer.user_id} />
      <AccountsCard accounts={registers.accounts} />
      <ChartCard categories={registers.categories} />
      <CentersCard centers={registers.centers} />
      <ContasCard />
      <MoneySettingsCard claims={claims} />
      <RelatoriosCard />
      <LiveTopics topics={["financeiro"]} />
    </>
  );
}

function accessWords(name: string) {
  return {
    save: t("settings.access_save"),
    saved: t("settings.access_saved"),
    raise: {
      operate: {
        title: t("settings.access_raise_title", { name, level: t("level.operate") }),
        line: t("settings.access_raise_operate", { name }),
      },
      configure: {
        title: t("settings.access_raise_title", { name, level: t("level.configure") }),
        line: t("settings.access_raise_configure", { name }),
      },
    },
    raiseConfirm: t("settings.access_raise_confirm"),
    acts: { ...actsWords(), confirm: t("settings.access_raise_confirm"), save: t("settings.access_save") },
    errors: financeiroRefusals(),
    failed: t("error.failed"),
  };
}

function AccessCard({ people, me }: { people: BooksPerson[]; me: string | null }) {
  const options = BOOK_LEVELS.map((l) => ({
    value: l,
    label: t(`level.${l}`),
  }));
  return (
    <Card>
      <CardTitle hint={t("settings.access_hint")}>{t("settings.access_title")}</CardTitle>
      <ul className="flex flex-col">
        {people.map((person) => (
          <li
            key={person.user_id}
            className="border-grey-50 flex flex-wrap items-center gap-3 border-b py-3 last:border-b-0"
          >
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-text-primary truncate font-semibold">
                {person.name || t("settings.access_unnamed")}
                {person.user_id === me ? ` · ${t("settings.access_you")}` : ""}
              </span>
              {person.decides ? <span className="text-text-muted text-sm">{t("settings.access_decides")}</span> : null}
            </div>
            {person.decides || person.user_id === me ? (
              <Chip tone="primary">{t(`level.${person.level}`)}</Chip>
            ) : (
              <div className="w-full sm:w-64">
                <AccessSelect
                  user={person.user_id}
                  level={person.level}
                  label={t("settings.access_of", { name: person.name || t("settings.access_unnamed") })}
                  options={options}
                  words={accessWords(person.name || t("settings.access_unnamed"))}
                />
              </div>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function valueOf(account: BooksAccount): AccountValue {
  const opening = account.opening_cents ?? 0;
  return {
    kind: account.kind,
    name: account.name,
    institution: account.institution ?? "",
    number_tail: account.number_tail ?? "",
    opening: opening === 0 ? "" : (opening / 100).toFixed(2).replace(".", ","),
    closing_day: account.closing_day ? String(account.closing_day) : "",
    due_day: account.due_day ? String(account.due_day) : "",
  };
}

function AccountsCard({ accounts }: { accounts: BooksAccount[] }) {
  const words = accountWords();
  const editor = {
    words,
    save: t("account.save"),
    saved: t("account.saved"),
    errors: financeiroRefusals(),
    failed: t("error.failed"),
  };
  return (
    <Card id="contas">
      <CardTitle hint={t("settings.accounts_hint")}>{t("settings.accounts_title")}</CardTitle>
      <ul className="flex flex-col">
        {accounts.map((account) => (
          <li key={account.id} className="border-grey-50 flex flex-col gap-2 border-b py-3 last:border-b-0">
            <div className="flex items-center gap-3">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-text-primary truncate font-semibold">{account.name}</span>
                <span className="text-text-muted text-sm">
                  {[
                    t(`account.kind.${account.kind}`),
                    account.number_tail ? t("home.account_tail", { tail: account.number_tail }) : null,
                    money(account.balance_cents),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </div>
              {account.archived ? <Chip>{t("settings.archived")}</Chip> : null}
              <ActsMenu
                label={account.name}
                icon={MENU}
                acts={registerActs("account", account.id, account.name, account.archived === true)}
                words={actsWords()}
              />
            </div>
            {account.archived ? null : (
              <div>
                <RegisterPanel
                  label={t("account.edit")}
                  title={account.name}
                  closeLabel={say("drawer.close")}
                  closeIcon={CLOSE}
                >
                  <AccountEditor id={account.id} value={valueOf(account)} {...editor} />
                </RegisterPanel>
              </div>
            )}
          </li>
        ))}
      </ul>
      {accounts.length === 0 ? <p className="text-text-muted text-sm">{t("home.accounts_empty_line")}</p> : null}
      <div className="pt-3">
        <RegisterPanel
          label={t("home.account_new")}
          title={t("home.account_new")}
          closeLabel={say("drawer.close")}
          closeIcon={CLOSE}
          icon={PLUS}
          variant="outline"
        >
          <AccountEditor id={null} value={NEW_ACCOUNT} {...editor} />
        </RegisterPanel>
      </div>
    </Card>
  );
}

function categoryWords() {
  return {
    kind: t("category.kind_label"),
    kinds: KINDS.map((k) => ({ value: k, label: t(`category.kind.${k}`) })),
    name: t("category.name_label"),
    dre: t("category.dre_label"),
    dres: DRES.map((d) => ({ value: d, label: t(`dre.${d}`) })),
    dfc: t("category.dfc_label"),
    dfcs: DFCS.map((d) => ({ value: d, label: t(`dfc.${d}`) })),
    save: t("settings.chart_save"),
    saved: t("settings.saved"),
    errors: financeiroRefusals(),
    failed: t("error.failed"),
  };
}

function ChartCard({ categories }: { categories: BooksCategory[] }) {
  const groups = [...KINDS, "transfer" as const].map((kind) => ({
    kind,
    rows: categories.filter((c) => c.kind === kind),
  }));
  return (
    <Card>
      <CardTitle hint={t("settings.chart_hint")}>{t("settings.chart_title")}</CardTitle>
      <div className="flex flex-col gap-4">
        {groups
          .filter((g) => g.rows.length > 0)
          .map((group) => (
            <section key={group.kind} className="flex flex-col gap-1">
              <h3 className="text-text-primary-dark text-sm font-bold">{t(`category.kind.${group.kind}`)}</h3>
              <ul className="flex flex-col">
                {group.rows.map((category) => (
                  <li
                    key={category.id}
                    className="border-grey-50 flex items-center gap-3 border-b py-2 last:border-b-0"
                  >
                    <span className="text-text-primary min-w-0 flex-1 truncate text-sm">
                      {category.name}
                      {category.dre_line ? (
                        <span className="text-text-muted">
                          {" "}
                          · {t(`dre.${category.dre_line as (typeof DRES)[number]}`)}
                        </span>
                      ) : null}
                    </span>
                    {category.archived ? <Chip>{t("settings.archived")}</Chip> : null}
                    {category.kind === "transfer" ? null : (
                      <ActsMenu
                        label={category.name}
                        icon={MENU}
                        acts={registerActs("category", category.id, category.name, category.archived)}
                        words={actsWords()}
                      />
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
      </div>
      <div className="pt-3">
        <RegisterPanel
          label={t("settings.chart_new")}
          title={t("settings.chart_new")}
          closeLabel={say("drawer.close")}
          closeIcon={CLOSE}
          icon={PLUS}
          variant="outline"
        >
          <CategoryForm
            id={null}
            value={{ kind: "expense", name: "", dre: "despesa", dfc: "operacional" }}
            words={categoryWords()}
          />
        </RegisterPanel>
      </div>
    </Card>
  );
}

function CentersCard({ centers }: { centers: BooksCenter[] }) {
  const words = {
    name: t("center.name_label"),
    save: t("settings.center_save"),
    saved: t("settings.saved"),
    errors: financeiroRefusals(),
    failed: t("error.failed"),
  };
  return (
    <Card>
      <CardTitle hint={t("settings.centers_hint")}>{t("settings.centers_title")}</CardTitle>
      <ul className="flex flex-col">
        {centers.map((center) => (
          <li key={center.id} className="border-grey-50 flex items-center gap-3 border-b py-2 last:border-b-0">
            <span className="text-text-primary min-w-0 flex-1 truncate text-sm">{center.name}</span>
            {center.archived ? <Chip>{t("settings.archived")}</Chip> : null}
            <ActsMenu
              label={center.name}
              icon={MENU}
              acts={registerActs("cost_center", center.id, center.name, center.archived)}
              words={actsWords()}
            />
          </li>
        ))}
      </ul>
      <div className="pt-3">
        <RegisterPanel
          label={t("settings.center_new")}
          title={t("settings.center_new")}
          closeLabel={say("drawer.close")}
          closeIcon={CLOSE}
          icon={PLUS}
          variant="outline"
        >
          <CenterForm id={null} name="" words={words} />
        </RegisterPanel>
      </div>
    </Card>
  );
}
