// The firm's ready answers (parity AT-056; docs/PLANO.md F4, /settings/mensagens): the texts the team writes always,
// each by its shortcut, called with "/" in a conversation; kept or changed in the side panel, or taken out from the
// row's "⋯", by any person of the firm, the outcome said above the list.
import { ChatTextIcon, DotsThreeIcon, XIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import {
  atendimentoRefusals,
  atendimentoWords as t,
  readQuickReplies,
} from "../../../../../domains/atendimento/index.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { ActsMenu } from "../../../../../ui/acts-menu.tsx";
import { Card } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { EmptyState } from "../../../../../ui/empty-state.tsx";
import { Notice } from "../../../../../ui/notice.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { removeQuickReplyAction } from "./actions.ts";
import { ReplyForm, type ReplyWords } from "./reply-form.tsx";

export const metadata = { title: t("quick.title") };

const CLOSE_ICON = <XIcon size={22} aria-hidden />;

function words(open: string, title: string): ReplyWords {
  return {
    open,
    title,
    close: t("quick.close"),
    shortcut: t("quick.shortcut"),
    shortcutHint: t("quick.shortcut_hint"),
    body: t("quick.body"),
    save: t("quick.add"),
    saving: t("quick.saving"),
    failed: t("error.failed"),
    errors: atendimentoRefusals(["shortcut_invalid", "shortcut_taken", "reply_invalid", "reply_not_found"]),
  };
}

export default async function QuickRepliesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const asked = (await searchParams).feito;
  const header = <PageHeader title={t("quick.title")} hint={t("quick.hint")} />;
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readQuickReplies(claims).catch(() => null);
  if (!read || !read.viewer.ok || !read.quick) {
    return (
      <>
        {header}
        <CardFailed what={t("quick.what")} />
      </>
    );
  }
  const { replies } = read.quick;
  const kept = typeof asked === "string" ? (replies.find((reply) => reply.id === asked) ?? null) : null;
  const confirm = {
    back: t("quick.cancel"),
    confirm: t("quick.remove"),
    save: t("quick.add"),
    working: t("quick.saving"),
    failed: t("error.failed"),
    errors: atendimentoRefusals(["reply_not_found"]),
  };
  const newReply = (
    <ReplyForm reply={null} words={words(t("quick.new"), t("quick.new"))} closeIcon={CLOSE_ICON} variant="outline" />
  );
  return (
    <>
      {header}
      {kept ? (
        <Notice tone="success">
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>{t("quick.kept", { shortcut: kept.shortcut })}</span>
            <Link href="/settings/mensagens" scroll={false} className="text-primary font-semibold">
              {t("quick.close")}
            </Link>
          </span>
        </Notice>
      ) : null}
      <Card>
        {replies.length === 0 ? (
          <EmptyState
            icon={<ChatTextIcon size={32} />}
            title={t("quick.empty_title")}
            line={t("quick.empty_line")}
            action={newReply}
          />
        ) : (
          <>
            <ul className="m-0 flex list-none flex-col p-0">
              {replies.map((reply) => (
                <li
                  key={reply.id}
                  className="border-grey-100 flex flex-col gap-2 border-t py-3 first:border-t-0 first:pt-0"
                >
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-text-primary min-w-0 font-semibold [overflow-wrap:anywhere]">
                      /{reply.shortcut}
                    </span>
                    <span className="flex items-center gap-1">
                      <ReplyForm
                        reply={reply}
                        words={words(t("quick.edit"), t("quick.edit_title", { shortcut: reply.shortcut }))}
                        closeIcon={CLOSE_ICON}
                      />
                      <ActsMenu
                        label={t("quick.acts", { shortcut: reply.shortcut })}
                        icon={<DotsThreeIcon size={22} weight="bold" aria-hidden />}
                        acts={[
                          {
                            key: `remove-${reply.id}`,
                            label: t("quick.remove"),
                            title: t("quick.remove_title", { shortcut: reply.shortcut }),
                            line: t("quick.remove_line"),
                            run: removeQuickReplyAction.bind(null, reply.id),
                          },
                        ]}
                        words={confirm}
                      />
                    </span>
                  </span>
                  <p className="text-text-secondary-dark m-0 text-sm [overflow-wrap:anywhere] whitespace-pre-line">
                    {reply.body}
                  </p>
                </li>
              ))}
            </ul>
            <span>{newReply}</span>
          </>
        )}
      </Card>
      <LiveTopics topics={["conversas"]} />
    </>
  );
}
