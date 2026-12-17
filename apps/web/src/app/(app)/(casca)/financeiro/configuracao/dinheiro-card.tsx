// The books' settings card of the clients' money and the fees (FI-041, FI-053; general management first, the owner,
// 2026-12-05), its own read, failing alone: the firm's path for the money a court releases (who configures the books
// changes it); the fee terms in force, for every case or by the firm's area and kind of case, and by a module only where
// the firm has it (who decides for the firm confirms them, the ones they replace archived). The screen of the terms by
// area and kind of case waits for the owner's canvas (FI-A01): this is its simple first cut. To who decides, the fee
// terms OneJur read from the firm's contract (FI-042): a line of where the reading stands, "Ler de novo" where it
// helps, and, while a reading is newer than the terms for every case, the panel of the terms opens on the values read,
// each marked until somebody writes over it.
import { DotsThreeVerticalIcon, HandshakeIcon, PlusIcon, XIcon } from "@phosphor-icons/react/ssr";
import {
  financeiroRefusals,
  financeiroWords as t,
  money,
  READING_TONE,
  readingShown,
  readMoneySettings,
  typedFee,
  type FeeTerms,
  type ReadingShown,
} from "../../../../../domains/financeiro/index.ts";
import { RegisterPanel } from "../../../../../domains/financeiro/client.ts";
import { MoneyForm, ReadAgain, type MoneyField } from "../../../../../domains/financeiro/client.dinheiro.ts";
import type { Claims } from "../../../../../infra/db.ts";
import { ActsMenu, ConfirmButton, type ActsWords } from "../../../../../ui/acts-menu.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { StateLine } from "../../../../../ui/state-line.tsx";
import { say } from "../../../../../ui/words.ts";
import { archiveTermsAction, feeTermsAction, moneyPathAction, readFeesAgainAction } from "./dinheiro-actions.ts";

const MENU = <DotsThreeVerticalIcon size={20} aria-hidden />;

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

const pct = (value: number | string | null) => String(value ?? 0).replace(".", ",");

function cutOf(terms: FeeTerms): string {
  const parts = [
    terms.area,
    terms.case_type,
    terms.module_key ? (terms.module ?? t("dinheiro.terms.module")) : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : t("dinheiro.terms.every_case");
}

function termsLine(terms: FeeTerms): string {
  const parts: string[] = [];
  if (Number(terms.entry_cents) > 0) parts.push(t("dinheiro.fees.line_entry", { value: money(terms.entry_cents) }));
  if (Number(terms.installments) > 0) {
    parts.push(
      t("dinheiro.fees.line_installments", { count: terms.installments, value: money(terms.installment_cents) }),
    );
  }
  if (Number(terms.monthly_months) > 0) {
    parts.push(t("dinheiro.fees.line_monthly", { count: terms.monthly_months, value: money(terms.monthly_cents) }));
  }
  if (Number(terms.success_percent) > 0) {
    parts.push(t("dinheiro.fees.line_success", { percent: pct(terms.success_percent) }));
  }
  if (Number(terms.hearing_cents) > 0)
    parts.push(t("dinheiro.fees.line_hearing", { value: money(terms.hearing_cents) }));
  if (Number(terms.appeal_cents) > 0) parts.push(t("dinheiro.fees.line_appeal", { value: money(terms.appeal_cents) }));
  return parts.join(" · ");
}

/** The fields of the terms, opened on the values read from the contract where a reading waits to be checked. */
function termFields(
  areas: { id: string; name: string }[],
  modules: { key: string; name: string }[],
  reading: ReadingShown | null,
): MoneyField[] {
  const read = reading?.kind === "read" ? reading : null;
  const fee = (field: MoneyField): MoneyField =>
    read && read.read.includes(field.name as never)
      ? {
          ...field,
          value: typedFee(field.name, read.fees[field.name as keyof typeof read.fees]),
          readMark: t("dinheiro.reading.mark"),
        }
      : field;
  return [
    {
      name: "area_id",
      label: t("dinheiro.terms.area"),
      kind: "select",
      value: "",
      options: [
        { value: "", label: t("dinheiro.terms.every_area") },
        ...areas.map((a) => ({ value: a.id, label: a.name })),
      ],
    },
    {
      name: "case_type",
      label: t("dinheiro.terms.case_type"),
      hint: t("dinheiro.terms.case_type_hint"),
      kind: "text",
      maxLength: 80,
    },
    ...(modules.length > 0
      ? [
          {
            name: "module_key",
            label: t("dinheiro.terms.module_choose"),
            kind: "select" as const,
            value: "",
            options: [
              { value: "", label: t("dinheiro.terms.no_module") },
              ...modules.map((m) => ({ value: m.key, label: m.name })),
            ],
          },
        ]
      : []),
    fee({ name: "entry_cents", label: t("dinheiro.fees.entry"), kind: "money" }),
    fee({ name: "installments", label: t("dinheiro.fees.installments"), kind: "count" }),
    fee({ name: "installment_cents", label: t("dinheiro.fees.installment"), kind: "money" }),
    fee({ name: "monthly_cents", label: t("dinheiro.fees.monthly"), kind: "money" }),
    fee({ name: "monthly_months", label: t("dinheiro.fees.months"), kind: "count" }),
    fee({ name: "success_percent", label: t("dinheiro.fees.success"), kind: "percent" }),
    fee({ name: "success_min_cents", label: t("dinheiro.fees.success_min"), kind: "money" }),
    fee({ name: "settlement_percent", label: t("dinheiro.fees.settlement"), kind: "percent" }),
    fee({ name: "hearing_cents", label: t("dinheiro.fees.hearing"), kind: "money" }),
    fee({ name: "appeal_cents", label: t("dinheiro.fees.appeal"), kind: "money" }),
    fee({ name: "late_fine_percent", label: t("dinheiro.fees.fine"), kind: "percent" }),
    fee({ name: "late_interest_percent", label: t("dinheiro.fees.interest"), kind: "percent" }),
  ];
}

/** The card: one read of its own; a person who does not read the books gets nothing of it. */
export async function MoneySettingsCard({ claims }: { claims: Claims }) {
  const read = await readMoneySettings(claims).catch(() => null);
  if (!read || !read.viewer.ok) {
    return <CardFailed title={t("dinheiro.settings.title")} what={t("dinheiro.settings.what")} />;
  }
  const s = read.settings;
  if (!s) return null;
  const reading = readingShown(s);
  return (
    <Card id="dinheiro">
      <CardTitle icon={<HandshakeIcon size={22} aria-hidden />} hint={t("dinheiro.settings.hint")}>
        {t("dinheiro.settings.title")}
      </CardTitle>
      <section className="flex flex-col gap-1">
        <h3 className="text-text-primary text-sm font-bold">{t("dinheiro.settings.path")}</h3>
        <div className="text-text-secondary-dark flex flex-wrap items-center gap-2 text-sm">
          {t(`dinheiro.path.${s.path}`)}
          {s.configures ? (
            <ConfirmButton
              variant="text"
              words={actsWords()}
              act={{
                key: "path",
                label: t("dinheiro.settings.change_path"),
                title: t("dinheiro.settings.change_path"),
                line: t("dinheiro.settings.path_line"),
                choose: {
                  label: t("dinheiro.settings.path"),
                  value: s.path,
                  options: [
                    { value: "firm", label: t("dinheiro.path.firm") },
                    { value: "direct", label: t("dinheiro.path.direct") },
                  ],
                },
                run: moneyPathAction,
              }}
            />
          ) : null}
        </div>
      </section>
      <section className="flex flex-col gap-2">
        <h3 className="text-text-primary text-sm font-bold">{t("dinheiro.settings.terms")}</h3>
        {reading ? (
          <div className="flex flex-col gap-1">
            <StateLine
              doing={reading.text}
              tone={READING_TONE[reading.kind]}
              statusBelow
              aside={
                "ask" in reading ? (
                  <ReadAgain
                    act={readFeesAgainAction}
                    words={{
                      label: reading.ask,
                      asking: t("dinheiro.reading.asking"),
                      failed: t("error.failed"),
                      errors: financeiroRefusals(),
                    }}
                  />
                ) : null
              }
            />
            {reading.kind === "read" && reading.note ? (
              <p className="text-text-muted m-0 text-xs">{reading.note}</p>
            ) : null}
          </div>
        ) : null}
        {s.terms.length === 0 ? (
          <p className="text-text-muted text-sm">{t("dinheiro.terms.none")}</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {s.terms.map((terms) => (
              <li
                key={terms.id}
                className="border-grey-100 flex items-start justify-between gap-2 rounded-md border px-3 py-2"
              >
                <span className="flex flex-col gap-0.5">
                  <span className="text-text-primary text-sm font-semibold">{cutOf(terms)}</span>
                  <span className="text-text-secondary-dark text-sm">{termsLine(terms)}</span>
                  {Number(terms.late_fine_percent) > 0 || Number(terms.late_interest_percent) > 0 ? (
                    <span className="text-text-muted text-xs">
                      {t("dinheiro.terms.late", {
                        fine: pct(terms.late_fine_percent),
                        interest: pct(terms.late_interest_percent),
                      })}
                    </span>
                  ) : null}
                </span>
                {s.decides ? (
                  <ActsMenu
                    label={cutOf(terms)}
                    icon={MENU}
                    words={actsWords()}
                    acts={[
                      {
                        key: "archive",
                        label: t("dinheiro.terms.archive"),
                        title: t("dinheiro.terms.archive_title"),
                        line: t("dinheiro.terms.archive_line"),
                        run: archiveTermsAction.bind(null, terms.id),
                      },
                    ]}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        )}
        {s.decides ? (
          <div>
            <RegisterPanel
              label={reading?.kind === "read" ? t("dinheiro.reading.check") : t("dinheiro.terms.add")}
              title={reading?.kind === "read" ? t("dinheiro.reading.check") : t("dinheiro.terms.add")}
              closeLabel={say("drawer.close")}
              closeIcon={<XIcon size={20} aria-hidden />}
              icon={<PlusIcon size={16} aria-hidden />}
              variant={reading?.kind === "read" ? "primary" : "outline"}
              wide
            >
              <MoneyForm
                clearOnDone
                fields={termFields(s.areas, s.modules, reading)}
                words={{
                  submit: t("dinheiro.terms.confirm"),
                  working: t("open.saving"),
                  saved: t("dinheiro.terms.saved"),
                  failed: t("error.failed"),
                  errors: financeiroRefusals(),
                }}
                act={feeTermsAction}
              />
            </RegisterPanel>
          </div>
        ) : (
          <p className="text-text-muted text-xs">{t("dinheiro.terms.who")}</p>
        )}
      </section>
    </Card>
  );
}
