// The firm's ready answers (parity AT-056; docs/PLANO.md F4, /settings/mensagens): the texts the team writes always,
// each by its shortcut, called with "/" in a conversation; kept, changed or removed by any person of the firm.
import { ChatTextIcon } from "@phosphor-icons/react/ssr";
import {
  atendimentoRefusals,
  atendimentoWords as t,
  readQuickReplies,
} from "../../../../../domains/atendimento/index.ts";
import { LiveTopics } from "../../../../../infra/live/live-root.tsx";
import { currentClaims } from "../../../../../infra/session.ts";
import { ConfirmButton } from "../../../../../ui/acts-menu.tsx";
import { Card, CardTitle } from "../../../../../ui/card.tsx";
import { CardFailed } from "../../../../../ui/card-failed.tsx";
import { EmptyState } from "../../../../../ui/empty-state.tsx";
import { PageHeader } from "../../../../../ui/page-header.tsx";
import { removeQuickReplyAction } from "./actions.ts";
import { ReplyForm, type ReplyWords } from "./reply-form.tsx";

export const metadata = { title: t("quick.title") };

function words(open: string): ReplyWords {
  return {
    open,
    shortcut: t("quick.shortcut"),
    shortcutHint: t("quick.shortcut_hint"),
    body: t("quick.body"),
    save: t("quick.add"),
    saving: t("quick.saving"),
    cancel: t("quick.cancel"),
    failed: t("error.failed"),
    errors: atendimentoRefusals(["shortcut_invalid", "shortcut_taken", "reply_invalid", "reply_not_found"]),
  };
}

export default async function QuickRepliesPage() {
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
  const confirm = {
    back: t("quick.cancel"),
    confirm: t("quick.remove"),
    save: t("quick.add"),
    working: t("quick.saving"),
    failed: t("error.failed"),
    errors: atendimentoRefusals(["reply_not_found"]),
  };
  return (
    <>
      {header}
      <Card>
        <CardTitle
          icon={<ChatTextIcon size={22} aria-hidden />}
          aside={replies.length > 0 ? String(replies.length) : undefined}
        >
          {t("quick.title")}
        </CardTitle>
        {replies.length === 0 ? (
          <EmptyState icon={<ChatTextIcon size={32} />} title={t("quick.empty_title")} line={t("quick.empty_line")} />
        ) : (
          <ul className="flex flex-col">
            {replies.map((reply) => (
              <li
                key={reply.id}
                className="border-grey-100 flex flex-col gap-2 border-t py-3 first:border-t-0 first:pt-0"
              >
                <span className="text-text-primary font-semibold">/{reply.shortcut}</span>
                <p className="text-text-secondary-dark m-0 text-sm whitespace-pre-line">{reply.body}</p>
                <div className="flex flex-wrap items-start gap-2">
                  <ReplyForm reply={reply} words={words(t("quick.edit"))} />
                  <ConfirmButton
                    act={{
                      key: `remove-${reply.id}`,
                      label: t("quick.remove"),
                      title: t("quick.remove"),
                      line: `/${reply.shortcut}`,
                      run: removeQuickReplyAction.bind(null, reply.id),
                    }}
                    words={confirm}
                  />
                </div>
              </li>
            ))}
          </ul>
        )}
        <ReplyForm reply={null} words={words(t("quick.new"))} />
      </Card>
      <LiveTopics topics={["conversas"]} />
    </>
  );
}
