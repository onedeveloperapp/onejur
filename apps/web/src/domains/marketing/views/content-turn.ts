// Whose turn a piece of the Conteúdo is, and the colour of its dot, the same on the board and on the Hoje. Apart from
// the rules so the board's island takes only this.
export type ContentTurn = "person" | "onejur" | "done";

export const TURN_DOT: Record<ContentTurn, string> = {
  person: "bg-warning",
  onejur: "bg-primary",
  done: "bg-success",
};
