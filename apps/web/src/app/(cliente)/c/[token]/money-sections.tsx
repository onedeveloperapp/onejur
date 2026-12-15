// "Valores do seu processo" and "Recibos" on the client's link (FI-064; docs/PLANO.md 4.4: each section answers its own
// ok), in the firm's brand alone: the client's part of each release and that of a minor they answer for, what the firm
// kept by the contract and when it comes; the account they receive in, always in their own CPF, asked once money is
// expected; their confirmation; and the receipts and statements of account to download. Hidden while the firm's books
// are closed.
import {
  financeiroRefusals,
  financeiroWords as t,
  money,
  type LinkMoney,
} from "../../../../domains/financeiro/index.ts";
import { LinkConfirm, MoneyForm } from "../../../../domains/financeiro/client.dinheiro.ts";
import { Section } from "../../frame.tsx";
import { bankAccountAction, confirmShareAction, pixAccountAction } from "./money-actions.ts";

const DAY = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC" });
const dayOf = (iso: string) => DAY.format(new Date(`${String(iso).slice(0, 10)}T00:00:00Z`));

function formWords(submit: string) {
  return {
    submit,
    working: t("dinheiro.link.working"),
    saved: t("dinheiro.link.account_saved"),
    failed: t("dinheiro.link.failed"),
    errors: financeiroRefusals(),
  };
}

function shareLine(s: LinkMoney["shares"][number]): string {
  if (s.status === "paid") return t("dinheiro.link.paid", { day: s.paid_on ? dayOf(s.paid_on) : "" });
  if (s.status === "direct") return t("dinheiro.link.direct");
  if (s.status === "owed")
    return s.due_on ? t("dinheiro.link.owed", { day: dayOf(s.due_on) }) : t("dinheiro.link.owed_soon");
  if (s.status === "minor") return t("dinheiro.link.minor");
  return t("dinheiro.link.held");
}

export function MoneySections({
  token,
  money: m,
  accent,
}: {
  token: string;
  money: LinkMoney | null | undefined;
  accent: string;
}) {
  if (!m) return null;
  const asks = (m.expected || m.shares.length > 0) && !m.account;
  return (
    <>
      {m.shares.length > 0 || m.expected ? (
        <Section title={t("dinheiro.link.title")} accent={asks ? accent : undefined}>
          {m.shares.length === 0 ? (
            <p className="text-text-secondary-dark m-0 text-sm">{t("dinheiro.link.expected")}</p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {m.shares.map((s) => (
                <li key={s.id} className="flex flex-col gap-1">
                  <span className="text-text-primary text-base font-bold">
                    {s.minor && s.name ? t("dinheiro.link.minor_part", { name: s.name }) : t("dinheiro.link.your_part")}
                    {": "}
                    {money(s.gross_cents)}
                  </span>
                  {Number(s.fees_cents) + Number(s.costs_cents) > 0 ? (
                    <span className="text-text-secondary-dark text-sm">
                      {t("dinheiro.link.kept", { value: money(Number(s.fees_cents) + Number(s.costs_cents)) })}
                    </span>
                  ) : null}
                  {Number(s.held_cents) > 0 && s.status !== "minor" ? (
                    <span className="text-text-secondary-dark text-sm">
                      {t("dinheiro.link.held_value", { value: money(s.held_cents) })}
                    </span>
                  ) : null}
                  <span className="text-text-primary text-sm">
                    {t("dinheiro.link.to_you", { value: money(s.payable_cents) })} · {shareLine(s)}
                  </span>
                  {(s.status === "paid" || s.status === "direct") && !s.confirmed_at ? (
                    <LinkConfirm
                      act={confirmShareAction.bind(null, token, s.id)}
                      words={{
                        confirm: t("dinheiro.link.confirm"),
                        working: t("dinheiro.link.working"),
                        done: t("dinheiro.link.confirmed"),
                        failed: t("dinheiro.link.failed"),
                      }}
                    />
                  ) : s.confirmed_at ? (
                    <span className="text-text-muted text-sm">{t("dinheiro.link.confirmed")}</span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          {m.account ? (
            <p className="text-text-secondary-dark m-0 text-sm">
              {m.account.kind === "pix"
                ? t("dinheiro.link.account_pix", { ends: m.account.ends })
                : t("dinheiro.link.account_bank", { ends: m.account.ends })}
            </p>
          ) : null}
          {m.expected || m.shares.length > 0 ? (
            <details open={asks}>
              <summary className="text-text-primary cursor-pointer text-sm font-semibold">
                {m.account ? t("dinheiro.link.account_change") : t("dinheiro.link.account_ask")}
              </summary>
              <div className="flex flex-col gap-4 pt-2">
                <p className="text-text-secondary-dark m-0 text-sm">{t("dinheiro.link.account_own")}</p>
                <MoneyForm
                  fields={[
                    { name: "pix_key", label: t("dinheiro.link.pix_key"), kind: "text", required: true, maxLength: 20 },
                  ]}
                  words={formWords(t("dinheiro.link.pix_save"))}
                  act={pixAccountAction.bind(null, token)}
                />
                <MoneyForm
                  fields={[
                    { name: "bank", label: t("dinheiro.link.bank"), kind: "text", required: true, maxLength: 80 },
                    { name: "agency", label: t("dinheiro.link.agency"), kind: "text", required: true, maxLength: 12 },
                    { name: "account", label: t("dinheiro.link.account"), kind: "text", required: true, maxLength: 20 },
                    {
                      name: "own",
                      label: t("dinheiro.link.own"),
                      kind: "select",
                      required: true,
                      value: "",
                      options: [
                        { value: "", label: t("dinheiro.link.own_choose") },
                        { value: "sim", label: t("dinheiro.link.own_yes") },
                      ],
                    },
                  ]}
                  words={formWords(t("dinheiro.link.bank_save"))}
                  act={bankAccountAction.bind(null, token)}
                />
              </div>
            </details>
          ) : null}
          <p className="text-text-muted m-0 text-sm">{t("dinheiro.link.never_pay")}</p>
        </Section>
      ) : null}
      {m.papers.length > 0 ? (
        <Section title={t("dinheiro.link.papers")}>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {m.papers.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-2 text-sm">
                <a href={`/c/${token}/papel/${p.id}`} className="font-semibold" rel="noreferrer">
                  {t(p.kind === "recibo" ? "dinheiro.link.receipt" : "dinheiro.link.statement")}
                </a>
                <span className="text-text-muted">
                  {money(p.cents)} · {dayOf(p.paid_on)}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
    </>
  );
}
