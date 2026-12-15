// The handlers of the books' work (docs/PLANO.md 4.5, F10), each part's in handlers.<part>.ts.
import type { Handler } from "../../../infra/worker/types.ts";
import { handlers as contas } from "./handlers.contas.ts";
import { handlers as dinheiro } from "./handlers.dinheiro.ts";
import { handlers as extrato } from "./handlers.extrato.ts";
import { handlers as relatorios } from "./handlers.relatorios.ts";

export const handlers: Record<string, Handler> = { ...extrato, ...contas, ...dinheiro, ...relatorios };
