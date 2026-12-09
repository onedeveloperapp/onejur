# Paridade · o índice

O que o ONE fazia em 2026-12-08 e o que as frentes deixaram em aberto, linha por linha, com o destino de cada uma no Onejuri. As listas são a especificação de paridade do plano (`docs/PLANO.md`): cada fase diz no seu "pronto quando" o critério de aceite das linhas que vão para ela.

## Como usar

- Cada linha é uma caixa. Ela é marcada (`[x]`) no commit da peça que a entrega, depois que a peça passa no critério de aceite da sua fase e na caminhada.
- O número da linha (`ID-001`, `CA-A04`) não muda. Uma linha com `A` depois do prefixo é um item que estava em aberto no ONE.
- "Destino" diz a fase; "muda pelo desenho" aponta a subseção da seção 4 do plano; "espera o dono" aponta a decisão da seção 14; uma linha que sai aponta a seção 10.
- As referências ao sistema antigo (migrações, arquivos, funções) são a especificação, só leitura, no repositório antigo.

## As listas

| Domínio | Recursos | Itens em aberto | Fases (linhas) | Esperam o dono | Saem |
|---|---:|---:|---|---:|---:|
| [Identidade, escritório e assinatura](paridade/identidade-escritorio.md) | 71 | 18 | F1 80, F0 2, F13 1, F9 1 | 39 | 1 |
| [Trabalho do dia, gestão e equipe](paridade/trabalho-gestao-equipe.md) | 82 | 13 | F11 36, F7 25, F6 8, F10 7, F0 5, F3 2, F1 2, F4 1, F2 1, F13 1, F9 1 | 22 | 0 |
| [Casos, pessoas, documentos e o cliente por link](paridade/casos-documentos.md) | 105 | 18 | F3 88, F13 6, F4 4, F6 4, F0 3, F2 2, F12 2, F7 2, F1 2, F10 1 | 29 | 2 |
| [Tribunais, publicações, prazos, audiências e protocolo](paridade/tribunais-prazos-protocolo.md) | 115 | 19 | F6 109, F13 8, F10 2, F7 2, F11 1, F4 1, F9 1, F3 1 | 37 | 2 |
| [Atendimento e WhatsApp](paridade/atendimento-whatsapp.md) | 70 | 15 | F4 59, F1 4, F12 3, F13 3, F3 2, F11 1, F6 1, F9 1 | 26 | 2 |
| [Marketing, CRM e o site do escritório](paridade/marketing-crm.md) | 84 | 30 | F12 86, F3 8, F13 2, F8 1 | 20 | 2 |
| [IA, peças, biblioteca e autonomia](paridade/ia-pecas-autonomia.md) | 73 | 25 | F2 47, F5 32, F1 1, F3 1, F9 1, F0 1, F13 1 | 18 | 1 |
| [Financeiro](paridade/financeiro.md) | 91 | 24 | F10 92, F6 3, F11 2, F2 1, F13 1, F12 1 | 21 | 0 |
| [Módulo Direito do Passageiro](paridade/modulo-passageiro.md) | 105 | 24 | F13 102, F1 5, F2 5, F5 3, F3 1 | 65 | 1 |
| [Console do operador e serviços da plataforma](paridade/operador-plataforma.md) | 54 | 22 | F1 41, F9 8, F0 7, F8 4, F13 3, F6 3, F2 2, F3 1, F5 1 | 46 | 3 |
| [Site público, marca e textos](paridade/site-publico-marca.md) | 58 | 17 | F8 39, F0 19, F3 1, F9 1, F6 1 | 35 | 6 |
| [Trabalho de fundo, infraestrutura e engenharia](paridade/plataforma-engenharia.md) | 56 | 16 | F0 43, F9 8, F1 5, F12 4, F6 2, F2 1, F4 1 | 30 | 6 |
| **Total** | **964** | **241** | | **388** | **26** |

Contagens lidas das próprias listas. Uma linha pode esperar o dono e ter fase ao mesmo tempo; "Saem" conta as que o plano não refaz (seção 10).
