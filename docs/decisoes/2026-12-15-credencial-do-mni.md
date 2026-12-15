---
data: 2026-12-15
titulo: A credencial do MNI no cofre, do escritório como entidade, nunca de um advogado
---

# A credencial do MNI no cofre, do escritório como entidade, nunca de um advogado

**O cofre guarda, por uma porta só sua, o que o tribunal pede para o escritório entregar pelo MNI: o identificador e a
senha que ele concede ao escritório como entidade, ou o certificado e-CNPJ A1 do próprio escritório.** O dono escolheu,
na D53, "Também o certificado do escritório", além da credencial concedida.

- O que a credencial identifica é quem transmite, não quem assina: uma credencial por tribunal serve todos os advogados
  do escritório, e cada petição vai assinada pelo advogado que a assina (a custódia 1, a assinatura em nuvem).
- Quem a dá é quem gerencia o escritório, com o segundo fator; ela fica selada como conexão do escritório
  (`mni.<tribunal>`), para a chave pública do navegador do OneJur, e só o trabalhador do canal a abre, para um lote que
  um advogado aprovou, com o uso gravado antes. Termina quando quem gerencia a encerra, ou quando o tribunal a recusa.
- O certificado só entra se for um e-CNPJ A1 válido, do mesmo CNPJ do escritório, nunca o de uma pessoa (e-CPF) nem o
  de uma autoridade, com a senha do arquivo selada junto. O `seal` geral do cofre continua recusando `senha`.
- Nunca o login pessoal de um advogado: um tribunal cujo MNI só dá acesso pelo CPF e a senha de cada advogado (como o
  PJe) fica fora, até o dono estender a ele a custódia 2.
