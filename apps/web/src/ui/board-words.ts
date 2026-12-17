// The board's words (docs/PLANO.md 4.6), said on the server from the kit's catalog and handed to the island that draws
// the board, which fills the card's and the column's names itself.
import type { BoardWords } from "./board.tsx";
import { template } from "./words.ts";

export function boardWords(): BoardWords {
  return {
    moveTo: template("board.move_to"),
    moved: template("board.moved"),
    refused: template("board.refused"),
    empty: template("board.empty"),
    menu: template("board.menu"),
    moreLeft: template("board.more_left"),
    moreRight: template("board.more_right"),
  };
}
