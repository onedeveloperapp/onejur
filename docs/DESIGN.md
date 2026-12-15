# A direção visual do site (comprometida; identidade PROVISÓRIA)

Este arquivo é a fonte única da direção visual do site público do OneJur. A skill `marketing-page` o lê e constrói
dentro dele; toda página nova, toda mudança e toda seção somada herdam estas decisões, para o site ler como um sistema
só. Escrito em F8 (2026-12-14) só com as linhas que valem para o OneJur (paridade SP-053); a história da direção, do
produto anterior ao modelo do início, está no `docs/DESIGN.md` do ONE antigo, só como especificação.

**A identidade é provisória** (D12): a paleta `theme-blue`, o logo provisório (o símbolo de hoje e OneJur em Urbanist
ExtraBold, em traços, nos quatro mestres de `apps/web/public/brand/`) e os tipos valem até a identidade oficial, que
começa por reescrever este arquivo (`docs/temporario.json`, entrada `paleta-provisoria`).

## Modo estrito

- **Página nova:** herda tudo abaixo; não roda de novo o motor de direção.
- **Mudança numa página:** segue este arquivo; não muda o estilo.
- **Seção somada ou mudada:** obedece este arquivo e pede uma passada de coerência na página inteira.
- **Redesenho** (mudar a direção) só quando o dono pede ("nova direção"); este arquivo muda primeiro.

**Um sistema de desenho só:** toda página pública compõe os componentes do domínio do site
(`apps/web/src/domains/site/views/`: `Section`, `Container`, `SectionHeader` e as peças do início) e o kit
(`apps/web/src/ui/`). Nenhum vocabulário de estilo paralelo.

## A direção: "Ferramenta bem cuidada"

| Campo | Decisão |
|---|---|
| **Direção** | Precisão operacional com calor: um sistema bem mantido, calmo e exato, técnico sem ser frio. A confiança vem de mostrar o mecanismo com honestidade (o que o OneJur faz sozinho, o que uma pessoa decide, o que pode errar), nunca de promessas. |
| **Tipo** | Urbanist (OFL) em todo o site, carregada no layout raiz (`ui/font.ts`). ExtraBold é o peso de exibição (`font-display text-display-*`, apertado: `--display-tracking`, `--display-leading` em `packages/design-tokens/css/marketing.css`); Bold é o peso de todo título abaixo da escala de exibição. O sobretítulo é `text-xs font-eyebrow tracking-eyebrow uppercase`. |
| **Paleta** | `theme-blue` (`packages/design-tokens/css/blue.css`), clara primeiro sobre o fundo neutro quente. **Primária**: o azul do quadrado do logo (#1074C6): os botões, o momento forte de cada página; um rótulo branco sobre ela mede 4,7:1. **Secundária**: o ciano do ponto do logo (#00BFEB): parte de um anel, um preenchimento ao lado da primária; nunca palavra sobre fundo claro. **Os tons do início, mantidos no site:** o que o cliente manda e os prazos, `accent-1` (violeta); o tribunal, o pacote de protocolo e as publicações, `accent-4` (âmbar); o que o cliente lê no WhatsApp, `accent-2` (magenta); `accent-3` (coral, o tom perto do vermelho) fica para uma falha, e o início não mostra nenhuma. **As palavras ficam nas cores de texto**: os tons vão em ícones, pontos, barras e pílulas. **A faixa escura** é `--background-deep`. **Vermelho só para erro e risco.** |
| **Profundidade** | Nítida: brilho baixo no topo, grade nos capítulos técnicos, o fundo mudando pelo menos duas vezes ao longo da página. Controles com cantos de 8 a 12 px, painéis de 16 a 20, cartões de 12 com uma linha fina (`border-grey-100`) e uma sombra longa e suave; botões em negrito. |
| **Arquétipos** | O início segue a planta abaixo; uma página interna abre com o título e o que ela traz, numa seção clara, e fecha com a faixa de ação do site. Nunca uma pilha centralizada com grade de cartões iguais até o fim. |
| **Elemento de assinatura** | A janela do escritório no OneJur (`FirmWindow`), no topo do início: os casos num quadro por etapa, cada um com quem cuida, e ao lado só o que pede uma pessoa hoje, com o que o OneJur está fazendo flutuando sobre a borda. O nome que um cliente lê é o do escritório; tudo o que o OneJur gera diz que pode errar. |
| **Imagens** | Até haver telas para capturar, a evidência é desenhada com tokens, com pessoas e números inventados, e cada tela desenhada diz "Exemplo fictício"; nunca o caso de um escritório real, uma pessoa real, foto de banco ou clichê de IA. |
| **Movimento** | Só CSS, curto e com fim: a entrada do topo começa com a primeira pintura; o que muda sozinho (o radar, a linha que digita) passa uma vez e tem botão de pausa; transform e opacity; `prefers-reduced-motion` deixa tudo parado e visível. Nenhuma biblioteca de animação, nenhuma linha do tempo por script. |

## A régua (todas passam antes de uma página ir ao ar)

1. A evidência do produto acima da dobra.
2. Pelo menos dois arquétipos além da pilha centralizada.
3. O fundo muda pelo menos duas vezes ao longo da página.
4. Densidade em 1440 px: nenhuma altura de tela mais de 50% vazia.
5. Um momento de movimento orquestrado, e nenhuma revelação deixada sem disparar.
6. Os títulos na escala de exibição em Urbanist ExtraBold; abaixo dela, Bold.
7. Pelo menos dois tons além da primária, no mapa acima.
8. Mostrar, não contar: toda seção de texto leva um visual que se lê de relance.
9. O topo é uma composição em camadas (a janela com pelo menos dois cartões sobre a borda), nunca um retângulo chapado.
10. Pelo menos um momento de largura total.
11. Movimento de fundo presente e contido, seguro com movimento reduzido.
12. Os orçamentos de `budgets.json` (JavaScript, marcação e CSS por página), conferidos pela CI.

## A planta do início (fixa)

O início segue a estrutura e a mecânica de uma página de vendas de software jurídico (o modelo `juridiq-pagina-de-vendas`
do app `conversion-pages`, lido em 2026-11-07 pelo dono), nunca as palavras, imagens, logo, cores ou código dele. As
peças estão em `apps/web/src/domains/site/views/home/`; as ilhas, ao lado da página, em `app/(site)/_inicio/`.

| # | Seção | Peça e conteúdo |
|---|---|---|
| 1 | O cabeçalho | Começa sobre a faixa escura no início e, ao rolar, vira uma barra escura de cantos arredondados que flutua sem mudar de altura; nas outras páginas fica a barra clara. |
| 2 | O topo | `Hero` sobre a faixa escura: a pílula ("Para escritórios de contencioso de massa"), o título em duas partes (proposta de F8: "Você advoga. O OneJur cuida da rotina.", à espera do dono), a ação principal do site (`primaryAction`: "Falar com a equipe" enquanto o cadastro é por convite, D5) e "Ver como funciona", os sistemas dos tribunais como nomes discretos, e a `FirmWindow` numa composição com dois cartões sobre a borda, atravessando a borda da faixa. |
| 3 | A pergunta do cliente | `PhoneStage`: a pergunta que todo cliente repete como título, um telefone grande no centro (`PhoneFrame` com `ClientChat`, a conversa como o cliente a lê, sob o nome do escritório) e dois cartões curtos de cada lado. |
| 4 | O acompanhamento | `Showcase` claro com o `SourceRadar` (um disco escuro): uma volta por exemplo, uma passada só, pausa e pontos; as fontes em pílulas. |
| 5 | O dia a dia de um caso | `FeatureRows` de objetos grandes, lados alternados: as fotos dos papéis do cliente, a folha de uma peça com o que ela cita conferido, o calendário de um prazo (contado pelas regras do próprio produto) e a pasta do pacote (os nomes dados pelas regras do protocolo); três cartões curtos e a ação. |
| 6 | O que o OneJur decide sozinho | `Showcase` sobre a faixa escura: a linha que digita o que o OneJur faz agora (`TypingLine`, uma passada, pausa) sobre o painel das decisões (`AutonomyPanel`, cada uma só com os modos que o produto permite). |
| 7 | Chegar sem recomeçar | `FeatureRows`: a procuração do escritório virando modelo e a carteira trazida da planilha do sistema anterior. |
| 8 | As perguntas | `<details>` com o `FAQPage` em dados estruturados; o protocolo dito na frase exata da D13, o primeiro módulo nomeado só ali. |
| 9 | O fechamento | A faixa de ação escura e o rodapé (a empresa que opera o OneJur, oculta enquanto vazia); no celular, a barra fixa com a ação principal (`StickyCta`), inerte enquanto escondida. |

Desvios do modelo, de propósito: nenhuma promoção, contagem regressiva, número de uso, logo de cliente, depoimento ou
plano com preço (o OneJur não tem o que mostrar ainda, e nada no site é inventado).

Largura: `--container-max: 77.5rem` (1240 px), em `packages/design-tokens/css/marketing.css`, vale no site inteiro.
