"use server";

// The operator writes a new version of a task's text (parity IA-029): the form's fields as typed, the schema parsed
// here; a refusal for a schema that lost what the code reads says which keys, read against the texts in force.
import { revalidatePath } from "next/cache";
import {
  EFFORTS,
  lostAgainstInForce,
  readAiTask,
  writePromptVersion,
  type Effort,
} from "../../../../../../domains/ia/index.ts";
import { currentClaims } from "../../../../../../infra/session.ts";

export interface TextFormState {
  code: string | null;
  version: number | null;
  lost: string[];
}

function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}

export async function writeTextAction(task: string, _previous: TextFormState, form: FormData): Promise<TextFormState> {
  const refused = (code: string, lost: string[] = []): TextFormState => ({ code, version: null, lost });
  let schema: unknown;
  try {
    schema = JSON.parse(text(form, "schema"));
  } catch {
    return refused("schema_invalid");
  }
  if (!schema || typeof schema !== "object" || Array.isArray(schema)) return refused("schema_invalid");
  const target = text(form, "target");
  const effort = text(form, "effort");
  const tokens = Number(text(form, "maxTokens").trim());
  if (!Number.isInteger(tokens)) return refused("max_tokens_invalid");
  const written = await writePromptVersion({
    task,
    module: target === "" ? null : target,
    provider: text(form, "provider") === "gemini" ? "gemini" : "anthropic",
    model: text(form, "model").trim().toLowerCase(),
    effort: EFFORTS.includes(effort as Effort) ? (effort as Effort) : null,
    maxTokens: tokens,
    systemPrompt: text(form, "prompt"),
    outputSchema: schema as Record<string, unknown>,
    note: text(form, "note").trim(),
  });
  if (!written.ok) {
    if (written.code !== "schema_lost") return refused(written.code);
    const claims = await currentClaims();
    const page = claims ? await readAiTask(claims, task).catch(() => null) : null;
    return refused("schema_lost", page ? lostAgainstInForce(page, schema) : []);
  }
  revalidatePath(`/admin/ia/tarefas/${task}`);
  revalidatePath("/admin/ia");
  return { code: null, version: written.data.version, lost: [] };
}
