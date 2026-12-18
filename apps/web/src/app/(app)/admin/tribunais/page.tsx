// Tribunais, the operator's console of the courts (parity TB-108, TB-109, TB-015a): whether the DJEN answers OneJur's
// looks, the health of the firms' DJEN capture and of the course readings in counts only (never a firm's content),
// each state court with its last look, a system its links point to that is not the one configured, its systems and its
// calendar years (each opening /admin/calendario), the calendars owed first (TB-A05); and the court screens OneJur files on, with the ways each allows
// after the court's written rule was read, and the paths OneJur learned there, a learning or trusted one retired with a
// confirmation; and each court's channel for machines, the MNI (D53), with its addresses, its codes and whether it is
// open to the firms, with how many gave it a credential.
import { CheckCircleIcon, MonitorIcon, PlugIcon, WarningIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  courtDay,
  readCourtsConsole,
  tribunaisRefusal,
  tribunaisWords as t,
  type ConsoleChannel,
  type ConsoleCourt,
  type ConsoleScreen,
  type ConsoleScreenMap,
  type CourtSystemName,
  type CourtsConsole,
  type TribunaisKey,
} from "../../../../domains/tribunais/index.ts";
import { currentClaims } from "../../../../infra/session.ts";
import { ConfirmButton, type ActsWords } from "../../../../ui/acts-menu.tsx";
import { Card, CardTitle, SectionTitle } from "../../../../ui/card.tsx";
import { XrayCard } from "./xray-card.tsx";
import { CardFailed } from "../../../../ui/card-failed.tsx";
import { Chip } from "../../../../ui/chip.tsx";
import { EmptyState } from "../../../../ui/empty-state.tsx";
import { Notice } from "../../../../ui/notice.tsx";
import { PageHeader } from "../../../../ui/page-header.tsx";
import type { Tone } from "../../../../ui/tone.ts";
import { calendarHref, OwedCard } from "../calendario/owed-card.tsx";
import { retireMapAction } from "./actions.ts";
import { ChannelForm, type ChannelWords } from "./channel-form.tsx";
import { ScreenForm, type ScreenWords } from "./screen-form.tsx";
import { LOCALE } from "@onejur/content";

export const metadata = { title: t("console.courts_title") };

const ZONE = "America/Sao_Paulo";
const WHEN = new Intl.DateTimeFormat(LOCALE, {
  timeZone: ZONE,
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});
const DAY = new Intl.DateTimeFormat(LOCALE, { timeZone: ZONE, day: "2-digit", month: "2-digit", year: "numeric" });
const YEAR = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric" });
const when = (at: string) => WHEN.format(new Date(at));
const dayOf = (at: string) => DAY.format(new Date(at));

const SYSTEM: Record<CourtSystemName, TribunaisKey> = {
  projudi: "filing.system.projudi",
  eproc: "filing.system.eproc",
  pje: "filing.system.pje",
  esaj: "filing.system.esaj",
  outro: "filing.system.outro",
};
const KIND: Record<string, TribunaisKey> = { juizado: "console.kind_juizado", comum: "console.kind_comum" };
const LOGIN: Record<ConsoleScreen["login_kind"], TribunaisKey> = {
  password_app: "console.login_password_app",
  password_email: "console.login_password_email",
  certificate: "console.login_certificate",
};
const MAP_WORD: Record<ConsoleScreenMap["status"], TribunaisKey> = {
  learning: "console.map_learning",
  trusted: "console.map_trusted",
  retired: "console.map_retired",
};
const MAP_TONE: Record<ConsoleScreenMap["status"], Tone> = {
  learning: "warning",
  trusted: "success",
  retired: "neutral",
};
const CODES = [
  "channel_unknown",
  "channel_needs_endpoint",
  "codes_invalid",
  "channel_invalid",
  "not_operator",
  "map_not_found",
  "ways_invalid",
  "system_unknown",
  "invalid",
  "no_session",
  "in_visit",
  "xray_invalid",
];

const systemName = (system: string) => (system in SYSTEM ? t(SYSTEM[system as CourtSystemName]) : system);
const kindName = (kind: string) => (KIND[kind] ? t(KIND[kind]) : kind);
const joined = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(" · ");

function refusals(): Record<string, string> {
  return Object.fromEntries(CODES.map((code) => [code, tribunaisRefusal(code)]));
}

function actsWords(): ActsWords {
  return {
    back: t("console.back"),
    confirm: t("console.confirm"),
    save: t("console.save"),
    working: t("console.working"),
    failed: t("error.failed"),
    errors: refusals(),
  };
}

function screenWords(): ScreenWords {
  return {
    ways: t("console.ways"),
    browser: t("console.way_browser"),
    extension: t("console.way_extension"),
    browserCertificate: t("console.browser_certificate"),
    ruleNote: t("console.rule_note"),
    ruleNoteHint: t("console.rule_note_hint"),
    ruleReadOn: t("console.rule_read_on"),
    asksContact: t("console.asks_contact"),
    asksContactHint: t("console.asks_contact_hint"),
    save: t("console.save"),
    saving: t("console.saving"),
    saved: t("console.saved"),
    failed: t("error.failed"),
    errors: refusals(),
  };
}

function channelWords(): ChannelWords {
  return {
    endpoint: t("console.channel_endpoint"),
    homologation: t("console.channel_homologation"),
    homologationHint: t("console.channel_homologation_hint"),
    version: t("console.channel_version"),
    enabled: t("console.channel_enabled"),
    enabledHint: t("console.channel_enabled_hint"),
    confirmed: t("console.channel_confirmed_field"),
    fixedIp: t("console.channel_fixed_ip"),
    codes: t("console.channel_codes"),
    codesHint: t("console.channel_codes_hint"),
    note: t("console.channel_note"),
    save: t("console.save"),
    saving: t("console.saving"),
    saved: t("console.saved"),
    failed: t("error.failed"),
    errors: refusals(),
  };
}

/** Numbers side by side, each with what it counts under it. */
function Figures({ items }: { items: { label: string; value: number }[] }) {
  return (
    <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
      {items.map((item) => (
        <div key={item.label} className="flex flex-col-reverse gap-0.5">
          <dt className="text-text-muted text-sm">{item.label}</dt>
          <dd className="text-text-primary-dark text-2xl font-extrabold tabular-nums">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Watch({ watch }: Pick<CourtsConsole, "watch">) {
  return (
    <Card>
      <CardTitle hint={t("console.watch_hint")}>{t("console.watch")}</CardTitle>
      {watch.down ? (
        <Notice tone="error" icon={<WarningIcon size={18} />}>
          {t("console.watch_down")}
        </Notice>
      ) : (
        <Notice tone="success" icon={<CheckCircleIcon size={18} />}>
          {t("console.watch_up")}
        </Notice>
      )}
      <Figures
        items={[
          { label: t("console.looks_day"), value: watch.looks_day },
          { label: t("console.failed_day"), value: watch.failed_day },
        ]}
      />
    </Card>
  );
}

function Capture({ capture }: Pick<CourtsConsole, "capture">) {
  const failing = Object.entries(capture.failing).sort((a, b) => b[1] - a[1]);
  return (
    <Card>
      <CardTitle hint={t("console.capture_hint")}>{t("console.capture")}</CardTitle>
      <Figures
        items={[
          { label: t("console.registrations"), value: capture.registrations },
          { label: t("console.never_read"), value: capture.never_read },
          { label: t("console.late"), value: capture.late },
          { label: t("console.publications_day"), value: capture.publications_day },
        ]}
      />
      <p className="text-text-muted text-sm">
        {capture.oldest ? t("console.oldest", { time: when(capture.oldest) }) : t("console.oldest_none")}
      </p>
      <div className="flex flex-col gap-1.5">
        <h3 className="text-text-primary text-sm font-bold">{t("console.failing")}</h3>
        {failing.length === 0 ? (
          <p className="text-text-muted text-sm">{t("console.failing_none")}</p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {failing.map(([code, count]) => (
              <li key={code}>
                <Chip tone="error">{t("console.failing_row", { code, count })}</Chip>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

function Course({ course }: Pick<CourtsConsole, "course">) {
  return (
    <Card>
      <CardTitle>{t("console.course")}</CardTitle>
      <Figures
        items={[
          { label: t("console.course_lawsuits"), value: course.lawsuits },
          { label: t("console.course_week"), value: course.read_week },
          { label: t("console.course_failing"), value: course.failing },
          { label: t("console.course_no_source"), value: course.no_source },
        ]}
      />
    </Card>
  );
}

function probeState(court: ConsoleCourt): { tone: Tone; word: string; line: string } {
  const probe = court.probe;
  if (!probe) return { tone: "neutral", word: t("console.probe_none"), line: "" };
  const at = t("console.probe_at", { time: when(probe.at) });
  if (!probe.ok) {
    return {
      tone: "error",
      word: t("console.probe_failed"),
      line: joined(at, probe.failure ? t("console.probe_failure", { code: probe.failure }) : null),
    };
  }
  return {
    tone: "success",
    word: t("console.probe_ok"),
    line: joined(
      at,
      probe.ms === null ? null : t("console.probe_ms", { ms: probe.ms }),
      probe.items === null ? null : t("console.probe_items", { count: probe.items }),
      probe.without_text ? t("console.probe_without", { count: probe.without_text }) : null,
    ),
  };
}

function CourtRow({ court, thisYear, owedYears }: { court: ConsoleCourt; thisYear: number; owedYears: number[] }) {
  const state = probeState(court);
  // This year and every year owed (the next one from November, for a court with lawsuits in course) always show.
  const wanted = [thisYear, ...owedYears].filter((year, i, all) => all.indexOf(year) === i);
  const years = [
    ...court.years,
    ...wanted
      .filter((year) => !court.years.some((one) => one.year === year))
      .map((year) => ({ year, checked_on: null, days: -1 })),
  ].sort((a, b) => a.year - b.year);
  return (
    <li className="border-grey-100 flex flex-col gap-1.5 border-t py-3 first:border-t-0 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-text-primary font-semibold">{joined(court.court, court.uf)}</span>
        <Chip tone={state.tone}>{state.word}</Chip>
      </div>
      {state.line ? <p className="text-text-muted text-sm">{state.line}</p> : null}
      <p className="text-text-secondary-dark text-sm">
        {court.systems.length === 0
          ? t("console.systems_none")
          : court.systems
              .map((one) =>
                joined(
                  t("console.system_line", { kind: kindName(one.kind), system: systemName(one.system) }),
                  one.confirmed ? null : t("console.unconfirmed"),
                ),
              )
              .join(" · ")}
      </p>
      {court.signals.map((signal) => (
        <Notice key={signal.kind} tone="warning" icon={<WarningIcon size={18} />}>
          {t("console.signal", {
            kind: kindName(signal.kind),
            seen: systemName(signal.seen),
            configured: systemName(signal.configured),
          })}
        </Notice>
      ))}
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {years.map((one) => (
          <li key={one.year}>
            <Link href={calendarHref(court.court, one.year)} className="text-primary hover:text-primary-strong">
              {one.days < 0
                ? t("console.year_missing", { year: one.year })
                : one.checked_on
                  ? t("console.year_checked", { year: one.year, day: courtDay(one.checked_on), days: one.days })
                  : t("console.year_unchecked", { year: one.year, days: one.days })}
            </Link>
          </li>
        ))}
      </ul>
    </li>
  );
}

function States({ courts, owed }: Pick<CourtsConsole, "courts" | "owed">) {
  const thisYear = Number(YEAR.format(new Date()));
  return (
    <Card>
      <CardTitle hint={t("console.states_hint")}>{t("console.states")}</CardTitle>
      <ul className="flex flex-col">
        {courts.map((court) => (
          <CourtRow
            key={court.court}
            court={court}
            thisYear={thisYear}
            owedYears={owed.filter((one) => one.court === court.court).map((one) => one.year)}
          />
        ))}
      </ul>
    </Card>
  );
}

function MapRow({ map, screen }: { map: ConsoleScreenMap; screen: ConsoleScreen }) {
  return (
    <li className="border-grey-100 flex flex-wrap items-center justify-between gap-3 border-t py-2.5 first:border-t-0">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-text-primary text-sm font-bold">
            {t("console.map_title", { version: map.version })}
          </span>
          <Chip tone={MAP_TONE[map.status]}>{t(MAP_WORD[map.status])}</Chip>
        </div>
        <p className="text-text-muted text-xs">
          {joined(
            t("console.map_steps", { count: map.steps }),
            t("console.map_learned", { day: dayOf(map.learned_at) }),
            map.trusted_at ? t("console.map_trusted_on", { day: dayOf(map.trusted_at) }) : null,
          )}
        </p>
      </div>
      {map.status === "retired" ? null : (
        <ConfirmButton
          variant="text"
          act={{
            key: `retire-${map.id}`,
            label: t("console.retire"),
            title: t("console.retire_title", { version: map.version, screen: screen.name }),
            line: t("console.retire_line"),
            confirm: t("console.retire"),
            run: retireMapAction.bind(null, map.id),
          }}
          words={actsWords()}
        />
      )}
    </li>
  );
}

/**
 * The ways of the pattern of a system OneJur registered by itself (2026-12-18, the Projudi of TJBA's): OneJur's browser
 * and the extension where the login is a password, the extension alone where it is the certificate. They come ticked
 * in the form, and are turned on only when the operator saves them with the court's rule read.
 */
const patternWays = (screen: ConsoleScreen): ConsoleScreen["ways"] =>
  screen.login_kind === "certificate" ? ["extension"] : ["browser", "extension"];

function ScreenCard({ screen }: { screen: ConsoleScreen }) {
  return (
    <Card>
      <CardTitle icon={<MonitorIcon size={22} aria-hidden />} aside={screen.court}>
        {screen.name}
      </CardTitle>
      <p className="text-text-muted text-sm">{joined(screen.host, t(LOGIN[screen.login_kind]))}</p>
      {screen.found_at ? (
        <Notice tone="warning" icon={<WarningIcon size={18} />}>
          {t("console.screen_found", { day: dayOf(screen.found_at) })}
        </Notice>
      ) : null}
      {screen.ways.length === 0 ? <p className="text-text-primary text-sm">{t("console.ways_none")}</p> : null}
      <ScreenForm
        screenKey={screen.key}
        ways={screen.found_at ? patternWays(screen) : screen.ways}
        ruleNote={screen.rule_note ?? ""}
        ruleReadOn={screen.rule_read_on ?? ""}
        asksContact={screen.asks_contact}
        certificate={screen.login_kind === "certificate"}
        words={screenWords()}
      />
      <div className="flex flex-col gap-1.5">
        <h3 className="text-text-primary text-sm font-bold">{t("console.maps")}</h3>
        {screen.maps.length === 0 ? (
          <p className="text-text-muted text-sm">{t("console.maps_none")}</p>
        ) : (
          <ul className="flex flex-col">
            {screen.maps.map((map) => (
              <MapRow key={map.id} map={map} screen={screen} />
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

function ChannelCard({ channel }: { channel: ConsoleChannel }) {
  return (
    <Card>
      <CardTitle icon={<PlugIcon size={22} aria-hidden />}>
        {joined(channel.court, systemName(channel.system))}
      </CardTitle>
      <span className="flex flex-wrap items-center gap-2">
        <Chip tone={channel.enabled ? "success" : "neutral"}>
          {t(channel.enabled ? "console.channel_open" : "console.channel_closed")}
        </Chip>
        <Chip tone={channel.confirmed ? "success" : "warning"}>
          {t(channel.confirmed ? "console.channel_confirmed" : "console.channel_unconfirmed")}
        </Chip>
        <span className="text-text-muted text-sm">{t("console.channel_firms", { count: channel.firms })}</span>
      </span>
      <ChannelForm
        court={channel.court}
        system={channel.system}
        endpoint={channel.endpoint ?? ""}
        homologation={channel.homologation_endpoint ?? ""}
        version={channel.version ?? ""}
        enabled={channel.enabled}
        confirmed={channel.confirmed}
        fixedIp={channel.fixed_ip}
        codes={JSON.stringify(channel.codes ?? {}, null, 2)}
        note={channel.note ?? ""}
        words={channelWords()}
      />
    </Card>
  );
}

/** A group's title with what it is for behind the "i" beside it, never a paragraph under it. */
function Channels({ channels }: Pick<CourtsConsole, "channels">) {
  return (
    <section className="flex flex-col gap-4">
      <SectionTitle hint={t("console.channels_hint")}>{t("console.channels")}</SectionTitle>
      {channels.length === 0 ? (
        <Card>
          <EmptyState illustration="tribunal" title={t("console.channels_none")} />
        </Card>
      ) : (
        channels.map((channel) => <ChannelCard key={`${channel.court}-${channel.system}`} channel={channel} />)
      )}
    </section>
  );
}

function Screens({ screens }: Pick<CourtsConsole, "screens">) {
  return (
    <section className="flex flex-col gap-4">
      <SectionTitle hint={t("console.screens_hint")}>{t("console.screens")}</SectionTitle>
      {screens.length === 0 ? (
        <Card>
          <EmptyState illustration="tribunal" title={t("console.screens_none")} />
        </Card>
      ) : (
        screens.map((screen) => <ScreenCard key={screen.key} screen={screen} />)
      )}
    </section>
  );
}

export default async function CourtsConsolePage() {
  const claims = await currentClaims();
  const read = claims ? await readCourtsConsole(claims).catch(() => null) : null;
  const header = <PageHeader title={t("console.courts_title")} hint={t("console.courts_hint")} />;
  if (!read?.console) {
    return (
      <>
        {header}
        <CardFailed title={t("console.courts_title")} what={t("console.courts_what")} />
      </>
    );
  }
  const { watch, capture, course, courts, owed, screens, channels } = read.console;
  return (
    <>
      {header}
      <Watch watch={watch} />
      <Capture capture={capture} />
      <Course course={course} />
      <Card>
        <CardTitle hint={t("console.xray_hint")}>{t("console.xray")}</CardTitle>
        <XrayCard
          words={{
            uf: t("console.xray_uf"),
            number: t("console.xray_number"),
            days: t("console.xray_days"),
            ask: t("console.xray_ask"),
            reading: t("console.xray_reading"),
            failed: t("console.xray_failed"),
            communications: t("console.xray_communications", { count: "{count}" }),
            lawsuits: t("console.xray_lawsuits", { count: "{count}" }),
            byCourt: t("console.xray_by_court"),
            byKind: t("console.xray_by_kind"),
            byMonth: t("console.xray_by_month"),
            byClass: t("console.xray_by_class"),
            errors: refusals(),
          }}
        />
      </Card>
      <OwedCard owed={owed ?? []} />
      <States courts={courts} owed={owed ?? []} />
      <Screens screens={screens} />
      <Channels channels={channels ?? []} />
    </>
  );
}
