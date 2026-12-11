// Termos, the operator's console of the legal texts (parity OP-024, OP-049; D9): each one with the version in force and
// how many people accepted it, the versions before it, and the act to publish the next. No text is written by the
// code: until the company publishes one, its page says so and nobody is asked to accept it.
import { ScrollIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  operatorRefusals,
  operatorWords as t,
  readConsentTerms,
  type ConsentTermRow,
} from "../../../../domains/operador/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { ButtonLink } from "../../../../ui/button.tsx";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import { TermForm } from "./term-form.tsx";
import { LOCALE } from "@onejur/content";

export const metadata = { title: t("terms.title") };

const DAY = new Intl.DateTimeFormat(LOCALE, { timeZone: "America/Sao_Paulo", dateStyle: "short" });

function accepted(count: number): string {
  if (count === 0) return t("terms.accepted_none");
  return count === 1 ? t("terms.accepted_one") : t("terms.accepted", { count });
}

function line(row: ConsentTermRow): string {
  const day = row.published_at ? DAY.format(row.published_at) : "";
  const by = row.published_by_name
    ? t("terms.published_by", { day, name: row.published_by_name })
    : t("terms.published", { day });
  return row.asked ? `${by} · ${accepted(row.accepted)}` : by;
}

function Kind({ rows, writing }: { rows: readonly ConsentTermRow[]; writing: boolean }) {
  const first = rows[0];
  if (!first) return null;
  const inForce = rows.find((row) => row.id && !row.retired_at) ?? null;
  const before = rows.filter((row) => row.id && row.retired_at);
  return (
    <Card id={first.key}>
      <CardTitle
        icon={<ScrollIcon size={22} aria-hidden />}
        aside={
          <Chip tone={inForce ? "success" : "warning"}>
            {inForce ? t("terms.in_force", { version: inForce.version ?? 1 }) : t("terms.unpublished")}
          </Chip>
        }
      >
        {first.name}
      </CardTitle>
      <p className="text-text-muted text-sm">
        {inForce ? line(inForce) : first.asked ? t("terms.unpublished_asked") : t("terms.unpublished_line")}
      </p>
      {writing ? (
        <TermForm
          termKey={first.key}
          title={inForce?.title ?? first.name}
          body={inForce?.body ?? ""}
          words={{
            title: t("terms.field_title"),
            body: t("terms.field_body"),
            bodyHint: t("terms.field_body_hint"),
            check: t("terms.check"),
            consequence: first.asked ? t("terms.consequence_asked") : t("terms.consequence"),
            back: t("terms.back"),
            publish: t("terms.publish"),
            publishing: t("terms.publishing"),
            published: t("terms.published_done", { version: "{version}" }),
            failed: t("error.failed"),
            errors: operatorRefusals(["term_title_invalid", "term_body_invalid", "term_unchanged", "kind_not_found"]),
          }}
        />
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <ButtonLink href={`/admin/termos?texto=${first.key}#${first.key}`} variant="outline">
            {inForce ? t("terms.write_next") : t("terms.write_first")}
          </ButtonLink>
          {inForce ? (
            <a href={`/legal/${first.key}`} target="_blank" rel="noreferrer" className="text-sm font-semibold">
              {t("terms.read")}
            </a>
          ) : null}
        </div>
      )}
      {before.length > 0 ? (
        <details>
          <summary className="text-text-secondary-dark cursor-pointer text-sm font-semibold">
            {t("terms.before")}
          </summary>
          <ul className="mt-2 flex flex-col gap-1">
            {before.map((row) => (
              <li key={row.id} className="text-text-muted text-sm">
                {t("terms.version", { version: row.version ?? 1 })} · {line(row)}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </Card>
  );
}

export default async function TermsPage({ searchParams }: { searchParams: Promise<{ texto?: string }> }) {
  const claims = await currentClaims();
  const read = claims ? await readConsentTerms(claims).catch(() => null) : null;
  const header = <PageHeader title={t("terms.title")} hint={t("terms.hint")} />;
  if (!read) {
    return (
      <>
        {header}
        <CardFailed title={t("terms.title")} what={t("terms.what")} />
      </>
    );
  }
  const { texto } = await searchParams;
  const kinds = [...new Set(read.terms.map((row) => row.key))];
  return (
    <>
      {header}
      {texto ? (
        <Link href="/admin/termos" className="text-primary text-sm font-semibold">
          {t("terms.all")}
        </Link>
      ) : null}
      {kinds.map((key) => (
        <Kind key={key} rows={read.terms.filter((row) => row.key === key)} writing={texto === key} />
      ))}
    </>
  );
}
