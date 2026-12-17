// The card of the books' settings for the bills' part (FI-034, FI-035, FI-040): how the firm's client pays it (the Pix
// key the firm already uses and the name the bank shows, a link it already uses), written by who configures the books
// and read by who manages the firm account; and the firm's reminders of payment, turned on or off by who manages it,
// with what they do and what the reminder writes, or that with no way to pay nothing goes. It reads its own row. The
// card says the way to pay in force; who configures the books changes it in a side panel (financeiro-15).
import { BellRingingIcon, PixLogoIcon, XIcon } from "@phosphor-icons/react/ssr";
import {
  financeiroWords as t,
  isPixKind,
  paymentInfoWords,
  pixKeyWords,
  readPaymentInfo,
  remindersSwitchWords,
} from "../../../../../domains/financeiro/index.ts";
import { RegisterPanel } from "../../../../../domains/financeiro/client.ts";
import { PaymentInfoForm, RemindersSwitch } from "../../../../../domains/financeiro/client.contas.ts";
import { currentClaims } from "../../../../../infra/session.ts";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { say } from "../../../../../ui/words.ts";
import { savePaymentInfoAction, setRemindersAction } from "../contas/actions.ts";

export async function ContasCard() {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readPaymentInfo(claims).catch(() => null);
  if (!read || !read.viewer.ok) return <CardFailed what={t("contas.pay_info.what")} />;
  const { info } = read;
  if (!info) return null;
  const kind = isPixKind(info.pix_kind) ? info.pix_kind : null;
  const key = pixKeyWords(kind, info.pix_key);
  const wayToPay = Boolean(info.pix_key || info.link);
  return (
    <Card id="cobranca">
      <CardTitle icon={<PixLogoIcon size={22} aria-hidden />} hint={t("contas.pay_info.hint")}>
        {t("contas.pay_info.title")}
      </CardTitle>
      <div className="flex flex-col items-start gap-2">
        <p className="text-text-secondary-dark text-sm">
          {wayToPay
            ? [
                key ? t("contas.reminder.how_pix", { key }) : null,
                info.beneficiary,
                info.link ? t("contas.reminder.how_link", { link: info.link }) : null,
              ]
                .filter(Boolean)
                .join(" · ")
            : t("contas.pay_info.empty")}
        </p>
        {info.configures ? (
          <RegisterPanel
            label={wayToPay ? t("account.edit") : t("contas.pay_info.add")}
            title={t("contas.pay_info.title")}
            closeLabel={say("drawer.close")}
            closeIcon={<XIcon size={20} aria-hidden />}
            variant="outline"
          >
            <PaymentInfoForm
              info={{ pix_kind: info.pix_kind, pix_key: key, beneficiary: info.beneficiary, link: info.link }}
              words={paymentInfoWords()}
              save={savePaymentInfoAction}
            />
          </RegisterPanel>
        ) : null}
      </div>
      <div className="border-grey-100 mt-5 flex flex-col gap-3 border-t pt-5">
        <div className="flex flex-wrap items-center gap-2">
          <BellRingingIcon size={20} aria-hidden className="text-primary" />
          <h3 className="text-text-primary text-base font-bold">{t("contas.reminders.title")}</h3>
          <Chip tone={info.reminders_on ? "success" : "neutral"}>
            {info.reminders_on ? t("contas.reminders.state_on") : t("contas.reminders.state_off")}
          </Chip>
        </div>
        <p className="text-text-secondary-dark text-sm">{t("contas.reminders.does")}</p>
        {info.reminders_on && !wayToPay ? (
          <p className="text-text-primary text-sm">{t("contas.reminders.line_no_way")}</p>
        ) : null}
        {info.manages ? (
          <RemindersSwitch on={info.reminders_on} words={remindersSwitchWords()} set={setRemindersAction} />
        ) : (
          <p className="text-text-muted text-sm">{t("contas.reminders.who")}</p>
        )}
      </div>
    </Card>
  );
}
