# @onejur/rules

The pure rules of OneJur's domain (CLAUDE.md, rule 1): no I/O, no clock of their own, no framework. The backend runs a rule and keeps what it decided with the rule's version; SQL keeps isolation, constraints and audit, and checks only the shape of what was stored. The AI never decides a rule. They came from the old ONE (`docs/PLANO.md` 6, the table of what is carried), each when its phase needs it.

| Export        | What it decides                                                                                                                                                                                                                       | Since |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| `./cnj`       | The unique number of a lawsuit (Resolução CNJ 65/2008): read with or without the mask, its check digits (Annex VIII), written as courts print it, composed for fixtures                                                               | F2.5  |
| `./publicity` | What a message or a template says that the bar's rules on advertising weigh (Provimento 205/2021, `publicidade-v1`): a promise of a result, a price, pressure to decide now; and the vendor's limits of a template                    | F2.5  |
| `./reply`     | An answer of the AI to a client by the rules of writing: no dash, no exclamation mark, no emoji, single spaces, a ceiling                                                                                                             | F2.5  |
| `./areas`     | The area of the law a lawsuit is of, by its court, its class and its kind (`areas-v1`): what the import of a portfolio and the setup's proposal of areas read; a lawsuit whose court and class say none is left untold, never guessed | F3    |
| `./reading`   | What a reading of a document gives a form once it passes the form's own checks: a person from an identity or a proof of address, a filing's receipt, a cost's receipt; the marks of what was read                                     | F2.5  |

## Rules

- **A finding is never a decision.** `checkMessage` and `checkTemplate` say what to look at: OneJur never sends an answer of its own that they flag, and a person sees what they flag before sending.
- **A reading decides nothing.** What does not pass a form's checks is left out, never written as read; the marks keep the document and its kind, never a value.
- **Fixtures hold invented people only**: the CPFs every manual uses as an example, lawsuits of the year 2099 made by `composeCnj`.
- `npm test -w @onejur/rules` runs every test on `node --experimental-strip-types`; `packages/tsconfig.adapters.json` types them.
