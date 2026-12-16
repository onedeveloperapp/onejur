// An audio a client sent in a conversation, heard (parity AT-012, AT-019; D26; the user, 2026-12-16): by the version of
// caso.relato.transcricao, whose provider hears audio (Gemini), so OneJur's turn reads what the person said instead of
// "[audio]". One the model cannot take (unread, past the size it hears inline, or no answer) is kept as not heard, and
// the turn goes on saying so; a provider that is down holds the work without spending its tries (runForJob).
import type { TransactionSql } from "postgres";
import { runForJob } from "../../../infra/ai.ts";
import { objectReader, storeFailure } from "../../../infra/storage.ts";
import { DeferError, type Handler } from "../../../infra/worker/types.ts";

/** The task that hears an audio: the same version that hears the client's account. */
export const AUDIO_TASK = "caso.relato.transcricao";

/** An audio the model hears inline: a voice message of the WhatsApp is far below it. */
const AUDIO_MOST_BYTES = 20 * 1024 * 1024;

interface AudioTarget {
  org_id: string;
  conversation_id: string;
  bucket: string;
  path: string;
  mime: string;
  bytes: number | string;
  file_state: "reserved" | "stored" | "rejected";
}

/** The type without its parameters ("audio/ogg; codecs=opus" is "audio/ogg"), as the providers take it. */
export const audioMime = (mime: string): string => mime.split(";")[0]!.trim().toLowerCase() || "audio/ogg";

const heard = (id: string, outcome: "ready" | "failed", text: string | null) => async (tx: TransactionSql) => {
  await tx`select worker.audio_transcribed(${id}::uuid, ${outcome}, ${text})`;
};

export const transcribeAudio: Handler = async (ctx) => {
  const id = ctx.job.key;
  const [row] = await ctx.sql<{ t: AudioTarget | null }[]>`select worker.audio_transcribe_target(${id}::uuid) as t`;
  const target = row?.t;
  if (!target) return;
  if (target.file_state === "reserved") throw new DeferError("file_measuring", new Date(Date.now() + 2_000));
  if (target.file_state === "rejected" || Number(target.bytes) > AUDIO_MOST_BYTES) return heard(id, "failed", null);
  const read = await objectReader(target.bucket).read(target.path, ctx.signal);
  if (!read.ok && read.code === "not_found") return heard(id, "failed", null);
  if (!read.ok) throw storeFailure(read.code);
  const result = await runForJob(ctx, {
    orgId: target.org_id,
    task: AUDIO_TASK,
    input: { message: id },
    messages: [
      {
        role: "user",
        content: "Transcreva o áudio.",
        attachments: [
          { kind: "audio", mime: audioMime(target.mime), dataBase64: Buffer.from(read.bytes).toString("base64") },
        ],
      },
    ],
    subjectType: "message",
    subjectId: id,
    requestedBy: null,
  });
  if (result.kind !== "finished" && result.kind !== "replayed") {
    ctx.log("audio_unheard", { message: id, code: result.code });
    return heard(id, "failed", null);
  }
  const text = typeof result.output.texto === "string" ? result.output.texto.trim() : "";
  ctx.log("audio_heard", { message: id, chars: text.length });
  return heard(id, text ? "ready" : "failed", text || null);
};
