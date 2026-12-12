// A media a client sent, fetched and kept among the firm's files (parity AT-012, AT-034): from the vendor by its id
// (the simulator's bytes from the path it kept them under), reserved before its bytes are written, then joined to the
// case where OneJur had asked a document (worker.media_stored). A media the vendor no longer has is said gone; one it
// could not give now is tried again.
import { objectReader } from "../../../infra/storage.ts";
import { whatsappSender, type WhatsAppTarget } from "../../../infra/whatsapp.ts";
import type { Handler } from "../../../infra/worker/types.ts";

interface MediaTarget extends WhatsAppTarget {
  media: { id?: string; mimeType?: string | null; filename?: string | null };
  kind: string;
}

type Fetched =
  { kind: "fetched"; bytes: Uint8Array; mime: string } | { kind: "gone" } | { kind: "later"; detail: string };

async function fetchOf(sql: Parameters<Handler>[0]["sql"], target: MediaTarget): Promise<Fetched> {
  const id = target.media.id ?? "";
  if (target.provider === "simulator") {
    if (!id.startsWith("sim:")) return { kind: "gone" };
    const read = await objectReader().read(id.slice(4));
    if (!read.ok) return read.code === "not_found" ? { kind: "gone" } : { kind: "later", detail: read.code };
    return { kind: "fetched", bytes: read.bytes, mime: target.media.mimeType ?? "application/octet-stream" };
  }
  const access = await whatsappSender(sql, target, "fetch_media");
  if (access.kind === "refused") return { kind: "later", detail: access.code };
  return access.provider.fetchMedia(id);
}

export const fetchMedia: Handler = async (ctx) => {
  const [row] = await ctx.sql<{ t: MediaTarget | null }[]>`select worker.media_target(${ctx.job.key}::uuid) as t`;
  const target = row?.t;
  if (!target) return;
  const got = await fetchOf(ctx.sql, target);
  if (got.kind === "later") throw new Error(`media_later:${got.detail}`);
  if (got.kind === "gone") {
    return async (tx) => {
      await tx`select worker.media_gone(${ctx.job.key}::uuid)`;
      ctx.log("media_gone");
    };
  }
  const mime = (target.media.mimeType || got.mime || "").toLowerCase().split(";")[0]!.trim();
  const [reserved] = await ctx.sql.begin(
    (tx) =>
      tx<{ file_id: string; path: string }[]>`
      select * from worker.media_reserve(${ctx.job.key}::uuid, ${got.bytes.length}, ${mime}, ${target.media.filename ?? null})`,
  );
  if (!reserved) {
    ctx.log("media_refused", { mime, bytes: got.bytes.length });
    return;
  }
  const written = await objectReader().write(reserved.path, got.bytes, mime);
  if (!written.ok && written.code !== "exists") throw new Error(`media_write:${written.code}`);
  return async (tx) => {
    const [done] = await tx<{ joined: boolean }[]>`
      select worker.media_stored(${ctx.job.key}::uuid, ${reserved.file_id}::uuid) as joined`;
    if (target.provider === "simulator" && (target.media.id ?? "").startsWith("sim:")) {
      await objectReader().remove([(target.media.id ?? "").slice(4)]);
    }
    ctx.log("media_stored", { joined: done?.joined === true });
  };
};
