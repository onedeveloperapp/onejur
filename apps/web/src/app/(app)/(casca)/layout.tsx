// The frame of the logged area (docs/PLANO.md 4.6; D2, approved): the menu, the header with the firm's name, the bell
// with how many things wait for the person and the drawer it opens, and the line "o OneJur está atrasado" when the
// worker is late. One live island holds the whole area: it follows the topics the frame shows (the bell's count, the
// names), and each page adds its own. The gate (parity ID-025) is here, above every loading boundary, so the answer is
// a real redirect: who is not signed in or whose session ended to sign in, a factor to use to its challenge and back,
// a factor to register to its page, a person in no firm to the start, an operator to the console.
import { BellIcon, ClockIcon, LifebuoyIcon, MagnifyingGlassIcon, PlusIcon } from "@phosphor-icons/react/ssr";
import { cookies, headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { casesWords } from "../../../domains/casos/index.ts";
import { financeiroWords, operatesBooks, readsBooks } from "../../../domains/financeiro/index.ts";
import { gateFor } from "../../../domains/identidade/index.ts";
import { operatorWords } from "../../../domains/operador/index.ts";
import { readFrame, type Frame } from "../../../domains/plataforma/index.ts";
import { LiveRoot } from "../../../infra/live/live-root.tsx";
import { authClient, browserConfig, currentClaims } from "../../../infra/session.ts";
import { Avatar } from "../../../ui/avatar.tsx";
import { Logo } from "../../../ui/logo.tsx";
import { Notice } from "../../../ui/notice.tsx";
import { Shell } from "../../../ui/shell.tsx";
import { THEME_COOKIE, themeFrom } from "../../../ui/theme.ts";
import { renderedNow } from "../../../ui/time.ts";
import { say, template } from "../../../ui/words.ts";
import { endVisitAction } from "../../actions/end-visit.ts";
import { signOutAction } from "../../actions/sign-out.ts";
import { switchThemeAction } from "../../actions/theme.ts";
import { Announcements } from "./announcements.tsx";
import { Bell } from "./bell.tsx";
import { AddMenu } from "./add-menu.tsx";
import { Menu } from "./menu.tsx";
import { GlobalSearch } from "./search.tsx";
import { LOCALE } from "@onejur/content";

/** The topics the frame shows: the bell's count, the firm's name and the person's. */
const FRAME_TOPICS = ["atencao", "cobranca", "configuracao", "equipe", "sino"] as const;

function Header({
  firmName,
  personName,
  personPhoto,
  waiting,
  waitingLate,
  bellNew,
  support,
  booksAdd,
}: {
  firmName: string | null;
  personName: string | null;
  personPhoto: string | null;
  waiting: number;
  waitingLate: number;
  bellNew: number;
  support: Frame["support"];
  /** Who enters in the firm's open books: "Adicionar" offers the books' three (FI-002). */
  booksAdd: boolean;
}) {
  return (
    <header className="border-grey-100 bg-background-paper flex items-center justify-between gap-4 border-b px-4 py-3 md:px-8 md:py-4">
      <div className="flex min-w-0 flex-1 items-center gap-4">
        <span className="text-text-muted hidden min-w-0 shrink truncate text-base lg:inline">{firmName}</span>
        <GlobalSearch
          icon={<MagnifyingGlassIcon size={18} />}
          words={{
            label: casesWords("search.label"),
            placeholder: casesWords("search.placeholder"),
            people: casesWords("search.people"),
            cases: casesWords("search.cases"),
            none: casesWords("search.none"),
            failed: casesWords("search.failed"),
            stage: {
              client: casesWords("people.stage.client"),
              lead: casesWords("people.stage.lead"),
              unqualified: casesWords("people.stage.unqualified"),
              contact: casesWords("people.stage.contact"),
            },
            caseNumber: casesWords("cases.number", { number: "{number}" }),
          }}
        />
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <AddMenu
          icon={<PlusIcon size={18} aria-hidden />}
          books={booksAdd}
          words={{
            label: casesWords("add.label"),
            person: casesWords("add.person"),
            case: casesWords("add.case"),
            portfolio: casesWords("add.import"),
            income: financeiroWords("home.new_income"),
            expense: financeiroWords("home.new_expense"),
            transfer: financeiroWords("home.new_transfer"),
          }}
        />
        <Bell
          key={bellNew}
          waiting={waiting}
          late={waitingLate}
          unseen={bellNew}
          icon={<BellIcon size={20} aria-hidden />}
          words={{
            waiting: template("frame.bell"),
            unseen: template("frame.bell_new"),
            none: template("frame.bell_none"),
            lateNew: template("frame.bell_late_new"),
          }}
        />
        {personName ? <UserMenu name={personName} photo={personPhoto} support={support} /> : null}
      </div>
    </header>
  );
}

/**
 * The plan the firm has now (parity ID-057), at the foot of the menu: its name read as data, never written in the code,
 * and, while the firm buys nothing, the way to the plans. It opens "Plano e pagamentos".
 */
function PlanIndicator({ name, source }: { name: string; source: string | null }) {
  return (
    <Link
      href="/settings/plano"
      aria-label={say("frame.plan_label", { plan: name })}
      className="border-grey-100 hover:border-grey-300 text-text-primary hover:text-text-primary flex flex-col gap-0.5 rounded-md border px-3 py-2.5 no-underline"
    >
      <span className="text-text-primary text-sm font-bold">{say("frame.plan", { plan: name })}</span>
      {source === "subscription" ? null : (
        <span className="text-text-muted text-xs font-semibold">{say("frame.plans")}</span>
      )}
    </Link>
  );
}

const TIME = new Intl.DateTimeFormat(LOCALE, { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });

/**
 * The band of a support visit (parity OP-017), on every page while it lasts: whose account, that nothing is saved,
 * when it ends and the way out, which takes the operator back to the firm's dossier.
 */
function VisitBand({ name, firm, endsAt }: { name: string; firm: string; endsAt: Date | null }) {
  return (
    <div className="px-4 pt-4 md:px-8">
      <div
        role="status"
        className="border-warning bg-warning-tint flex flex-wrap items-center justify-between gap-3 rounded-md border px-4 py-3"
      >
        <span className="text-text-primary flex min-w-0 items-center gap-2.5 text-sm font-semibold">
          <LifebuoyIcon size={20} className="text-warning-dark shrink-0" aria-hidden />
          <span>
            {operatorWords("visit.banner", { name, firm })}
            {endsAt ? ` ${operatorWords("visit.until", { time: TIME.format(endsAt) })}.` : null}
          </span>
        </span>
        <form action={endVisitAction}>
          <button
            type="submit"
            className="border-grey-300 bg-background-paper text-text-primary hover:bg-grey-25 h-10 rounded-md border px-4 text-sm font-semibold"
          >
            {operatorWords("visit.end")}
          </button>
        </form>
      </div>
    </div>
  );
}

const MENU_LINK =
  "text-text-primary hover:bg-grey-25 hover:text-text-primary flex h-10 w-full items-center rounded-md px-2 text-left text-sm font-semibold no-underline";

/**
 * The person's menu (parity ID-012): their name, their profile, the light or the dark, where OneJur's own people answer
 * when the platform gave a channel (ID-069), and signing out on this device; a native disclosure, no script.
 */
async function UserMenu({ name, photo, support }: { name: string; photo: string | null; support: Frame["support"] }) {
  const dark = themeFrom((await cookies()).get(THEME_COOKIE)?.value) === "dark";
  return (
    <details className="relative">
      <summary
        aria-label={say("frame.account")}
        className="flex cursor-pointer list-none rounded-full [&::-webkit-details-marker]:hidden"
      >
        <Avatar name={name} src={photo ? `/api/arquivos/${photo}` : null} />
      </summary>
      <div className="border-grey-100 bg-background-paper absolute right-0 z-20 mt-2 flex w-56 flex-col gap-2 rounded-md border p-3 shadow-lg">
        <span className="text-text-primary truncate text-sm font-semibold">{name}</span>
        <Link href="/settings" className={MENU_LINK}>
          {say("frame.profile")}
        </Link>
        <form action={switchThemeAction}>
          <button type="submit" className={MENU_LINK}>
            {say(dark ? "frame.light" : "frame.dark")}
          </button>
        </form>
        {support.whatsapp ? (
          <a href={`https://wa.me/${support.whatsapp}`} target="_blank" rel="noreferrer" className={MENU_LINK}>
            {say("frame.support_whatsapp")}
          </a>
        ) : null}
        {support.email ? (
          <a href={`mailto:${support.email}`} className={MENU_LINK}>
            {say("frame.support_email")}
          </a>
        ) : null}
        <form action={signOutAction}>
          <button type="submit" className={MENU_LINK}>
            {say("frame.sign_out")}
          </button>
        </form>
      </div>
    </details>
  );
}

export default async function CascaLayout({ children, gaveta }: { children: ReactNode; gaveta: ReactNode }) {
  const claims = await currentClaims();
  if (!claims) redirect("/entrar");
  const read = await readFrame(claims).catch(() => null);
  const target = gateFor(read?.viewer ?? null, (await headers()).get("x-path") ?? "/inicio");
  if (target) redirect(target);
  const viewer = read?.viewer ?? null;
  const marks = read?.marks ?? null;
  const config = browserConfig();
  const session = config ? await (await authClient())?.auth.getSession() : null;
  const note = read ? null : say("frame.unreadable");
  return (
    <LiveRoot
      url={config?.url ?? null}
      publishableKey={config?.publishableKey ?? null}
      token={session?.data.session?.access_token ?? null}
      org={viewer?.org_id ?? null}
      always={FRAME_TOPICS}
      initial={{ firm: marks?.firm ?? {}, worker_late: marks?.worker_late ?? false, platform: marks?.platform ?? 0 }}
      renderedAt={renderedNow()}
    >
      <Shell
        brand={<Logo />}
        menu={
          <Menu
            books={readsBooks(viewer?.books)}
            numbers={viewer?.numbers === true}
            control={viewer?.control === true}
          />
        }
        menuFoot={
          read?.frame.planName ? <PlanIndicator name={read.frame.planName} source={read.frame.planSource} /> : null
        }
        menuLabel={say("menu")}
        skipLabel={say("skip")}
        header={
          <Header
            firmName={read?.frame.firmName ?? null}
            personName={read?.frame.personName ?? null}
            personPhoto={read?.frame.personPhoto ?? null}
            waiting={viewer?.waiting ?? 0}
            waitingLate={viewer?.waiting_late ?? 0}
            bellNew={read?.frame.bellNew ?? 0}
            support={read?.frame.support ?? {}}
            booksAdd={operatesBooks(viewer?.books) && viewer?.books_open === true}
          />
        }
        notices={
          <>
            <Announcements
              items={read?.frame.announcements ?? []}
              canDismiss={!viewer?.visit}
              words={{
                label: say("announcement.label"),
                open: say("announcement.open"),
                dismiss: say("announcement.dismiss"),
                failed: say("announcement.failed"),
              }}
            />
            {viewer?.visit ? (
              <VisitBand
                name={read?.frame.personName ?? ""}
                firm={read?.frame.firmName ?? ""}
                endsAt={viewer.visit_ends_at}
              />
            ) : null}
            {marks?.worker_late ? (
              <div className="px-4 pt-4 md:px-8">
                <Notice tone="warning" icon={<ClockIcon size={18} />}>
                  {say("worker_late")}
                </Notice>
              </div>
            ) : null}
          </>
        }
      >
        {note ? <Notice tone={read ? "info" : "error"}>{note}</Notice> : children}
      </Shell>
      {note ? null : gaveta}
    </LiveRoot>
  );
}
