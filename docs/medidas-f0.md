# Onejuri · Medidas de F0

As medidas que decidem o desenho, cada uma com a decisão que tomou (`docs/PLANO.md`, seção 13.1). As duas primeiras foram tomadas antes de F0 começar.

## Tomadas em 2026-12-08, antes de F0

- **LISTEN pelo pooler de sessão do Supabase funciona.** Desta máquina até o projeto antigo (us-east-1), pela porta 5432 do pooler: a escuta recebeu os 5 avisos de 5, de 315 a 467 ms entre o aviso e a chegada, com 154 a 157 ms de ida e volta de um `select 1`. Com o banco em São Paulo e o trabalhador em Campinas, a distância cai; a medida se repete do VPS contra o projeto novo na F0.
- **TypeScript 7 nativo confere os tipos do tamanho do ONE em 35 s.** O `tsc` 7.0.2 rodou sobre o `apps/web` do ONE antigo (8.365 arquivos, 1,07 milhão de linhas com as dependências) em 35,1 s (leitura 8,4 s, conferência 25,4 s), com 3,2 GB; no CI antigo, o TypeScript 5.8 levava 13 min 41 s. Deu 5 erros, todos de tipos mais rigorosos: `Uint8Array<ArrayBufferLike>` onde se pede `BufferSource` ou `BlobPart` (3) e importação de CSS sem declaração (2, TS2882). O pacote do 7 traz só o binário `tsc`, sem a API em JavaScript: o Next 16 e o typescript-eslint ficam no TypeScript 6.0.3, e a conferência de tipos (local e no CI) roda no 7.
