// The accountant, in the books' settings (FI-075): who configures the books registers the firm's accountant (the name,
// the e-mail, the accounting office and the CRC), to whom alone the package of a month goes by e-mail; with none, the
// package is only downloaded. Reads its own part and fails on its own.
import { CalculatorIcon } from "@phosphor-icons/react/ssr";
import { AccountantForm } from "../../../../../domains/financeiro/client.relatorios.ts";
import {
  configuresBooks,
  financeiroRefusals,
  financeiroWords as t,
  readAccountant,
} from "../../../../../domains/financeiro/index.ts";
import { currentClaims } from "../../../../../infra/session.ts";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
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
      {configuresBooks(read.viewer.books) ? (
        <AccountantForm
          current={accountant}
          save={saveAccountantAction}
          remove={removeAccountantAction}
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
            remove: t("rel.accountant.remove"),
            removed: t("rel.accountant.removed"),
          }}
        />
      ) : accountant ? (
        <p className="text-text-primary text-sm">
          {[accountant.name, accountant.email, accountant.office, accountant.crc].filter(Boolean).join(" · ")}
        </p>
      ) : (
        <p className="text-text-secondary-dark text-sm">{t("rel.accountant.none")}</p>
      )}
    </Card>
  );
}
