// The operator's acts on the copies (parity OP-033): a copy now, through the queue the copies' process takes, and the
// download link of a dump kept outside, signed for an hour with a key that reads (the object is encrypted to the
// owner's disaster key and the drill's). Each in the operator's transaction, audited there; a link that could not be
// signed rolls its audit back.
import { z } from "zod";
import { operatorAction } from "../../infra/action.ts";
import { DatabaseRefusal } from "../../infra/db.ts";
import { backupLinks } from "../../infra/storage.ts";

/** How long a download link opens the copy. */
export const LINK_SECONDS = 3600;

/** "Fazer uma cópia agora": the nightly dump queued now, unless one already waits. */
export const backupNow = operatorAction(z.object({}), async (_input, { tx }) => {
  const [row] = await tx<{ r: { outcome: "queued" | "waiting"; up: boolean } }[]>`select admin.backup_now() as r`;
  return { outcome: row?.r.outcome ?? "queued", up: row?.r.up ?? false };
});

/** The link of one dump kept outside, for an hour. */
export const backupLink = operatorAction(z.object({ run: z.number().int().positive() }), async (input, { tx }) => {
  const [row] = await tx<{ link: { object_key: string; name: string } }[]>`
    select admin.backup_link(${input.run}::bigint) as link`;
  if (!row) throw new DatabaseRefusal("backup_not_found");
  const signed = await backupLinks().signDownload(row.link.object_key, LINK_SECONDS, row.link.name);
  if (!signed.ok) throw new DatabaseRefusal("link_unavailable");
  return { url: signed.url };
});
