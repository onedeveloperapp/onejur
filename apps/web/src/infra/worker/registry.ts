// Every kind the worker build knows, from each domain's declarations and handlers. A kind declared without a
// handler, or a handler without a declaration, is a build error the test catches.
import { handlers as agendaHandlers } from "../../domains/agenda/work/handlers.ts";
import { kinds as agendaKinds } from "../../domains/agenda/work/kinds.ts";
import { handlers as atendimentoHandlers } from "../../domains/atendimento/work/handlers.ts";
import { kinds as atendimentoKinds } from "../../domains/atendimento/work/kinds.ts";
import { handlers as bibliotecaHandlers } from "../../domains/biblioteca/work/handlers.ts";
import { kinds as bibliotecaKinds } from "../../domains/biblioteca/work/kinds.ts";
import { handlers as casosHandlers } from "../../domains/casos/work/handlers.ts";
import { kinds as casosKinds } from "../../domains/casos/work/kinds.ts";
import { handlers as copiasHandlers } from "../../domains/copias/work/handlers.ts";
import { kinds as copiasKinds } from "../../domains/copias/work/kinds.ts";
import { kinds as documentosKinds } from "../../domains/documentos/work/kinds.ts";
import { handlers as iaHandlers } from "../../domains/ia/work/handlers.ts";
import { kinds as iaKinds } from "../../domains/ia/work/kinds.ts";
import { handlers as escritorioHandlers } from "../../domains/escritorio/work/handlers.ts";
import { kinds as escritorioKinds } from "../../domains/escritorio/work/kinds.ts";
import { handlers as documentosHandlers } from "../../domains/documentos/work/handlers.ts";
import { kinds as identidadeKinds } from "../../domains/identidade/work/kinds.ts";
import { handlers as identidadeHandlers } from "../../domains/identidade/work/handlers.ts";
import { kinds as plataformaKinds } from "../../domains/plataforma/work/kinds.ts";
import { handlers as plataformaHandlers } from "../../domains/plataforma/work/handlers.ts";
import { handlers as tribunaisHandlers } from "../../domains/tribunais/work/handlers.ts";
import { kinds as tribunaisKinds } from "../../domains/tribunais/work/kinds.ts";
import { handlers as financeiroHandlers } from "../../domains/financeiro/work/handlers.ts";
import { kinds as financeiroKinds } from "../../domains/financeiro/work/kinds.ts";
import { handlers as tarefasHandlers } from "../../domains/tarefas/work/handlers.ts";
import { kinds as tarefasKinds } from "../../domains/tarefas/work/kinds.ts";
import { handlers as gestaoHandlers } from "../../domains/gestao/work/handlers.ts";
import { kinds as gestaoKinds } from "../../domains/gestao/work/kinds.ts";
import { handlers as equipeHandlers } from "../../domains/equipe/work/handlers.ts";
import { kinds as equipeKinds } from "../../domains/equipe/work/kinds.ts";
import { handlers as trabalhoHandlers } from "../../domains/trabalho/work/handlers.ts";
import { kinds as trabalhoKinds } from "../../domains/trabalho/work/kinds.ts";
import { handlers as marketingHandlers } from "../../domains/marketing/work/handlers.ts";
import { kinds as marketingKinds } from "../../domains/marketing/work/kinds.ts";
import type { Handler, KindDeclaration, WorkerKind } from "./types.ts";

const domains: readonly { kinds: readonly KindDeclaration[]; handlers: Record<string, Handler> }[] = [
  { kinds: plataformaKinds, handlers: plataformaHandlers },
  { kinds: documentosKinds, handlers: documentosHandlers },
  { kinds: identidadeKinds, handlers: identidadeHandlers },
  { kinds: escritorioKinds, handlers: escritorioHandlers },
  { kinds: iaKinds, handlers: iaHandlers },
  { kinds: casosKinds, handlers: casosHandlers },
  { kinds: atendimentoKinds, handlers: atendimentoHandlers },
  { kinds: bibliotecaKinds, handlers: bibliotecaHandlers },
  { kinds: tribunaisKinds, handlers: tribunaisHandlers },
  { kinds: agendaKinds, handlers: agendaHandlers },
  { kinds: copiasKinds, handlers: copiasHandlers },
  { kinds: trabalhoKinds, handlers: trabalhoHandlers },
  { kinds: financeiroKinds, handlers: financeiroHandlers },
  { kinds: tarefasKinds, handlers: tarefasHandlers },
  { kinds: gestaoKinds, handlers: gestaoHandlers },
  { kinds: equipeKinds, handlers: equipeHandlers },
  { kinds: marketingKinds, handlers: marketingHandlers },
];

export function registry(): WorkerKind[] {
  const out: WorkerKind[] = [];
  for (const domain of domains) {
    for (const declaration of domain.kinds) {
      const handler = domain.handlers[declaration.kind];
      if (!handler) throw new Error(`The kind ${declaration.kind} has no handler.`);
      out.push({ ...declaration, handler });
    }
    for (const name of Object.keys(domain.handlers)) {
      if (!domain.kinds.some((k) => k.kind === name)) throw new Error(`The handler ${name} has no declaration.`);
    }
  }
  return out;
}
