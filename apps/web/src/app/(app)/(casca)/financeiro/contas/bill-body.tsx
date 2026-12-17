// One bill (FI-026 to FI-028, FI-036): its page and its panel over the bills show this body, which reads the bill when
// it opens (never by a server action): what it is and where it stands, its document, its payments with their fine and
// interest (split by a person, or by the case's contract and said as OneJur's), its reminders step by step, a bill of
// marketing's channel (MK-038), and the act the address names (acao: pagar, multa, renegociar, lembrete, editar,
// canal), or the acts it allows. Who does not enter in the books reads it and acts on nothing. The review of
// 2026-12-17 (financeiro-11, -12, -16, -17): its title is the bill's name and value, in the page's head or the panel's;
// "Registrar pagamento" (or "recebimento") is its one filled button, "Editar" sits at the top, and the rare acts with
// "Cancelar a conta" and "Dar baixa" go in its "⋯"; the receipt of a bill received is issued and seen here; a payment
// OneJur read in the statement is undone here; whom a reminder goes to is searched in the request, never the address.
import { DotsThreeVerticalIcon, XIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  billDay,
  billMoney,
  billStanding,
  configuresBooks,
  financeiroRefusals,
  financeiroWords as t,
  newBillWords,
  operatesBooks,
  payWords,
  readBill,
  reminderWords,
  renegotiateWords,
  splitWords,
  stepsWords,
  booksDocumentWords,
} from "../../../../../domains/financeiro/index.ts";
import {
  NewBillForm,
  PayForm,
  ReminderForm,
  RenegotiateForm,
  SplitForm,
} from "../../../../../domains/financeiro/client.contas.ts";
import { CostChannelChoice } from "../../../../../domains/marketing/client.ts";
import {
  billChannelLine,
  billCost,
  costChannelNames,
  costChoice,
  costChoiceWords,
  marketingWords,
  readBillChannels,
} from "../../../../../domains/marketing/index.ts";
import { currentClaims } from "../../../../../infra/session.ts";
import { ActsMenu, ConfirmButton, type ActsWords, type MenuAct, type MenuLink } from "../../../../../ui/acts-menu.tsx";
import { ButtonLink } from "../../../../../ui/button.tsx";
import { Card } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { cn } from "../../../../../ui/cn.ts";
import { Drawer } from "../../../../../ui/drawer.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { say } from "../../../../../ui/words.ts";
import { undoLineAction } from "../conciliacao/actions.ts";
import {
  billReminderAction,
  closeBillAction,
  findReminderPeopleAction,
  issueReceiptAction,
  finishBooksFileAction,
  payBillAction,
  readBillDocumentAction,
  renegotiateBillAction,
  saveBillAction,
  setBillChannelAction,
  splitPaymentAction,
  startBooksFileAction,
} from "./actions.ts";

const ACTS = ["pagar", "multa", "renegociar", "lembrete", "editar", "canal"] as const;
type Act = (typeof ACTS)[number];

const todayInBrasilia = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());

const MENU = <DotsThreeVerticalIcon size={20} aria-hidden />;

function actsWords(): ActsWords {
  return {
    back: t("contas.act.back"),
    confirm: t("contas.act.confirm"),
    save: t("contas.act.confirm"),
    working: t("contas.new.saving"),
    failed: t("error.failed"),
    errors: financeiroRefusals(),
  };
}

/** The bill in its frame: the page's head and card, or the side panel over the bills, each titled by the bill. */
function Framed({ frame, title, children }: { frame: "page" | "panel"; title: string; children: ReactNode }) {
  if (frame === "panel") {
    return (
      <Drawer title={title} closeLabel={say("drawer.close")} closeIcon={<XIcon size={20} aria-hidden />} wide>
        {children}
      </Drawer>
    );
  }
  return (
    <>
      <PageHeader title={title} />
      <Card>{children}</Card>
    </>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-text-muted text-xs font-semibold">{label}</dt>
      <dd className="text-text-primary m-0 text-sm">{children}</dd>
    </div>
  );
}

export async function BillBody({ id, act, frame }: { id: string; act: string; frame: "page" | "panel" }) {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readBill(claims, id).catch(() => null);
  if (!read || !read.viewer.ok) {
    return (
      <Framed frame={frame} title={t("contas.bill.title")}>
        <CardFailed what={t("contas.bill.what")} className="border-0 p-0" />
      </Framed>
    );
  }
  const { bill, registers } = read;
  if (!bill || !registers) {
    return (
      <Framed frame={frame} title={t("contas.bill.title")}>
        <p className="text-text-muted text-sm">{t("error.not_found")}</p>
      </Framed>
    );
  }
  const operates = operatesBooks(read.viewer.books) && read.viewer.books_open === true;
  const today = todayInBrasilia();
  // A bill of marketing's channel, read apart: a failure leaves the bill as it was.
  const channel =
    bill.direction === "pay"
      ? ((await readBillChannels(claims, [bill.id]).catch(() => null))?.channels ?? []).find((c) => c.bill === bill.id)
      : undefined;
  const channelLine = channel ? billChannelLine(channel, true) : null;
  const chosen = operates && (ACTS as readonly string[]).includes(act) ? (act as Act) : null;
  const open = bill.status === "open";
  const standing = billStanding(bill, today);
  const base = `/financeiro/contas/${bill.id}`;
  const unsplit = bill.payments.find((p) => !p.undone && p.extra_cents > 0 && !p.split_by);
  const kinds = bill.direction === "pay" ? ["expense", "partner_out"] : ["income", "partner_in"];
  const categories = registers.categories.filter((c) => !c.archived && kinds.includes(c.kind));
  const steps =
    bill.reminder !== null
      ? stepsWords(
          {
            direction: bill.direction,
            status: bill.status,
            due_on: bill.due_on,
            rest: bill.rest_cents,
            off: bill.remind_off_reason !== null,
          },
          bill.reminder.steps,
          today,
          bill.reminder.on,
          bill.reminder.client !== null,
        )
      : [];
  const name = bill.counterparty ?? bill.description ?? bill.category_name ?? t("contas.no_name");
  const title = t("contas.bill.heading", { name, amount: billMoney(bill.cents) });
  const links: { act: Act; label: string; when: boolean }[] = [
    { act: "pagar", label: t(bill.direction === "pay" ? "contas.act.pay" : "contas.act.receive"), when: open },
    { act: "lembrete", label: t("contas.act.reminder"), when: open && bill.direction === "receive" },
    { act: "renegociar", label: t("contas.act.renegotiate"), when: open },
    { act: "multa", label: t("contas.act.split"), when: Boolean(unsplit) },
    { act: "editar", label: t("contas.act.edit"), when: bill.editable },
    { act: "canal", label: marketingWords("bill.channel_act"), when: channel !== undefined },
  ];
  // The rare acts, in the "⋯": a reminder, a renegotiation, the fine split, the channel, and closing the bill.
  const menu: (MenuAct | MenuLink)[] = operates
    ? [
        ...links
          .filter((l) => l.when && l.act !== "pagar" && l.act !== "editar")
          .map((l) => ({ key: l.act, label: l.label, href: `${base}?acao=${l.act}` })),
        ...(open
          ? [
              {
                key: "cancel",
                label: t("contas.act.cancel"),
                title: t("contas.act.cancel_title"),
                line: t("contas.act.cancel_line"),
                note: { label: t("contas.act.reason"), minLength: 3, maxLength: 300 },
                run: closeBillAction.bind(null, bill.id, "cancel"),
              },
            ]
          : []),
        ...(open && bill.direction === "receive" && configuresBooks(read.viewer.books)
          ? [
              {
                key: "write_off",
                label: t("contas.act.write_off"),
                title: t("contas.act.write_off_title"),
                line: t("contas.act.write_off_line"),
                note: { label: t("contas.act.reason"), minLength: 3, maxLength: 300 },
                run: closeBillAction.bind(null, bill.id, "write_off"),
              },
            ]
          : []),
      ]
    : [];
  const receipt = bill.receipt;
  return (
    <Framed frame={frame} title={title}>
      <div className="flex flex-col gap-5">
        <div className="flex items-start gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <p className="text-text-muted flex items-center gap-1.5 text-sm">
              {standing.late ? <span aria-hidden className="bg-error size-2 rounded-full" /> : null}
              {standing.text}
            </p>
            <span className="flex flex-wrap gap-1.5 empty:hidden">
              {bill.series_id ? <Chip tone="primary">{t("contas.by_one")}</Chip> : null}
              {bill.series_total && bill.series_total > 1 ? (
                <Chip>{t("contas.installment", { index: bill.series_index ?? 1, total: bill.series_total })}</Chip>
              ) : null}
              {bill.closed_reason ? <Chip>{bill.closed_reason}</Chip> : null}
            </span>
          </div>
          {operates && bill.editable && chosen !== "editar" ? (
            <ButtonLink href={`${base}?acao=editar`} variant="text" size="sm" replace>
              {t("contas.act.edit")}
            </ButtonLink>
          ) : null}
          <ActsMenu label={t("contas.bill.acts", { name })} icon={MENU} acts={menu} words={actsWords()} />
        </div>
        <dl className="grid gap-3 sm:grid-cols-3">
          <Fact label={t("contas.bill.value")}>{billMoney(bill.cents)}</Fact>
          <Fact label={t("contas.bill.rest")}>{billMoney(bill.rest_cents)}</Fact>
          <Fact label={t("contas.bill.due")}>{billDay(bill.due_on)}</Fact>
          <Fact label={t("contas.bill.competence")}>{billDay(bill.competence_on).slice(3)}</Fact>
          {bill.category_name ? <Fact label={t("contas.bill.category")}>{bill.category_name}</Fact> : null}
          {bill.case_number ? (
            <Fact label={t("contas.bill.case")}>
              <Link href={`/casos/${bill.case_id}`}>{t("contas.case", { number: bill.case_number })}</Link>
            </Fact>
          ) : null}
          {bill.description && bill.counterparty ? (
            <Fact label={t("contas.bill.description")}>{bill.description}</Fact>
          ) : null}
          {bill.typed_line ? (
            <Fact label={t("contas.bill.line")}>
              <span className="[overflow-wrap:anywhere] tabular-nums">{bill.typed_line}</span>
            </Fact>
          ) : null}
          {channelLine ? (
            <Fact label={marketingWords("bill.channel_title")}>
              <span className="flex items-center gap-1.5">
                <span
                  aria-hidden
                  className={cn(
                    "size-2 shrink-0 rounded-full",
                    channelLine.waiting ? "bg-warning" : channel?.channel ? "bg-success" : "bg-primary",
                  )}
                />
                {channelLine.text}
              </span>
            </Fact>
          ) : null}
          {bill.file_id ? (
            <Fact label={t("contas.bill.document")}>
              <a href={`/api/arquivos/${bill.file_id}`} target="_blank" rel="noreferrer">
                {t("contas.act.document")}
              </a>
            </Fact>
          ) : null}
        </dl>
        {bill.payments.length > 0 ? (
          <section className="flex flex-col gap-2">
            <h3 className="text-text-primary text-sm font-bold">{t("contas.bill.payments")}</h3>
            <ul className="flex flex-col gap-1.5 text-sm">
              {bill.payments.map((p) => (
                <li key={p.id} className={cn("text-text-secondary-dark", p.undone ? "line-through opacity-60" : null)}>
                  {[
                    t("contas.bill.payment_line", {
                      day: billDay(p.paid_on),
                      amount: billMoney(p.base_cents + p.extra_cents),
                    }),
                    p.account,
                    p.discount_cents > 0
                      ? t("contas.bill.payment_discount", { amount: billMoney(p.discount_cents) })
                      : null,
                    p.fine_cents + p.interest_cents > 0
                      ? t(p.split_by === "contract" ? "contas.late_by_contract" : "contas.late_charges", {
                          fine: billMoney(p.fine_cents),
                          interest: billMoney(p.interest_cents),
                        })
                      : p.extra_cents > 0
                        ? t("contas.late_unsplit", { amount: billMoney(p.extra_cents) })
                        : null,
                    p.by_one ? t("contas.bill.payment_by_one") : null,
                    p.undone ? t("contas.bill.payment_undone") : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  {operates && p.by_one && p.line && !p.undone ? (
                    <ConfirmButton
                      variant="text"
                      className="ml-1"
                      words={actsWords()}
                      act={{
                        key: `undo-${p.id}`,
                        label: t("entries.act_undo_one"),
                        title: t("extrato.undo_title"),
                        line: t("extrato.undo_line_one"),
                        confirm: t("extrato.undo"),
                        run: undoLineAction.bind(null, p.line),
                      }}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {bill.reminder ? (
          <section className="flex flex-col gap-2">
            <h3 className="text-text-primary text-sm font-bold">{t("contas.bill.reminder")}</h3>
            <p className="text-text-secondary-dark text-sm">
              {!bill.reminder.on
                ? t("contas.reminders.line_off")
                : bill.remind_off_reason
                  ? t("contas.line.off", { reason: bill.remind_off_reason })
                  : bill.reminder.client
                    ? t(bill.reminder.client.chosen ? "contas.bill.reminds" : "contas.bill.reminds_case", {
                        name: bill.reminder.client.name,
                      })
                    : t("contas.bill.reminds_nobody")}
            </p>
            {bill.reminder.client && !bill.reminder.client.phone ? (
              <p className="text-text-primary text-sm">
                {t("contas.bill.no_phone", { name: bill.reminder.client.name })}
              </p>
            ) : null}
            {bill.reminder.on && !bill.reminder.way_to_pay ? (
              <p className="text-text-primary text-sm">{t("contas.reminders.line_no_way")}</p>
            ) : null}
            {bill.reminder.on ? (
              <ul className="flex flex-col gap-1">
                {steps.map((s) => (
                  <li key={s.step} className="flex items-center gap-2 text-sm">
                    <span
                      aria-hidden
                      className={cn(
                        "size-2 shrink-0 rounded-full",
                        s.tone === "success"
                          ? "bg-success"
                          : s.tone === "warning"
                            ? "bg-warning"
                            : s.tone === "primary"
                              ? "bg-primary"
                              : "bg-grey-500",
                      )}
                    />
                    <span className="text-text-primary font-semibold">{s.label}</span>
                    <span className="text-text-secondary-dark">{s.state}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ) : null}
        {receipt && receipt.status !== "void" ? (
          <section className="flex flex-col gap-2">
            <h3 className="text-text-primary text-sm font-bold">{t("contas.receipt.title")}</h3>
            {receipt.status === "issued" && receipt.code ? (
              <Link href={`/verificar/${receipt.code}`} className="text-sm font-semibold">
                {t("dinheiro.paper.see_receipt")}
              </Link>
            ) : receipt.status === "owed" && receipt.requested ? (
              <p className="text-text-secondary-dark text-sm">{t("contas.receipt.issuing")}</p>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-text-secondary-dark text-sm">
                  {t(receipt.status === "failed" ? "contas.receipt.failed" : "contas.receipt.held")}
                </p>
                {operates ? (
                  <ConfirmButton
                    words={actsWords()}
                    act={{
                      key: "receipt",
                      label: t(receipt.status === "failed" ? "contas.receipt.issue_again" : "contas.receipt.issue"),
                      title: t("contas.receipt.issue_title"),
                      line: t("contas.receipt.issue_line"),
                      confirm: t("contas.receipt.issue"),
                      run: issueReceiptAction.bind(null, receipt.id),
                    }}
                  />
                ) : null}
              </div>
            )}
          </section>
        ) : null}
        {chosen === null && operates && open ? (
          <div className="flex flex-wrap gap-2">
            <ButtonLink href={`${base}?acao=pagar`} size="sm" replace>
              {t(bill.direction === "pay" ? "contas.act.pay" : "contas.act.receive")}
            </ButtonLink>
          </div>
        ) : null}
        {chosen ? (
          <section className="border-grey-100 flex flex-col gap-3 border-t pt-4">
            <h3 className="text-text-primary text-base font-bold">{links.find((l) => l.act === chosen)?.label}</h3>
            {chosen === "pagar" && open ? (
              <PayForm
                bill={{ rest_cents: bill.rest_cents, has_category: bill.category_id !== null }}
                today={today}
                accounts={registers.accounts.filter((a) => !a.archived).map((a) => ({ id: a.id, name: a.name }))}
                categories={categories.map((c) => ({ id: c.id, name: c.name }))}
                contract={Boolean(bill.terms && (bill.terms.fine_percent > 0 || bill.terms.interest_percent > 0))}
                words={payWords()}
                run={payBillAction.bind(null, bill.id)}
              />
            ) : null}
            {chosen === "multa" && unsplit ? (
              <SplitForm
                payment={{ extra_cents: unsplit.extra_cents }}
                words={splitWords()}
                run={splitPaymentAction.bind(null, unsplit.id)}
              />
            ) : null}
            {chosen === "renegociar" && open ? (
              <RenegotiateForm
                bill={{ rest_cents: bill.rest_cents }}
                today={today}
                words={renegotiateWords()}
                run={renegotiateBillAction.bind(null, bill.id)}
              />
            ) : null}
            {chosen === "lembrete" && open && bill.reminder ? (
              <>
                <ReminderForm
                  reminder={{
                    personId: bill.person_id,
                    proposal: bill.reminder.proposal,
                    payLink: bill.pay_link,
                    off: bill.remind_off_reason !== null,
                  }}
                  choices={bill.reminder.case_people}
                  words={reminderWords()}
                  run={billReminderAction.bind(null, bill.id)}
                  find={findReminderPeopleAction}
                />
              </>
            ) : null}
            {chosen === "canal" && channel ? (
              <>
                <p className="text-text-secondary-dark m-0 text-sm">{marketingWords("bill.channel_panel_line")}</p>
                <CostChannelChoice
                  item={costChoice(billCost(channel, bill))}
                  names={costChannelNames()}
                  may={operates}
                  set={setBillChannelAction}
                  words={costChoiceWords()}
                />
                <p className="text-text-muted m-0 text-xs">{marketingWords("bill.channel_also")}</p>
              </>
            ) : null}
            {chosen === "editar" && bill.editable ? (
              <NewBillForm
                preset={bill.direction}
                today={today}
                initial={{
                  id: bill.id,
                  direction: bill.direction,
                  counterparty: bill.counterparty,
                  description: bill.description,
                  cents: bill.cents,
                  due_on: bill.due_on,
                  competence_on: bill.competence_on,
                  category_id: bill.category_id,
                  cost_center_id: bill.cost_center_id,
                  typed_line: bill.typed_line,
                  barcode: bill.barcode,
                }}
                choices={{
                  categories: registers.categories
                    .filter((c) => !c.archived)
                    .map((c) => ({ id: c.id, kind: c.kind, name: c.name })),
                  centers: registers.centers.filter((c) => !c.archived).map((c) => ({ id: c.id, name: c.name })),
                }}
                words={{ ...newBillWords(), document: booksDocumentWords() }}
                actions={{
                  read: {
                    pay: {
                      start: startBooksFileAction,
                      finish: finishBooksFileAction,
                      request: readBillDocumentAction.bind(null, "pay"),
                    },
                    receive: {
                      start: startBooksFileAction,
                      finish: finishBooksFileAction,
                      request: readBillDocumentAction.bind(null, "receive"),
                    },
                  },
                  save: saveBillAction,
                }}
              />
            ) : null}
          </section>
        ) : null}
      </div>
    </Framed>
  );
}
