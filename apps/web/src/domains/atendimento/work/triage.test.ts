// The triage by an area's script (parity AT-029): the kind asked first, the questions one by one by their number, the
// firm's table deciding (an answer "não atendemos" ends it with the refusal, "uma pessoa decide" calls a person), the
// name and the offer, "Quero seguir" opening the case with the kind and the version of the script, and a reply not
// understood twice calling a person. Numbers only, so the AI is never asked.
import { describe, expect, it } from "vitest";
import type { JobContext } from "../../../infra/worker/types.ts";
import { nameOfReply, triageAnswer, triageStart, type IntakeState, type TriageArea } from "./triage.ts";

const content = {
  tipos: [
    { chave: "divorcio", nome: "Divórcio consensual", documentos: [], pecas: [] },
    { chave: "pensao", nome: "Pensão alimentícia", documentos: [], pecas: [] },
  ],
  perguntas: [
    {
      chave: "bens",
      texto: "Há bens a dividir?",
      tipos: ["divorcio"],
      opcoes: [
        { chave: "nao", texto: "Não", criterio: "segue" },
        { chave: "exterior", texto: "Sim, no exterior", criterio: "pessoa" },
      ],
    },
    {
      chave: "cidade",
      texto: "Mora em Goiás?",
      tipos: [],
      opcoes: [
        { chave: "sim", texto: "Sim", criterio: "segue" },
        { chave: "nao", texto: "Não", criterio: "nao_atendemos" },
      ],
    },
  ],
  etapas: [],
  tarefas: [],
  honorarios: "Os honorários são combinados na primeira conversa.",
  duvidas: "",
  recusa: "",
  tribunais: [],
  sensiveis: [],
};
const area: TriageArea = { id: "a1", nome: "Família", script: { id: "s1", content } };
const ctx = {} as JobContext;
const answer = (state: IntakeState, said: string) =>
  triageAnswer(ctx, { orgId: "o", conversation: "c", state, area, treatment: "voce", said, messages: [] });

describe("the triage by an area's script", () => {
  it("asks the kind first, then the questions one by one", async () => {
    const start = triageStart(area, "voce", "Olá. Aqui é o assistente virtual do escritório Exemplo.");
    expect(start?.reply).toMatch(/^Olá\. Aqui é o assistente/u);
    expect(start?.reply).toContain("1. Divórcio consensual");
    expect(start?.state?.asked).toBe("tipo");
    const bens = await answer(start!.state!, "1");
    expect(bens.reply).toContain("Há bens a dividir?");
    const cidade = await answer(bens.state!, "1");
    expect(cidade.reply).toContain("Mora em Goiás?");
    const name = await answer(cidade.state!, "1");
    expect(name.reply).toBe("Para seguir, qual é o seu nome completo?");
    const offer = await answer(name.state!, "Meu nome é Maria da Silva Teste");
    expect(offer.state?.nome).toBe("Maria da Silva Teste");
    expect(offer.reply).toContain("Os honorários são combinados na primeira conversa.");
    const opened = await answer(offer.state!, "1");
    expect(opened.openCase).toEqual({ name: "Maria da Silva Teste", caseType: "Divórcio consensual", scriptId: "s1" });
    expect(opened.state).toBeNull();
    expect(opened.end).toBeUndefined();
    const later = await answer(offer.state!, "3");
    expect(later.state).toBeNull();
    expect(later.end).toBe("not_now");
  });

  it("ends with the firm's refusal, or calls a person, by the firm's table", async () => {
    const start = triageStart(area, "voce", "Olá.")!;
    const pensao = await answer(start.state!, "2");
    const declined = await answer(pensao.state!, "2");
    expect(declined.reply).toContain("o escritório não vai poder cuidar deste caso de Família");
    expect(declined.state).toBeNull();
    expect(declined.end).toBe("declined");
    const bens = await answer(start.state!, "1");
    const abroad = await answer(bens.state!, "2");
    const person = await answer(abroad.state!, "1");
    expect(person.callTeam).toContain("uma pessoa do escritório decida");
    expect(person.end).toBeUndefined();
  });

  it("asks again once, then calls a person", async () => {
    const start = triageStart(area, "voce", "Olá.")!;
    const name: IntakeState = { ...start.state!, etapa: "nome", asked: "nome" };
    const again = await answer(name, "maria");
    expect(again.reply).toContain("Não entendi a resposta.");
    const twice = await answer(again.state!, "123");
    expect(twice.callTeam).toBeTruthy();
  });

  it("reads a full name, never a number or a single word", () => {
    expect(nameOfReply("me chamo Paulo Teste.")).toBe("Paulo Teste");
    expect(nameOfReply("Paulo")).toBeNull();
    expect(nameOfReply("Paulo 2")).toBeNull();
  });
});
