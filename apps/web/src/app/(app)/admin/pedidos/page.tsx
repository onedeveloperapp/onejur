// Pedidos, the people who asked for their account to be deleted (parity OP-A18; D10): the open ones by the day they
// must be answered, each with the way to the deletion or an answer of why not; then the last answered.
import { UserMinusIcon } from "@phosphor-icons/react/ssr";
import type { ReactNode } from "react";
import {
  operatorRefusals,
  operatorWords as t,
  readDataRequests,
  type DataRequestRow,
  type DataRequestUrgency,
} from "../../../../domains/operador/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { ConfirmButton } from "../../../../ui/acts-menu.tsx";
import { ButtonLink } from "../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { declineDeletionAction } from "./actions.ts";
import { LOCALE } from "@onejur/content";

export const metadata = { title: t("requests.title") };

const DAY = new Intl.DateTimeFormat(LOCALE, { timeZone: "America/Sao_Paulo", dateStyle: "short" });

function Row({
  title,
  chip,
  lines,
  children,
}: {
  title: string;
  chip?: ReactNode;
  lines: string[];
  children?: ReactNode;
}) {
  return (
    <li className="border-grey-100 flex flex-col gap-2 border-t py-4 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-text-primary font-semibold">{title}</span>
        {chip}
      </div>
      {lines.map((line) => (
        <p key={line} className="text-text-muted text-sm break-words whitespace-pre-line">
          {line}
        </p>
      ))}
      {children}
    </li>
  );
}

function Open({ one }: { one: DataRequestRow & { urgency: DataRequestUrgency } }) {
  const name = one.name ?? one.email ?? t("requests.gone");
  const firm = one.firm_name
    ? one.goes
      ? t("requests.firm_goes", { firm: one.firm_name })
      : one.firm_name
    : t("requests.no_firm");
  const facts = [one.name ? one.email : null, firm, t("requests.asked", { day: DAY.format(one.asked_at) })];
  return (
    <Row
      title={name}
      chip={
        <>
          <Chip>{t("requests.until", { day: DAY.format(one.due_at) })}</Chip>
          {one.urgency ? (
            <Chip tone={one.urgency === "late" ? "error" : "warning"}>{t(`requests.${one.urgency}`)}</Chip>
          ) : null}
        </>
      }
      lines={[facts.filter(Boolean).join(" · "), ...(one.note ? [t("requests.note", { note: one.note })] : [])]}
    >
      {one.user_id ? (
        <div className="flex flex-wrap items-center gap-3">
          <ButtonLink href={`/admin/contas/${one.user_id}/excluir?de=/admin/pedidos`} variant="outline" size="sm">
            {t("requests.delete")}
          </ButtonLink>
          <ConfirmButton
            variant="text"
            act={{
              key: `decline-${one.id}`,
              label: t("requests.decline"),
              title: t("requests.decline_title", { name }),
              line: t("requests.decline_line"),
              confirm: t("requests.decline_send"),
              note: { label: t("requests.decline_label"), minLength: 8, maxLength: 600 },
              run: declineDeletionAction.bind(null, one.id),
            }}
            words={{
              back: t("requests.back"),
              confirm: t("requests.decline_send"),
              save: t("requests.save"),
              working: t("requests.working"),
              failed: t("error.failed"),
              errors: operatorRefusals(["answer_invalid", "request_closed"]),
            }}
          />
        </div>
      ) : null}
    </Row>
  );
}

function Closed({ one }: { one: DataRequestRow }) {
  return (
    <Row
      title={one.name ?? one.email ?? t("requests.gone")}
      chip={<Chip>{t(one.state === "done" ? "requests.state.done" : "requests.state.declined")}</Chip>}
      lines={[
        [
          t("requests.asked", { day: DAY.format(one.asked_at) }),
          one.closed_at ? t("requests.closed_at", { day: DAY.format(one.closed_at) }) : null,
        ]
          .filter(Boolean)
          .join(" · "),
        ...(one.answer ? [t("requests.answer", { answer: one.answer })] : []),
      ]}
    />
  );
}

export default async function RequestsPage() {
  const claims = await currentClaims();
  const read = claims ? await readDataRequests(claims).catch(() => null) : null;
  const header = <PageHeader title={t("requests.title")} hint={t("requests.hint")} />;
  if (!read) {
    return (
      <>
        {header}
        <CardFailed title={t("requests.title")} what={t("requests.what")} />
      </>
    );
  }
  const open = read.requests.filter((one) => one.state === "open");
  const closed = read.requests.filter((one) => one.state !== "open");
  return (
    <>
      {header}
      <Card>
        <CardTitle>{t("requests.open")}</CardTitle>
        {open.length === 0 ? (
          <EmptyState
            icon={<UserMinusIcon size={32} aria-hidden />}
            title={t("requests.empty")}
            line={t("requests.empty_line")}
          />
        ) : (
          <ul className="flex flex-col">
            {open.map((one) => (
              <Open key={one.id} one={one} />
            ))}
          </ul>
        )}
      </Card>
      {closed.length ? (
        <Card>
          <CardTitle>{t("requests.closed")}</CardTitle>
          <ul className="flex flex-col">
            {closed.map((one) => (
              <Closed key={one.id} one={one} />
            ))}
          </ul>
        </Card>
      ) : null}
    </>
  );
}
