// The case's money (FI-044 to FI-053, FI-065, FI-090; docs/PLANO.md F10), its own read, failing alone: to anybody of
// the firm who reads the cases' costs, the costs and "Registrar custo"; to who reads the books, besides, the case's
// fees (from the firm's terms or by hand, and whether OneJur wrote their bills), the bills of the case with their
// receipts and, on a late fee, what the contract asks today (said, never written), the splits with colleagues, the path
// its released money takes, the alvarás registered as received and each client's part. OneJur records, reads and
// warns; it never moves money.
import { CoinsIcon, DotsThreeVerticalIcon } from "@phosphor-icons/react/ssr";
import { lateCharge } from "@onejur/rules/honorarios";
import Link from "next/link";
import {
  billWhat,
  financeiroRefusals,
  financeiroWords as t,
  money,
  readCaseMoney,
  type CaseMoney,
  type ShareRow,
} from "../../../../../domains/financeiro/index.ts";
import { MoneyForm, type MoneyField, type MoneyFormWords } from "../../../../../domains/financeiro/client.dinheiro.ts";
import type { Claims } from "../../../../../infra/db.ts";
import { ActsMenu, type ActsWords, type MenuAct } from "../../../../../ui/acts-menu.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import {
  absorbCostAction,
  alvaraAction,
  caseCostAction,
  caseFeesAction,
  caseFeesFromTermsAction,
  casePathAction,
  endSplitAction,
  feeSplitAction,
} from "./money-actions.ts";

const MENU = <DotsThreeVerticalIcon size={20} aria-hidden />;
const DAY = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
const dayOf = (iso: string) => DAY.format(new Date(`${String(iso).slice(0, 10)}T00:00:00Z`));
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

function formWords(submit: string, saved: string): MoneyFormWords {
  return {
    submit,
    working: t("open.saving"),
    saved,
    failed: t("error.failed"),
    errors: financeiroRefusals(),
  };
}

function actsWords(): ActsWords {
  return {
    back: t("open.back"),
    confirm: t("dinheiro.act.confirm"),
    save: t("dinheiro.act.confirm"),
    working: t("open.saving"),
    failed: t("error.failed"),
    errors: financeiroRefusals(),
  };
}

/** The fields of a case's fees, by hand (FI-044). */
export function feeFormFields(): MoneyField[] {
  return [
    { name: "entry_cents", label: t("dinheiro.fees.entry"), kind: "money" },
    { name: "installments", label: t("dinheiro.fees.installments"), kind: "count" },
    { name: "installment_cents", label: t("dinheiro.fees.installment"), kind: "money" },
    { name: "monthly_cents", label: t("dinheiro.fees.monthly"), kind: "money" },
    { name: "monthly_months", label: t("dinheiro.fees.months"), kind: "count" },
    { name: "success_percent", label: t("dinheiro.fees.success"), kind: "percent" },
    { name: "success_min_cents", label: t("dinheiro.fees.success_min"), kind: "money" },
    { name: "settlement_percent", label: t("dinheiro.fees.settlement"), kind: "percent" },
    { name: "hearing_cents", label: t("dinheiro.fees.hearing"), kind: "money" },
    { name: "appeal_cents", label: t("dinheiro.fees.appeal"), kind: "money" },
    { name: "late_fine_percent", label: t("dinheiro.fees.fine"), kind: "percent" },
    { name: "late_interest_percent", label: t("dinheiro.fees.interest"), kind: "percent" },
  ];
}

/** The fees in one line: what the client pays and how. */
function feesLine(f: NonNullable<CaseMoney["fees"]>): string {
  const parts: string[] = [];
  if (Number(f.entry_cents) > 0) parts.push(t("dinheiro.fees.line_entry", { value: money(f.entry_cents) }));
  if (Number(f.installments) > 0) {
    parts.push(t("dinheiro.fees.line_installments", { count: f.installments, value: money(f.installment_cents) }));
  }
  if (Number(f.monthly_months) > 0) {
    parts.push(t("dinheiro.fees.line_monthly", { count: f.monthly_months, value: money(f.monthly_cents) }));
  }
  if (Number(f.success_percent) > 0) {
    parts.push(t("dinheiro.fees.line_success", { percent: String(f.success_percent).replace(".", ",") }));
  }
  if (Number(f.hearing_cents) > 0) parts.push(t("dinheiro.fees.line_hearing", { value: money(f.hearing_cents) }));
  if (Number(f.appeal_cents) > 0) parts.push(t("dinheiro.fees.line_appeal", { value: money(f.appeal_cents) }));
  return parts.join(" · ");
}

function Fees({ caseId, m }: { caseId: string; m: CaseMoney }) {
  const f = m.fees;
  const late = (m.bills ?? []).filter((b) => b.status === "open" && b.due_on < today());
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-text-primary text-sm font-bold">{t("dinheiro.case.fees")}</h3>
      {f ? (
        <>
          <p className="text-text-secondary-dark text-sm">{feesLine(f) || t("dinheiro.fees.only_terms")}</p>
          <p className="text-text-muted text-xs">
            {f.source === "terms" ? t("dinheiro.case.from_terms") : t("dinheiro.case.by_hand")}
            {" · "}
            {f.bills_at
              ? t("dinheiro.case.bills_written", { day: dayOf(f.bills_at) })
              : m.books_open
                ? t("dinheiro.case.bills_writing")
                : t("dinheiro.case.bills_when_open")}
          </p>
        </>
      ) : (
        <p className="text-text-secondary-dark text-sm">{t("dinheiro.case.no_fees")}</p>
      )}
      {(m.bills ?? []).length > 0 ? (
        <ul className="flex flex-col gap-1.5">
          {(m.bills ?? []).map((b) => {
            const charge =
              b.status === "open" && f
                ? lateCharge(
                    Number(b.cents) - Number(b.paid_cents),
                    b.due_on,
                    today(),
                    Number(f.late_fine_percent),
                    Number(f.late_interest_percent),
                  )
                : null;
            return (
              <li key={b.id} className="border-grey-100 flex flex-wrap items-center gap-2 rounded-md border px-3 py-2">
                <span className="text-text-primary text-sm font-semibold">
                  {billWhat(b) ?? t("dinheiro.bill.other")}
                </span>
                <span className="text-text-secondary-dark text-sm tabular-nums">{money(b.cents)}</span>
                <span className="text-text-muted text-xs">
                  {b.status === "paid" && b.paid_on
                    ? t("dinheiro.bill.paid", { day: dayOf(b.paid_on) })
                    : t("dinheiro.bill.due", { day: dayOf(b.due_on) })}
                </span>
                {b.by_one ? <Chip tone="primary">{t("entries.by_one")}</Chip> : null}
                {charge && charge.days > 0 && charge.totalCents > Number(b.cents) - Number(b.paid_cents) ? (
                  <Chip tone="warning">
                    {t("dinheiro.bill.late_charge", { value: money(charge.totalCents), days: charge.days })}
                  </Chip>
                ) : null}
                {b.receipt?.status === "issued" && b.receipt.code ? (
                  <Link href={`/verificar/${b.receipt.code}`} className="text-xs font-semibold">
                    {t("dinheiro.paper.see_receipt")}
                  </Link>
                ) : b.receipt ? (
                  <span className="text-text-muted text-xs">
                    {t(b.receipt.requested ? "dinheiro.paper.issuing" : "dinheiro.paper.held")}
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      {late.length > 0 ? <p className="text-text-muted text-xs">{t("dinheiro.bill.late_said")}</p> : null}
      {!f || !f.bills_at ? (
        <details className="flex flex-col gap-2">
          <summary className="text-primary cursor-pointer text-sm font-semibold">
            {f ? t("dinheiro.case.change_fees") : t("dinheiro.case.set_fees")}
          </summary>
          <div className="flex flex-col gap-3 pt-2">
            {m.has_terms ? (
              <MoneyForm
                fields={[]}
                words={formWords(t("dinheiro.case.use_terms"), t("dinheiro.case.fees_saved"))}
                act={caseFeesFromTermsAction.bind(null, caseId)}
              />
            ) : (
              <p className="text-text-muted text-xs">
                {t("dinheiro.case.no_terms")}{" "}
                <Link href="/financeiro/configuracao#dinheiro">{t("dinheiro.case.to_terms")}</Link>
              </p>
            )}
            <MoneyForm
              fields={feeFormFields()}
              words={formWords(t("dinheiro.case.save_fees"), t("dinheiro.case.fees_saved"))}
              act={caseFeesAction.bind(null, caseId)}
            />
          </div>
        </details>
      ) : null}
    </section>
  );
}

function Splits({ caseId, m }: { caseId: string; m: CaseMoney }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-text-primary text-sm font-bold">{t("dinheiro.case.splits")}</h3>
      {(m.splits ?? []).length === 0 ? (
        <p className="text-text-muted text-sm">{t("dinheiro.case.no_splits")}</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {(m.splits ?? []).map((s) => {
            const act: MenuAct = {
              key: "end",
              label: t("dinheiro.case.end_split"),
              title: t("dinheiro.case.end_split_title"),
              line: t("dinheiro.case.end_split_line"),
              note: { label: t("dinheiro.reason"), minLength: 3, maxLength: 300 },
              run: endSplitAction.bind(null, caseId, s.id),
            };
            return (
              <li key={s.id} className="flex items-center justify-between gap-2 text-sm">
                <span>
                  {s.name} · {s.bar_registration} · {String(s.percent).replace(".", ",")}%
                </span>
                <ActsMenu label={s.name} icon={MENU} acts={[act]} words={actsWords()} />
              </li>
            );
          })}
        </ul>
      )}
      <details>
        <summary className="text-primary cursor-pointer text-sm font-semibold">{t("dinheiro.case.split")}</summary>
        <div className="pt-2">
          <MoneyForm
            clearOnDone
            fields={[
              { name: "name", label: t("dinheiro.split.name"), kind: "text", required: true },
              { name: "document", label: t("dinheiro.split.document"), kind: "text", required: true, maxLength: 20 },
              {
                name: "bar_registration",
                label: t("dinheiro.split.bar"),
                hint: t("dinheiro.split.bar_hint"),
                kind: "text",
                required: true,
                maxLength: 20,
              },
              { name: "percent", label: t("dinheiro.split.percent"), kind: "percent", required: true, maxLength: 6 },
            ]}
            words={formWords(t("dinheiro.case.split"), t("dinheiro.split.saved"))}
            act={feeSplitAction.bind(null, caseId)}
          />
        </div>
      </details>
    </section>
  );
}

function Costs({ caseId, m, operates }: { caseId: string; m: CaseMoney; operates: boolean }) {
  const costs = m.costs ?? [];
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-text-primary text-sm font-bold">{t("dinheiro.case.costs")}</h3>
      {costs.length === 0 ? (
        <p className="text-text-muted text-sm">{t("dinheiro.case.no_costs")}</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {costs.map((c) => (
            <li key={c.id} className="border-grey-100 flex flex-wrap items-center gap-2 rounded-md border px-3 py-2">
              <span className="text-text-primary text-sm font-semibold">{c.description}</span>
              <span className="text-text-secondary-dark text-sm tabular-nums">{money(c.cents)}</span>
              <span className="text-text-muted text-xs">
                {dayOf(c.spent_on)} · {t(`dinheiro.cost.paid_by.${c.paid_by}`)}
                {c.owed_by ? ` · ${t(`dinheiro.cost.owed_by.${c.owed_by}`)}` : ""}
              </span>
              {c.absorbed ? <Chip>{t("dinheiro.cost.absorbed")}</Chip> : null}
              {operates && c.owed_by === "client" && !c.absorbed ? (
                <ActsMenu
                  label={c.description}
                  icon={MENU}
                  words={actsWords()}
                  acts={[
                    {
                      key: "absorb",
                      label: t("dinheiro.cost.absorb"),
                      title: t("dinheiro.cost.absorb_title"),
                      line: t("dinheiro.cost.absorb_line"),
                      note: { label: t("dinheiro.reason"), minLength: 3, maxLength: 300 },
                      run: absorbCostAction.bind(null, caseId, c.id),
                    },
                  ]}
                />
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <details>
        <summary className="text-primary cursor-pointer text-sm font-semibold">{t("dinheiro.case.add_cost")}</summary>
        <div className="pt-2">
          <MoneyForm
            clearOnDone
            fields={[
              { name: "description", label: t("dinheiro.cost.what"), kind: "text", required: true, maxLength: 200 },
              { name: "cents", label: t("dinheiro.cost.value"), kind: "money", required: true },
              { name: "spent_on", label: t("dinheiro.cost.day"), kind: "date", required: true, value: today() },
              {
                name: "paid_by",
                label: t("dinheiro.cost.who_paid"),
                kind: "select",
                value: "firm",
                options: [
                  { value: "firm", label: t("dinheiro.cost.paid_by.firm") },
                  { value: "client", label: t("dinheiro.cost.paid_by.client") },
                ],
              },
              {
                name: "owed_by",
                label: t("dinheiro.cost.who_owes"),
                kind: "select",
                value: "client",
                options: [
                  { value: "client", label: t("dinheiro.cost.owed_by.client") },
                  { value: "re", label: t("dinheiro.cost.owed_by.re") },
                  { value: "", label: t("dinheiro.cost.owed_by.none") },
                ],
              },
            ]}
            words={formWords(t("dinheiro.case.add_cost"), t("dinheiro.cost.saved"))}
            act={caseCostAction.bind(null, caseId)}
          />
        </div>
      </details>
    </section>
  );
}

function ClientMoney({
  caseId,
  m,
  shares,
  operates,
}: {
  caseId: string;
  m: CaseMoney;
  shares: ShareRow[];
  operates: boolean;
}) {
  const path = m.path;
  const alvaras = m.alvaras ?? [];
  const lawsuits = m.lawsuits ?? [];
  if (!m.money_expected && alvaras.length === 0 && shares.length === 0 && lawsuits.length === 0) return null;
  const pathAct: MenuAct | null =
    path && operates
      ? {
          key: "path",
          label: t("dinheiro.case.change_path"),
          title: t("dinheiro.case.change_path"),
          choose: {
            label: t("dinheiro.case.path_choose"),
            value: path.case_choice ?? "",
            options: [
              { value: "", label: t("dinheiro.case.path_firm_default") },
              { value: "firm", label: t("dinheiro.path.firm") },
              { value: "direct", label: t("dinheiro.path.direct") },
            ],
          },
          run: casePathAction.bind(null, caseId),
        }
      : null;
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-text-primary text-sm font-bold">{t("dinheiro.case.client_money")}</h3>
      {path ? (
        <div className="text-text-secondary-dark flex flex-wrap items-center gap-2 text-sm">
          {t(`dinheiro.path.${path.path}`)}
          <span className="text-text-muted text-xs">
            {t(`dinheiro.case.path_by.${path.chosen_by}`)}
            {path.court_accepts ? "" : ` · ${t("dinheiro.case.court_no_direct")}`}
          </span>
          {pathAct ? (
            <ActsMenu label={t("dinheiro.case.change_path")} icon={MENU} acts={[pathAct]} words={actsWords()} />
          ) : null}
        </div>
      ) : null}
      {alvaras.map((a) => (
        <div key={a.fact} className="border-grey-100 flex flex-col gap-2 rounded-md border px-3 py-2">
          <span className="text-text-primary text-sm font-semibold">
            {a.received_on
              ? t("dinheiro.alvara.received", { value: money(a.received_cents), day: dayOf(a.received_on) })
              : t("dinheiro.alvara.expected", { value: a.cents ? money(a.cents) : t("dinheiro.alvara.no_value") })}
          </span>
          {a.received_on ? (
            <span className="text-text-muted text-xs">
              {a.release === "split"
                ? t("dinheiro.alvara.split")
                : a.release === "pending"
                  ? t("dinheiro.alvara.splitting")
                  : t("dinheiro.alvara.release_coming")}
            </span>
          ) : (
            <details>
              <summary className="text-primary cursor-pointer text-sm font-semibold">
                {t("dinheiro.alvara.register")}
              </summary>
              <div className="pt-2">
                <MoneyForm
                  fields={alvaraFields(a.cents)}
                  words={formWords(t("dinheiro.alvara.register"), t("dinheiro.alvara.saved"))}
                  act={alvaraAction.bind(null, caseId, a.lawsuit, a.fact)}
                />
              </div>
            </details>
          )}
        </div>
      ))}
      {lawsuits.length > 0 ? (
        <details>
          <summary className="text-primary cursor-pointer text-sm font-semibold">
            {t("dinheiro.alvara.register_new")}
          </summary>
          <div className="flex flex-col gap-3 pt-2">
            {lawsuits.map((l) => (
              <div key={l.id} className="flex flex-col gap-1">
                <span className="text-text-muted text-xs">{l.cnj ?? l.court}</span>
                <MoneyForm
                  clearOnDone
                  fields={alvaraFields(null)}
                  words={formWords(t("dinheiro.alvara.register"), t("dinheiro.alvara.saved"))}
                  act={alvaraAction.bind(null, caseId, l.id, null)}
                />
              </div>
            ))}
          </div>
        </details>
      ) : null}
      {shares.length > 0 ? (
        <ul className="flex flex-col gap-1.5">
          {shares.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold">{s.person_name ?? t("dinheiro.share.no_person")}</span>
              <span className="tabular-nums">{money(s.payable_cents)}</span>
              <Chip tone={s.status === "paid" || s.status === "direct" ? "success" : "info"}>
                {t(`dinheiro.share.status.${s.status}`)}
              </Chip>
            </li>
          ))}
          <li>
            <Link href="/financeiro/repasses" className="text-xs font-semibold">
              {t("dinheiro.case.to_shares")}
            </Link>
          </li>
        </ul>
      ) : null}
    </section>
  );
}

function alvaraFields(cents: number | null): MoneyField[] {
  return [
    {
      name: "received_cents",
      label: t("dinheiro.alvara.value"),
      kind: "money",
      required: true,
      value: cents ? (cents / 100).toFixed(2).replace(".", ",") : "",
    },
    { name: "received_on", label: t("dinheiro.alvara.day"), kind: "date", required: true, value: today() },
  ];
}

/** The case's money card: its own read; a person who reads nothing of the books sees nothing of it. */
export async function MoneyCard({ caseId, claims }: { caseId: string; claims: Claims }) {
  const read = await readCaseMoney(claims, caseId).catch(() => null);
  if (!read || !read.viewer.ok) {
    return <CardFailed title={t("dinheiro.case.title")} what={t("dinheiro.case.what")} />;
  }
  const m = read.money;
  if (!m || m.level === "none") return null;
  const reads = m.bills !== null;
  const operates = read.viewer.books === "operate" || read.viewer.books === "configure";
  return (
    <Card id="dinheiro">
      <CardTitle icon={<CoinsIcon size={22} aria-hidden />} hint={t("dinheiro.case.hint")}>
        {t("dinheiro.case.title")}
      </CardTitle>
      {reads ? <Fees caseId={caseId} m={m} /> : null}
      {reads ? <Splits caseId={caseId} m={m} /> : null}
      <Costs caseId={caseId} m={m} operates={operates && m.books_open} />
      {reads ? <ClientMoney caseId={caseId} m={m} shares={read.shares} operates={operates} /> : null}
      <p className="text-text-muted text-xs">{t("dinheiro.money_line")}</p>
    </Card>
  );
}
