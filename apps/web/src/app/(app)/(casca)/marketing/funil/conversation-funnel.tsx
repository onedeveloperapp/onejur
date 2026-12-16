// The Funil on the contact's card of the attendance (parity MK-011, MK-016): one line per area with where the
// person's card stands (its stage, the case it became, or that it was lost, for the silence when the Remarketing lost
// it), each opening that card on the Funil, where its loss is undone. The attendance's page mounts this piece where its
// contact's card is (the attendance itself is F4's): `<ConversationFunnel conversationId={...} />`. Its own read: when
// it fails, only this piece says so; a conversation with no card draws nothing, so the contact's card keeps no place
// for the Funil.
import { FunnelIcon } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { funnelHref, marketingWords as t, readConversationFunnel } from "../../../../../domains/marketing/index.ts";
import { currentClaims } from "../../../../../infra/session.ts";
import { CardFailed } from "../../../../../ui/card-failed.tsx";

export async function ConversationFunnel({ conversationId }: { conversationId: string }) {
  const claims = await currentClaims();
  if (!claims) return null;
  const read = await readConversationFunnel(claims, conversationId).catch(() => null);
  if (!read?.viewer.ok || !read.lines) {
    return <CardFailed title={t("contact.title")} what={t("page.what")} className="border-0 p-0" />;
  }
  if (read.lines.length === 0) return null;
  return (
    <section className="flex flex-col gap-2" aria-label={t("contact.title")}>
      <h3 className="text-text-primary-dark flex items-center gap-2 text-sm font-bold">
        <FunnelIcon size={18} aria-hidden />
        {t("contact.title")}
      </h3>
      <ul className="m-0 flex list-none flex-col gap-1 p-0 text-sm">
        {read.lines.map((line) => (
          <li key={line.card_id} className="flex items-baseline justify-between gap-3">
            <Link
              className="text-primary min-w-0 truncate font-semibold"
              aria-label={t("contact.card", { area: line.area })}
              href={funnelHref({ area: line.area_id, month: null, card: line.card_id, stages: false })}
            >
              {line.area}
            </Link>
            <span className="text-text-muted shrink-0 text-xs">
              {line.outcome === "won"
                ? line.case_number
                  ? t("card.case", { number: line.case_number })
                  : t("contact.won")
                : line.outcome === "lost"
                  ? line.followup?.state === "lost"
                    ? t("contact.lost_silence")
                    : t("contact.lost")
                  : line.stage}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
