# @onejur/fields

The rules of the fields the world writes in a form: a CPF, a CNPJ, a phone, a WhatsApp, a CEP, a registration at the bar. What is checked, how each value is written on a screen, and what is stored. It came from the old ONE as it was (`docs/PLANO.md` 6, F1), with the address of a CEP made an adapter like every vendor (rule 3).

| Here | In the app |
|---|---|
| The checks (`isValidCpf`, `isValidCnpj`, `isValidPhoneBr`, `normalizeMobileBr`, `isValidCep`) | The fields of the kit that mask and check as the person types (`apps/web/src/ui/`) |
| The formatters (`formatCpf`, `formatCnpj`, `formatPhoneBr`, `formatWhatsapp`, `formatCep`, `formatOab`) | The words of each refusal, in the domain's catalog |
| The address of a CEP: `AddressLookup` (`./types`), `ViaCepLookup` (`./providers/viacep`), `FakeAddressLookup` (`./fake`) | Which one a page uses (`apps/web/src/infra/`) |

## Rules

- **Store the digits, never the mask** (`onlyDigits`). The database checks the stored form again.
- **A lookup never stops a form.** Every `AddressLookup` answers `null` on any failure (a CEP that does not exist, a malformed one, the network, a provider slower than three seconds) and never throws: the person types the address. The filled fields stay editable.
- **Asked from OneJur's server, never from the person's browser**, so ViaCEP never learns who asked.
- The contract test (`src/contract.test.ts`) runs the provider in memory and ViaCEP over its recorded answers; `npm test -w @onejur/fields` runs it with the rules' own tests.
