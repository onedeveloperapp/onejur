// The frame of the logged area (docs/PLANO.md 4.6; D2, approved): the menu, the header with the firm's name, the bell
// with how many things wait for the person and the drawer it opens, and the line "o OneJur está atrasado" when the
// worker is late. One live island holds the whole area: it follows the topics the frame shows (the bell's count, the
// names), and each page adds its own. Who is not signed in, or whose session ended, is sent to sign in here, above
// every loading boundary, so the answer is a real redirect.
import { BellIcon, ClockIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { readFrame } from "../../../domains/plataforma/index.ts";
import { LiveRoot } from "../../../infra/live/live-root.tsx";
import { authClient, browserConfig, currentClaims } from "../../../infra/session.ts";
import { Avatar } from "../../../ui/avatar.tsx";
import { Badge } from "../../../ui/badge.tsx";
import { Logo } from "../../../ui/logo.tsx";
import { Notice } from "../../../ui/notice.tsx";
import { Shell } from "../../../ui/shell.tsx";
import { renderedNow } from "../../../ui/time.ts";
import { say } from "../../../ui/words.ts";
import { Menu } from "./menu.tsx";

/** The topics the frame shows: the bell's count, the firm's name and the person's. */
const FRAME_TOPICS = ["atencao", "configuracao", "equipe"] as const;

function Header({
  firmName,
  personName,
  waiting,
}: {
  firmName: string | null;
  personName: string | null;
  waiting: number;
}) {
  const label = waiting > 0 ? say("frame.bell", { count: waiting }) : say("frame.bell_none");
  return (
    <header className="border-grey-100 bg-background-paper flex items-center justify-between gap-4 border-b px-4 py-3 md:px-8 md:py-4">
      <span className="text-text-muted min-w-0 truncate text-base">{firmName}</span>
      <div className="flex shrink-0 items-center gap-3">
        <Link
          href="/espera"
          prefetch={false}
          aria-label={label}
          className="border-grey-200 bg-background-paper text-text-primary hover:bg-grey-25 hover:text-text-primary relative inline-flex size-11 items-center justify-center rounded-md border"
        >
          <BellIcon size={20} aria-hidden />
          <Badge count={waiting} corner />
        </Link>
        {personName ? <Avatar name={personName} /> : null}
      </div>
    </header>
  );
}

export default async function CascaLayout({ children, gaveta }: { children: ReactNode; gaveta: ReactNode }) {
  const claims = await currentClaims();
  if (!claims) redirect("/entrar");
  const read = await readFrame(claims).catch(() => null);
  if (read?.viewer.code === "session_ended" || read?.viewer.code === "no_session") redirect("/entrar");
  const viewer = read?.viewer ?? null;
  const marks = read?.marks ?? null;
  const config = browserConfig();
  const session = config ? await (await authClient())?.auth.getSession() : null;
  const note = !read
    ? say("frame.unreadable")
    : viewer?.code === "no_firm"
      ? say("frame.no_firm")
      : viewer?.code === "factor_due"
        ? say("frame.factor_due")
        : null;
  return (
    <LiveRoot
      url={config?.url ?? null}
      publishableKey={config?.publishableKey ?? null}
      token={session?.data.session?.access_token ?? null}
      org={viewer?.org_id ?? null}
      always={FRAME_TOPICS}
      initial={{ firm: marks?.firm ?? {}, worker_late: marks?.worker_late ?? false }}
      renderedAt={renderedNow()}
    >
      <Shell
        brand={<Logo />}
        menu={<Menu />}
        menuLabel={say("menu")}
        skipLabel={say("skip")}
        header={
          <Header
            firmName={read?.frame.firmName ?? null}
            personName={read?.frame.personName ?? null}
            waiting={viewer?.waiting ?? 0}
          />
        }
        notices={
          marks?.worker_late ? (
            <div className="px-4 pt-4 md:px-8">
              <Notice tone="warning" icon={<ClockIcon size={18} />}>
                {say("worker_late")}
              </Notice>
            </div>
          ) : null
        }
      >
        {note ? <Notice tone={read ? "info" : "error"}>{note}</Notice> : children}
      </Shell>
      {note ? null : gaveta}
    </LiveRoot>
  );
}
