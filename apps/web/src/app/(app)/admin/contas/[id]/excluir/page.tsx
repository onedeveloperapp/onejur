// The deletion of an account at the person's request (parity OP-016; D10), on a page of its own reached from the
// person's menu in the dossier or in the accounts with no firm: what goes with it, why it is refused when it is, the
// e-mail typed again with the reason, and the outcome in place. The provider's subscription is ended by the act itself,
// first, so the operator never does by hand what the act does.
import { CheckCircleIcon, UserCircleIcon } from "@phosphor-icons/react/ssr";
import { notFound } from "next/navigation";
import {
  operatorRefusals,
  operatorWords as t,
  readAccountDeletion,
  type AccountDeletion,
} from "../../../../../../domains/operador/index.ts";
import { currentClaims } from "../../../../../../infra/session.ts";
import { CardFailed } from "../../../../../../ui/card-failed.tsx";
import { PageHeader } from "../../../../../../ui/page-header.tsx";
import { DeletionPanel } from "./deletion-panel.tsx";
import { LOCALE } from "@onejur/content";

export const metadata = { title: t("deletion.title_short") };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const DAY = new Intl.DateTimeFormat(LOCALE, {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});
const day = (value: string) => DAY.format(new Date(value));
const CODES = [
  "reason_invalid",
  "act_self",
  "act_operator",
  "person_not_found",
  "email_mismatch",
  "owner_with_others",
  "provider_refused",
  "subscription_changed",
];

function facts(d: AccountDeletion): string[] {
  return [
    d.name ?? "",
    d.email,
    t("deletion.created", { day: day(d.created_at) }),
    d.last_sign_in_at ? t("deletion.entered", { day: day(d.last_sign_in_at) }) : t("deletion.never"),
  ].filter(Boolean);
}

function goes(d: AccountDeletion): string[] {
  const out: string[] = [];
  if (!d.firm) out.push(t("deletion.no_firm"));
  else if (d.firm.goes) out.push(t("deletion.firm_goes", { firm: d.firm.name }));
  else {
    const others = d.firm.members - 1;
    out.push(
      others === 1
        ? t("deletion.firm_stays_one", { firm: d.firm.name })
        : t("deletion.firm_stays", { firm: d.firm.name, count: others }),
    );
  }
  if (d.subscription) {
    out.push(
      t(d.subscription.provider === "fake" ? "deletion.subscription_fake" : "deletion.subscription", {
        plan: d.subscription.plan_name,
      }),
    );
  }
  if (d.files > 0) out.push(d.files === 1 ? t("deletion.files_one") : t("deletion.files", { count: d.files }));
  if (d.invitations > 0)
    out.push(d.invitations === 1 ? t("deletion.invitations_one") : t("deletion.invitations", { count: d.invitations }));
  return out;
}

function refusal(d: AccountDeletion): string | null {
  switch (d.refusal) {
    case "act_self":
      return t("deletion.refused_self");
    case "act_operator":
      return t("deletion.refused_operator");
    case "owner_with_others":
      return t("deletion.refused_owner", { name: d.name ?? d.email, firm: d.firm?.name ?? "" });
    default:
      return null;
  }
}

export default async function DeleteAccount({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ de?: string }>;
}) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { de } = await searchParams;
  const fromFirm = typeof de === "string" && /^\/admin\/escritorios\/[0-9a-f-]{36}$/u.test(de);
  const fromRequests = de === "/admin/pedidos";
  const back = fromFirm || fromRequests ? de : "/admin/contas";
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readAccountDeletion(claims, id).catch(() => null);
  const d = read?.deletion ?? null;
  const title = d ? t("deletion.title", { name: d.name ?? d.email }) : t("deletion.title_short");
  return (
    <>
      <PageHeader title={title} hint={t("deletion.hint")} />
      {read ? (
        <DeletionPanel
          user={id}
          facts={d ? facts(d) : null}
          goes={d ? goes(d) : []}
          refusal={d ? refusal(d) : null}
          back={back}
          icons={{ gone: <UserCircleIcon size={32} aria-hidden />, done: <CheckCircleIcon size={32} aria-hidden /> }}
          words={{
            person: t("deletion.person"),
            what: t("deletion.what"),
            keeps: t("deletion.keeps"),
            confirm: t("deletion.confirm"),
            email: t("deletion.email"),
            emailHint: d ? t("deletion.email_hint", { email: d.email }) : "",
            reason: t("deletion.reason"),
            reasonHint: t("deletion.reason_hint"),
            submit: t("deletion.submit"),
            deleting: t("deletion.deleting"),
            goneTitle: t("deletion.gone_title"),
            goneLine: t("deletion.gone_line"),
            doneTitle: t("deletion.done_title"),
            doneFirm: {
              deleted: t("deletion.done_deleted"),
              kept: t("deletion.done_kept"),
              none: t("deletion.done_none"),
            },
            // A template the panel fills with the count the deletion answers.
            doneFiles: t("deletion.done_files", { count: "{count}" }),
            doneFilesOne: t("deletion.done_files_one"),
            back: t(
              fromFirm ? "deletion.back_firm" : fromRequests ? "deletion.back_requests" : "deletion.back_accounts",
            ),
            failed: t("error.failed"),
            errors: operatorRefusals(CODES),
          }}
        />
      ) : (
        <CardFailed title={t("deletion.title_short")} what={t("deletion.what_failed")} />
      )}
    </>
  );
}
