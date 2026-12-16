---
data: 2026-12-16
titulo: O Gemini onde a Anthropic não atende, como o áudio do WhatsApp (D26)
---

# O Gemini onde a Anthropic não atende, como o áudio do WhatsApp (D26)

**O Gemini fica, com a chave no projeto novo, para o que a Anthropic não atende: ouvir um áudio.** O usuário, em
16/12/2026, pôs as chaves `ANTHROPIC_API_KEY` e `GEMINI_API_KEY`: "Gemini para quando a api antropic não atender como
por exemplo, transcrever audio do whatsapp quando utilizando api nao oficial". Responde a D26 como o plano recomendava.

- A Anthropic segue o provedor de toda tarefa de texto. Cada versão de uma tarefa nomeia o seu provedor, e o Gemini é o
  da versão que ouve áudio (`caso.relato.transcricao`); um provedor nunca substitui outro numa versão que não o nomeia.
- Um áudio que o cliente manda na conversa do WhatsApp, pela API oficial ou pelo WhatsApp Web, é guardado e ouvido por
  essa versão, e o atendimento do OneJur lê o que a pessoa disse. Um áudio que responde a uma pergunta do OneJur sobre o
  relato vale como a resposta.
- As chaves vivem no trabalhador, que é quem chama a IA; a Vercel não precisa delas.
