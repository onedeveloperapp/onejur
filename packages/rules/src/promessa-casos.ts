/**
 * The cases of the check of a promise (./promessa), each text with the words that promise in it or null: the rule's
 * own test reads them, and the seam test runs the database's private.promise_in over the same, so the screen and the
 * database never disagree on a text.
 */
export const PROMISE_CASES: readonly (readonly [string, string | null])[] = [
  // Promises.
  ["Garantimos a indenização.", "Garantimos"],
  ["Eu garanto que o senhor recebe.", "garanto"],
  ["Podemos garantir o resultado do seu caso.", "Podemos garantir"],
  ["Damos garantia de resultado.", "garantia de resultado"],
  ["A indenização é garantida.", "indenização é garantida"],
  ["É causa ganha.", "causa ganha"],
  ["O ganho é certo.", "ganho é certo"],
  ["Ganho certo para quem tem os documentos.", "Ganho certo"],
  ["Indenização certa em poucos meses.", "Indenização certa"],
  ["Risco zero para o cliente.", "Risco zero"],
  ["Você entra sem risco.", "sem risco"],
  ["Com certeza você vai receber.", "Com certeza você vai receber"],
  ["O senhor vai ganhar.", "O senhor vai ganhar"],
  ["Desse jeito, vai ganhar a causa.", "vai ganhar a causa"],
  ["Você vai receber R$ 10 mil.", "vai receber R$"],
  ["Os passageiros vão receber a indenização.", "vão receber a indenização"],
  ["Temos 100% de sucesso.", "100% de sucesso"],
  ["Chance de 100% nas causas de voo.", "Chance de 100%"],
  ["O processo termina em 6 meses.", "O processo termina em 6"],
  ["O cliente recebe em 30 dias.", "recebe em 30 dias"],
  ["Não garantimos o prazo, mas garantimos o resultado.", "garantimos"],
  // Not promises: a question, a promise denied, a word that merely shares a root.
  ["É causa ganha?", null],
  ["Quanto tempo dura o processo?", null],
  ["Não garantimos resultado, porque a decisão é do juiz.", null],
  ["Ninguém pode garantir o resultado de um processo.", null],
  ["Nenhum escritório pode garantir o valor.", null],
  ["Não é possível dizer que é causa ganha.", null],
  ["Nunca dizemos que a causa é ganha.", null],
  ["Não existe causa sem risco.", null],
  ["A garantia de emprego da gestante vale até cinco meses depois do parto.", null],
  ["Você vai receber o link para assinar a procuração.", null],
  ["Atendimento 100% online.", null],
  ["Sem entrada + 30% sobre o proveito econômico do êxito.", null],
  ["O prazo depende do Judiciário.", null],
  ["", null],
];
