// The kinds of work of the books (docs/PLANO.md 4.5, F10). Data only: read by the generator of ops.job_kinds, each part
// of the books declaring its own in kinds.<part>.ts.
import type { KindDeclaration } from "../../../infra/worker/types.ts";
import { kinds as contas } from "./kinds.contas.ts";
import { kinds as dinheiro } from "./kinds.dinheiro.ts";
import { kinds as extrato } from "./kinds.extrato.ts";
import { kinds as relatorios } from "./kinds.relatorios.ts";

export const kinds: readonly KindDeclaration[] = [...extrato, ...contas, ...dinheiro, ...relatorios];
