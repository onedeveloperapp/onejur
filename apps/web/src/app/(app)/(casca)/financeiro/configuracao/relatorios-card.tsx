// The accountant, in the books' settings (FI-075): who configures the books registers the firm's accountant (the name,
// the e-mail, the accounting office and the CRC), to whom alone the package of a month goes by e-mail; with none, the
// package is only downloaded. Reads its own part and fails on its own. The card says who it is; who configures the
// books writes it in a side panel, and takes it away after saying what stops (the review of 2026-12-17, financeiro-13
// and -15).
import { CalculatorIcon, XIcon } from "@phosphor-icons/react/ssr";
import { RegisterPanel } from "../../../../../domains/financeiro/client.ts";
import { AccountantForm } from "../../../../../domains/financeiro/client.relatorios.ts";
import {
  configuresBooks,
  financeiroRefusals,
  financeiroWords as t,
  readAccountant,
} from "../../../../../domains/financeiro/index.ts";
import { currentClaims } from "../../../../../infra/session.ts";
import { ConfirmButton } from "../../../../../ui/acts-menu.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { say } from "../../../../../ui/words.ts";
import { removeAccountantAction, saveAccountantAction } from "../relatorios/actions.ts";

export async function RelatoriosCard() {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readAccountant(claims).catch(() => null);
  if (!read || !read.viewer.ok) return <CardFailed title={t("rel.accountant.title")} what={t("rel.accountant.what")} />;
  const accountant = read.accountant;
  return (
    <Card>
      <CardTitle icon={<CalculatorIcon size={22} aria-hidden />} hint={t("rel.accountant.hint")}>
        {t("rel.accountant.title")}
      </CardTitle>
      {accountant ? (
        <p className="text-text-primary text-sm">
          {[accountant.name, accountant.email, accountant.office, accountant.crc].filter(Boolean).join(" · ")}
        </p>
      ) : (
        <p className="text-text-secondary-dark text-sm">{t("rel.accountant.none")}</p>
      )}
      {configuresBooks(read.viewer.books) ? (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <RegisterPanel
            label={accountant ? t("account.edit") : t("rel.accountant.add")}
            title={t("rel.accountant.title")}
            closeLabel={say("drawer.close")}
            closeIcon={<XIcon size={20} aria-hidden />}
            variant="outline"
          >
            <AccountantForm
              current={accountant}
              save={saveAccountantAction}
              words={{
                working: t("rel.working"),
                done: t("rel.accountant.saved"),
                failed: t("error.failed"),
                errors: financeiroRefusals(),
                name: t("rel.accountant.name"),
                email: t("rel.accountant.email"),
                office: t("rel.accountant.office"),
                crc: t("rel.accountant.crc"),
                save: t("rel.accountant.save"),
              }}
            />
          </RegisterPanel>
          {accountant ? (
            <ConfirmButton
              variant="text"
              act={{
                key: "tirar-contador",
                label: t("rel.accountant.remove"),
                title: t("rel.accountant.remove_title", { name: accountant.name }),
                line: t("rel.accountant.remove_line", { email: accountant.email }),
                confirm: t("rel.accountant.remove"),
                run: removeAccountantAction,
                outcome: { title: t("rel.accountant.removed") },
              }}
              words={{
                back: t("open.back"),
                confirm: t("rel.accountant.remove"),
                save: t("rel.accountant.remove"),
                working: t("rel.working"),
                failed: t("error.failed"),
                errors: financeiroRefusals(),
              }}
            />
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}
