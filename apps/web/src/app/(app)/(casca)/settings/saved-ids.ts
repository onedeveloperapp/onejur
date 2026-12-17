// The ids a side panel of the settings announces when it saves, and its card listens to (saved-note.tsx): a plain
// module, so the server pages and the client panels read the same names.
export const SAVED = {
  office: "escritorio:dados",
  payer: "plano:quem-paga",
  registration: "atuacao:inscricao",
  decision: (key: string) => `autonomia:${key}`,
} as const;
