// The weekly summary in the person's settings (parity TR-080): for who decides for the firm, whether the Monday e-mail
// goes, turned on or off here, and last week's summary in the e-mail's very words (or that an empty week sends
// nothing). It reads its own part; for anybody else it draws nothing. The lead's settings page draws it as one line.
import { EnvelopeIcon } from "@phosphor-icons/react/ssr";
import {
  gestaoDigestEmpty,
  gestaoDigestText,
  gestaoSay,
  gestaoWords as t,
  readWeeklyDigest,
} from "../../../../domains/gestao/index.ts";
import { DigestSwitch } from "../../../../domains/gestao/client.resumo.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { Card, CardTitle } from "../../../../ui/card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { setWeeklyDigestAction } from "./weekly-digest-actions.ts";

export async function WeeklyDigestCard() {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readWeeklyDigest(claims).catch(() => null);
  if (!read) return <CardFailed title={t("digest.card_title")} what={t("digest.card_what")} />;
  if (!read.viewer.ok || !read.digest) return null;
  const { on, facts } = read.digest;
  const text = facts && !gestaoDigestEmpty(facts) ? gestaoDigestText(facts, "", gestaoSay) : null;
  return (
    <Card>
      <CardTitle icon={<EnvelopeIcon size={22} aria-hidden />} hint={t("digest.card_hint")}>
        {t("digest.card_title")}
      </CardTitle>
      <DigestSwitch
        on={on}
        run={setWeeklyDigestAction}
        words={{
          label: t("digest.card_switch"),
          hint: t("digest.card_switch_hint"),
          on: t("digest.card_on"),
          off: t("digest.card_off"),
          failed: t("error.failed"),
          errors: { not_allowed: t("digest.not_allowed"), in_visit: t("error.in_visit") },
        }}
      />
      {facts ? (
        <details className="border-grey-100 rounded-md border px-4 py-3">
          <summary className="text-text-primary cursor-pointer text-sm font-semibold">{t("digest.card_last")}</summary>
          {text ? (
            <div className="mt-3 flex flex-col gap-2">
              <span className="text-text-primary-dark font-bold">{text.heading}</span>
              {text.paragraphs.map((line) => (
                <span key={line} className="text-text-secondary-dark text-sm">
                  {line}
                </span>
              ))}
              {text.notes.map((line) => (
                <span key={line} className="text-text-muted text-xs">
                  {line}
                </span>
              ))}
            </div>
          ) : (
            <span className="text-text-muted mt-3 block text-sm">{t("digest.card_empty")}</span>
          )}
        </details>
      ) : null}
    </Card>
  );
}
