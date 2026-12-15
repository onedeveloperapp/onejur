// The court's channel (the owner, 2026-12-15, D53; parity TB-009, TB-A01): each court whose channel for machines, the
// MNI, is open to OneJur, with the credential the court granted the firm (never a lawyer's login) in words, and for who
// manages the firm, giving it, replacing it or ending it. A firm sees this card only where a court opened its channel.
import { PlugIcon } from "@phosphor-icons/react/ssr";
import {
  readMniChannels,
  tribunaisRefusal as refusal,
  tribunaisWords as t,
  type MniChannel,
} from "../../../../../domains/tribunais/index.ts";
import type { Claims } from "../../../../../infra/db.ts";
import { ConfirmButton, type ActsWords } from "../../../../../ui/acts-menu.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { Chip } from "../../../../../ui/chip.tsx";
import { clock, shownDay } from "../../../../../ui/time.ts";
import type { Tone } from "../../../../../ui/tone.ts";
import { disconnectAction } from "./actions.ts";
import { MniForm, type MniWords } from "./mni-form.tsx";

const CODES = [
  "mni_fields",
  "mni_invalid",
  "mni_kind",
  "certificate_invalid",
  "certificate_too_large",
  "certificate_password",
  "certificate_old_format",
  "certificate_not_company",
  "certificate_expired",
  "certificate_other_firm",
  "channel_closed",
  "no_keys",
  "not_allowed",
  "no_session",
];

type State = NonNullable<MniChannel["connection"]>["status"] | "none";
const TONE: Record<State, Tone> = { none: "neutral", connected: "success", error: "error", expired: "warning" };
const SYSTEM: Record<string, string> = { projudi: "Projudi", eproc: "eproc", pje: "PJe", esaj: "e-SAJ" };

function formWords(): MniWords {
  return {
    kindLegend: t("mni.kind_legend"),
    password: t("mni.kind_password"),
    passwordLine: t("mni.kind_password_line"),
    certificate: t("mni.kind_certificate"),
    certificateLine: t("mni.kind_certificate_line"),
    manifestante: t("mni.manifestante"),
    manifestanteHint: t("mni.manifestante_hint"),
    senha: t("mni.senha"),
    pfx: t("mni.pfx"),
    pfxPassword: t("mni.pfx_password"),
    note: t("mni.sealed_note"),
    save: t("mni.save"),
    saving: t("mni.saving"),
    saved: t("mni.saved"),
    failed: t("error.failed"),
    errors: Object.fromEntries(CODES.map((code) => [code, refusal(code)])),
  };
}

/** What the firm's credential at a court is, in one or two lines. */
function lines(channel: MniChannel): string[] {
  const c = channel.connection;
  if (!c) return [t("mni.line_none")];
  const said: string[] = [];
  if (c.kind === "certificate" && c.holder && c.expires_at) {
    said.push(t("mni.line_certificate", { holder: c.holder, until: shownDay(c.expires_at) }));
  } else if (c.connected_at) {
    said.push(t("mni.line_password", { day: shownDay(c.connected_at) }));
  }
  if (c.status === "error") said.push(t("mni.line_error"));
  else if (c.status === "connected") {
    said.push(
      c.last_used_at
        ? t("mni.line_used", { day: shownDay(c.last_used_at), time: clock(c.last_used_at) })
        : t("mni.line_unused"),
    );
  }
  return said;
}

function Court({ channel, manages, acts }: { channel: MniChannel; manages: boolean; acts: ActsWords }) {
  const state: State = channel.connection?.status ?? "none";
  const live = channel.connection && channel.connection.status !== "expired" ? channel.connection : null;
  return (
    <li className="border-grey-100 flex flex-col gap-3 border-t py-4 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <span className="flex min-w-0 flex-col gap-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-text-primary font-semibold">
              {t("mni.court_line", { court: channel.court, system: SYSTEM[channel.system] ?? channel.system })}
            </span>
            <Chip tone={TONE[state]}>{t(`mni.status_${state}`)}</Chip>
            {channel.confirmed ? null : <Chip tone="neutral">{t("mni.unconfirmed")}</Chip>}
          </span>
          {lines(channel).map((line) => (
            <span key={line} className="text-text-secondary-dark text-sm">
              {line}
            </span>
          ))}
        </span>
        {manages && live ? (
          <ConfirmButton
            act={{
              key: `end-mni-${live.id}`,
              label: t("mni.end"),
              title: t("mni.end_title", { court: channel.court }),
              line: t("mni.end_line"),
              run: disconnectAction.bind(null, live.id),
            }}
            words={acts}
          />
        ) : null}
      </div>
      {manages ? <MniForm court={channel.court} words={formWords()} /> : null}
    </li>
  );
}

export async function MniCard({ claims, acts }: { claims: Claims; acts: ActsWords }) {
  const read = await readMniChannels(claims).catch(() => null);
  const view = read?.channels ?? null;
  if (read === null) return <CardFailed what={t("mni.card")} />;
  if (view === null || view.channels.length === 0) return null;
  return (
    <Card id="canal">
      <CardTitle icon={<PlugIcon size={22} aria-hidden />} hint={t("mni.card_hint")}>
        {t("mni.card")}
      </CardTitle>
      {view.manages ? null : <p className="text-text-muted m-0 text-sm">{t("mni.only_managers")}</p>}
      <ul className="flex flex-col">
        {view.channels.map((channel) => (
          <Court key={`${channel.court}-${channel.system}`} channel={channel} manages={view.manages} acts={acts} />
        ))}
      </ul>
    </Card>
  );
}
