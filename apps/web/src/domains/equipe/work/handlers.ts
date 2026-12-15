// The handlers of the team's work (docs/PLANO.md 4.5, F11), each part's in handlers.<part>.ts.
import type { Handler } from "../../../infra/worker/types.ts";
import { handlers as pessoas } from "./handlers.pessoas.ts";
import { handlers as vagas } from "./handlers.vagas.ts";

export const handlers: Record<string, Handler> = { ...pessoas, ...vagas };
