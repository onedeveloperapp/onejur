# A extensão na Chrome Web Store

Para quem publica a extensão de protocolo do OneJur na Chrome Web Store, sem aparecer na busca da loja (D33). O
pacote, o ícone, as capturas de tela e os textos saem do repositório; a conta e o envio são do usuário, no painel da
loja.

## O que o repositório já entrega

- **O pacote:** `node apps/web/extension/package.mjs --loja` escreve
  `apps/web/extension/loja/onejur-extensao-<versão>.zip` (fora do git), com os arquivos na raiz do zip, como a loja lê,
  chamando `https://onejur.com.br`. Ele recusa um endereço que não seja https ou que seja desta máquina.
- **O ícone:** `apps/web/extension/icon-128.png`, 128 x 128, o mesmo que vai dentro do pacote.
- **As capturas:** `node apps/web/extension/smoke.mjs --capturas apps/web/extension/loja/capturas` percorre o lote de
  ensaio no tribunal substituto, com pessoas inventadas, e escreve três PNG de 1280 x 800: o lote aprovado esperando, a
  palavra do advogado antes de enviar e o lote protocolado. Precisa do Chromium completo do Playwright (o próprio
  smoke diz como instalar) ou de `ONEJUR_SMOKE_CHROMIUM`.
- **Os limites da loja:** o `build.mjs` recusa um nome acima de 75 caracteres e uma descrição acima de 132.

## Do usuário: a conta (uma vez)

1. Uma conta Google da empresa, não pessoal, com a verificação em duas etapas ligada. O e-mail da conta de
   desenvolvedor não muda depois.
2. Em `https://chrome.google.com/webstore/devconsole`, aceitar o contrato e pagar a taxa única de registro (US$ 5).
3. Na aba Conta:
   - o nome do editor: `OneJur`;
   - o e-mail de contato, confirmado pelo link que a loja manda;
   - a declaração de comerciante: como empresa, comerciante, com a razão social, o endereço e um telefone que recebe
     SMS. A loja mostra esses dados no fim da página da extensão, e pede um perfil de pagamentos para confirmá-los.
4. Opcional: confirmar o domínio `onejur.com.br` no Google Search Console (um registro TXT na Cloudflare), para a loja
   mostrar o OneJur como editor verificado.

## Antes do envio

A política de privacidade publicada em `https://onejur.com.br/legal/privacidade`. Como a extensão lida com dados de
processos, a loja pede esse endereço, e a página hoje diz "ainda não publicado" até a revisão do advogado (D9,
`docs/textos-legais/`). Sem ela, o envio volta recusado.

## Do usuário: o envio

No painel da loja, "Adicionar novo item", e subir o zip de `apps/web/extension/loja/`. Depois, aba por aba:

### Página na loja

- **Descrição:**

  > A extensão do OneJur protocola, na tela do tribunal, os lotes de ações que o advogado aprovou no OneJur, o
  > software de gestão do seu escritório.
  >
  > Ela trabalha na sessão que o próprio advogado abriu no sistema do tribunal, com o seu login, a sua senha e o seu
  > segundo fator, que a extensão nunca lê nem guarda. No painel ao lado da tela do tribunal, o advogado vê os lotes
  > que aprovou e começa o protocolo; a extensão preenche cada tela com os dados do processo, anexa as peças e envia.
  > Enquanto o OneJur aprende um sistema, cada ação para antes de enviar, para o advogado confirmar. O número e o
  > recibo de cada ação voltam para o caso, no OneJur.
  >
  > Sistemas: eproc do TJSP, Projudi do TJGO, eproc do TJRJ e PJe do TJRJ.
  >
  > Para usar, é preciso uma conta de advogado num escritório que usa o OneJur. A extensão se liga ao OneJur pelo
  > código de sete letras que o OneJur mostra ao advogado.

- **Categoria:** Fluxo de trabalho e planejamento. **Idioma:** Português (Brasil).
- **Ícone da loja:** `apps/web/extension/icon-128.png`.
- **Capturas de tela:** as três de `apps/web/extension/loja/capturas/`.
- **Site oficial:** `https://onejur.com.br`. **Suporte:** o e-mail de contato do OneJur.

### Privacidade

- **Finalidade única:**

  > Protocolar no sistema de um tribunal, na sessão do próprio advogado, os lotes de ações que ele aprovou no OneJur.

- **Justificativa de cada permissão:**
  - `storage`: guardar no navegador o vínculo da extensão com a conta do advogado no OneJur.
  - `scripting`: ler a estrutura das telas do tribunal e preencher os campos do protocolo, nos quadros da página.
  - `sidePanel`: mostrar o painel do protocolo ao lado da tela do tribunal enquanto o lote é protocolado.
  - Os endereços dos tribunais (`eproc1g.tjsp.jus.br`, `projudi.tjgo.jus.br`, `eproc1g.tjrj.jus.br`,
    `tjrj.pje.jus.br`): os únicos sistemas em que a extensão protocola.
  - `onejur.com.br`: receber os lotes aprovados e as peças, e devolver o número e o recibo de cada protocolo.
- **Código remoto:** "Não, não estou usando código remoto." A extensão não carrega nem executa código de fora do
  pacote; o que o OneJur lhe manda são dados (os valores e os arquivos do protocolo).
- **Uso de dados:** marcar:
  - Informações de identificação pessoal: os nomes e documentos das partes, que a extensão leva do OneJur à tela do
    tribunal;
  - Conteúdo do site: o recibo do tribunal, que volta ao caso, e a estrutura das telas, sem valores nem pessoas, que o
    OneJur lê para saber o que preencher;
  - Informações de autenticação: o vínculo com a conta do OneJur, guardado no navegador. O login do tribunal nunca
    passa pela extensão.

  E as três declarações: os dados não são vendidos, não são usados nem transferidos para fins que não sejam a
  finalidade única, e não são usados para avaliar crédito.
- **Política de privacidade:** `https://onejur.com.br/legal/privacidade`.

### Distribuição

- Gratuita.
- **Visibilidade:** Não listada. Só quem tem o link instala, e a página não aparece na busca da loja.
- **Regiões:** Brasil.

### Instruções de teste

> A extensão só age depois de ligada a uma conta de advogado do OneJur, por um código que vale dez minutos, e só nos
> sistemas dos tribunais listados, com o login do próprio advogado. Sem uma conta, o painel mostra a tela de vínculo.
> As capturas mostram um lote de ensaio num tribunal substituto, com pessoas inventadas.

Enviar com "Enviar para revisão". A loja não diz o prazo da revisão. Aprovada, a publicação pode esperar até 30 dias,
e depois disso o envio volta a rascunho.

## Depois de publicada

- O endereço da página na loja vem para o OneJur, que passa a mandar o advogado instalar pela loja. O zip de
  `/extensao/onejur-extensao.zip` continua para o desenvolvimento.
- Cada versão nova da extensão é um envio novo, com revisão: `package.mjs --loja` e `smoke.mjs --capturas` de novo,
  e a versão do `manifest.json` acima da publicada.
