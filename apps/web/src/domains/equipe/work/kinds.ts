// The kinds of work of the team (docs/PLANO.md 4.5, F11). Data only: read by the generator of ops.job_kinds, each
// part declaring its own in kinds.<part>.ts.
import type { KindDeclaration } from "../../../infra/worker/types.ts";
import { kinds as pessoas } from "./kinds.pessoas.ts";
import { kinds as vagas } from "./kinds.vagas.ts";

export const kinds: readonly KindDeclaration[] = [...pessoas, ...vagas];
