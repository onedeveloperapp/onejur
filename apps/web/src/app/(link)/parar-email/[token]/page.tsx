// The e-mail of the morning stopped in one click (parity TR-044), public by the token of the e-mail's own link, in the
// light layout: opening the address changes nothing (a mail scanner opens every link), and the one button stops that
// e-mail and nothing else. The person turns it on again on the Agenda. What the button does is said only while the link still works, and a read that failed offers to try again. No
// tracker, no referrer, out of the index.
import type { Metadata } from "next";
import { agendaWords as t, readStopLink } from "../../../../domains/agenda/index.ts";
import { ButtonLink } from "../../../../ui/button.tsx";
import { Logo } from "../../../../ui/logo.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { RetryButton } from "../../../../ui/retry-button.tsx";
import { say } from "../../../../ui/words.ts";
import { StopButton } from "./stop-button.tsx";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: t("stop.title"),
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

const TOKEN = /^[A-Za-z0-9_-]{24,64}$/u;

export default async function StopPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const link = TOKEN.test(token) ? await readStopLink(token).catch(() => undefined) : null;
  let body;
  if (link === undefined) {
    body = (
      <>
        <Notice tone="warning">{t("stop.unavailable")}</Notice>
        <RetryButton label={say("retry")} busyLabel={say("retry.busy")} />
      </>
    );
  } else if (link === null) {
    body = (
      <>
        <Notice tone="warning">{t("stop.missing")}</Notice>
        <ButtonLink href="/agenda?modo=mes" variant="outline" className="self-start">
          {t("stop.agenda")}
        </ButtonLink>
      </>
    );
  } else if (link.stopped) {
    body = (
      <>
        <Notice tone="success">{t("stop.already")}</Notice>
        <ButtonLink href="/agenda?modo=mes" variant="outline" className="self-start">
          {t("stop.agenda")}
        </ButtonLink>
      </>
    );
  } else {
    body = (
      <StopButton
        token={token}
        words={{
          stop: t("stop.button"),
          stopping: t("stop.stopping"),
          stopped: t("stop.done"),
          failed: t("stop.failed"),
          agenda: t("stop.agenda"),
        }}
      />
    );
  }
  return (
    <div className="flex flex-col gap-6 py-10">
      <Logo />
      <div className="flex flex-col gap-2">
        <h1 className="text-text-primary-dark text-2xl font-extrabold">{t("stop.title")}</h1>
        {link && !link.stopped ? <p className="text-text-secondary-dark">{t("stop.lead")}</p> : null}
      </div>
      {body}
    </div>
  );
}
