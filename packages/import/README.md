# @onejur/import

The import of a firm's spreadsheets (docs/PLANO.md F3, pronto 5: a portfolio imported becomes cases), read in the
browser. A spreadsheet is a firm's clients: it is read where the person chose it, and only the lines the person
confirmed go to the server, a few at a time, through the database's own functions (`api.import_*`).

| Export        | What it does                                                                                                                                          |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `./read`      | A file as a table: an Excel workbook or a text export, told by its bytes; what it is not is named (an old `.xls`, a PDF, UTF-16)                      |
| `./table`     | The headers found under a report's title, a person's choice of another line, a column's letters                                                       |
| `./csv`       | A text export in its encoding, by its delimiter, with quoted cells                                                                                    |
| `./xlsx`      | A workbook by its shared and inline strings, its numbers and its dates (1900 or 1904), never a number Excel rounded turned into twenty digits         |
| `./mapping`   | Which column is which fact of a lawsuit, guessed from the names systems give them; the person confirms                                                |
| `./dates`     | A day as a spreadsheet writes it, day first unless the column says otherwise                                                                          |
| `./names`     | Two ways of writing one person's name told for one                                                                                                    |
| `./portfolio` | Each line as what it would do (open a case, nothing because the firm has it or the file repeats it, or why it cannot be read) and the area it goes to |

## Rules

- **General first.** No module reads here: a module's own reading of a line (the passenger module's airline) enters by
  the module's registry. A line goes to a module's area only where the person picks it.
- **The number is the lawsuit.** The same number is the same lawsuit, whoever typed it; one Excel rounded is none.
- **What is not what it says is left out, never guessed**: a CPF that is none, a company's document, a CPF the file
  gives to another name, a day that is none, before the oldest one or after today.
- **A lawsuit is taken for ended only by words that say it ended for the firm.**
- Fixtures hold invented people only: the CPFs every manual uses as an example, lawsuits of the year 2099.
- `npm test -w @onejur/import` runs on `node --experimental-strip-types`; `packages/tsconfig.adapters.json` types it.
