-- The AI tasks of the platform as data (docs/PLANO.md 4.7; parity IA-004): the 51 with instructions in force in the
-- old platform on 2026-12-08, read from its seeds (C:\AppsProjects\_sementes-one-2026-12-08). Each with its name, for
-- the operator's console, and the lanes it may run in: interactive (a person waits; a retry goes to the background),
-- background (due in minutes), batch (nobody waits), the browser's robot, or a request a person watches as it is
-- written. Written again whenever this file changes; a task leaves by being made inactive, never deleted.
-- Each task also says whether it only watches (shadow: its answers neither wait nor act), whether an answer may be
-- sent back with what to change (revisable: only where the task's code reads the note), and the functions of a firm
-- that decide its answers. The operator's ceiling is written by admin.ai_task_ceiling, never by this file.
insert into ai.tasks (key, name, lanes, shadow, revisable, approver_functions) values
  ('atendimento.arquivo.tipo', 'O papel de um arquivo mandado na conversa', array['ai-interactive', 'ai-background'], false, false, array['socio', 'advogado', 'controladoria', 'atendimento']::core.firm_function[]),
  ('atendimento.assunto', 'O assunto da conversa e a área do direito', array['ai-interactive', 'ai-background'], false, false, array['socio', 'advogado', 'controladoria', 'atendimento']::core.firm_function[]),
  ('atendimento.conversa', 'A resposta ao cliente na conversa', array['ai-interactive', 'ai-background'], false, false, array['socio', 'advogado', 'controladoria', 'atendimento']::core.firm_function[]),
  ('atendimento.duvida', 'A resposta a uma dúvida do cliente', array['ai-interactive', 'ai-background'], false, false, array['socio', 'advogado', 'controladoria', 'atendimento']::core.firm_function[]),
  ('atendimento.entrada', 'A leitura da primeira mensagem', array['ai-interactive', 'ai-background'], false, false, array['socio', 'advogado', 'controladoria', 'atendimento']::core.firm_function[]),
  ('atendimento.entrevista.resposta', 'A resposta de uma pergunta da entrevista', array['ai-interactive', 'ai-background'], false, false, array['socio', 'advogado', 'controladoria', 'atendimento']::core.firm_function[]),
  ('atendimento.funil', 'A etapa do funil que a conversa mostra', array['ai-interactive', 'ai-background'], false, false, array['socio', 'advogado', 'controladoria', 'atendimento']::core.firm_function[]),
  ('atendimento.retomada', 'A mensagem de remarketing a quem parou de responder', array['ai-background'], false, false, array['socio', 'advogado', 'controladoria', 'atendimento']::core.firm_function[]),
  ('atendimento.sugestao', 'A resposta sugerida a quem atende', array['ai-interactive', 'ai-background', 'request'], false, false, array['socio', 'advogado', 'controladoria', 'atendimento']::core.firm_function[]),
  ('atendimento.triagem', 'A opção da triagem que a resposta escolhe', array['ai-interactive', 'ai-background'], false, false, array['socio', 'advogado', 'controladoria', 'atendimento']::core.firm_function[]),
  ('audiencia.preparo', 'O preparo de uma audiência', array['ai-background'], false, false, array['socio', 'advogado', 'controladoria']::core.firm_function[]),
  ('audiencia.resultado', 'O resultado de uma audiência', array['ai-background'], false, false, array['socio', 'advogado', 'controladoria']::core.firm_function[]),
  ('biblioteca.modelo.marcacao', 'A marcação de um modelo do escritório', array['ai-interactive', 'ai-background'], false, false, array['socio', 'advogado']::core.firm_function[]),
  ('biblioteca.modelo.transcricao', 'A transcrição de um modelo enviado', array['ai-background'], false, false, array['socio', 'advogado']::core.firm_function[]),
  ('caso.custo.leitura', 'A leitura do comprovante de um custo do caso', array['ai-interactive', 'ai-background'], false, false, array['socio', 'advogado', 'controladoria']::core.firm_function[]),
  ('caso.documento.conferencia', 'A conferência de um arquivo do cliente', array['ai-interactive', 'ai-background'], false, false, array['socio', 'advogado', 'controladoria', 'atendimento']::core.firm_function[]),
  ('caso.documento.leitura', 'A leitura de um documento para o cadastro', array['ai-interactive', 'ai-background'], false, false, array['socio', 'advogado', 'controladoria', 'atendimento']::core.firm_function[]),
  ('caso.peca.fatos_cliente', 'Os fatos da peça para o cliente conferir', array['ai-background'], false, false, array['socio', 'advogado']::core.firm_function[]),
  ('caso.peca.minuta', 'A minuta da peça', array['ai-background'], false, true, array['socio', 'advogado']::core.firm_function[]),
  ('caso.protocolo.leitura', 'A leitura do recibo do protocolo', array['ai-interactive', 'ai-background'], false, false, array['socio', 'advogado', 'controladoria']::core.firm_function[]),
  ('caso.relato.cronologia', 'A cronologia do relato do cliente', array['ai-interactive', 'ai-background'], false, true, array['socio', 'advogado', 'controladoria']::core.firm_function[]),
  ('caso.relato.transcricao', 'A transcrição de um áudio', array['ai-interactive', 'ai-background'], false, false, array['socio', 'advogado', 'controladoria', 'atendimento']::core.firm_function[]),
  ('consulta.tela', 'A leitura de uma tela de consulta do tribunal', array['browser'], false, false, array['socio', 'advogado']::core.firm_function[]),
  ('conteudo.leitura_oab', 'A leitura de um conteúdo pela regra da OAB', array['ai-background', 'ai-batch'], false, false, array['socio', 'advogado']::core.firm_function[]),
  ('conteudo.pauta', 'A pauta de uma peça de conteúdo', array['ai-background', 'ai-batch'], false, false, array['socio', 'advogado']::core.firm_function[]),
  ('conteudo.temas', 'Os temas de conteúdo do atendimento', array['ai-background', 'ai-batch'], false, false, array['socio', 'advogado']::core.firm_function[]),
  ('equipe.admissao.leitura', 'A leitura do documento de uma admissão', array['ai-interactive', 'ai-background'], false, false, array['socio']::core.firm_function[]),
  ('equipe.folha.leitura', 'A leitura do relatório da folha', array['ai-interactive', 'ai-background'], false, false, array['socio', 'controladoria']::core.firm_function[]),
  ('escritorio.documento.leitura', 'A leitura dos dados do escritório num documento dele', array['ai-interactive', 'ai-background'], false, false, array['socio']::core.firm_function[]),
  ('escritorio.personalidade', 'O perfil do escritório', array['ai-interactive', 'ai-background'], false, false, array['socio', 'advogado', 'controladoria', 'atendimento']::core.firm_function[]),
  ('escritorio.roteiro', 'O roteiro de uma área do escritório', array['ai-interactive', 'ai-background'], false, false, array['socio', 'advogado', 'controladoria', 'atendimento']::core.firm_function[]),
  ('financeiro.documento.leitura', 'A leitura do documento de uma conta', array['ai-interactive', 'ai-background'], false, false, array['socio', 'controladoria']::core.firm_function[]),
  ('financeiro.extrato.categorizacao', 'As categorias das linhas do extrato', array['ai-background'], false, false, array['socio', 'controladoria']::core.firm_function[]),
  ('financeiro.extrato.pdf', 'A leitura de um extrato em PDF', array['ai-background'], false, false, array['socio', 'controladoria']::core.firm_function[]),
  ('financeiro.honorarios.leitura', 'A leitura do contrato de honorários', array['ai-interactive', 'ai-background'], false, false, array['socio']::core.firm_function[]),
  ('financeiro.nota.leitura', 'A leitura de uma nota fiscal de serviço', array['ai-interactive', 'ai-background'], false, false, array['socio', 'controladoria']::core.firm_function[]),
  ('inicio.resumo_noite', 'O resumo da noite', array['ai-background', 'request'], false, false, array['socio', 'advogado', 'controladoria', 'atendimento']::core.firm_function[]),
  ('marketing.canal_custo', 'O canal de um custo de marketing', array['ai-interactive', 'ai-background', 'ai-batch'], false, false, array['socio', 'advogado']::core.firm_function[]),
  ('parceiro.documento.leitura', 'A leitura de um documento do parceiro', array['ai-interactive', 'ai-background'], true, false, array['socio', 'advogado']::core.firm_function[]),
  ('plataforma.verificacao', 'A checagem do executor', array['ai-interactive'], false, false, array['socio', 'advogado']::core.firm_function[]),
  ('protocolo.classe', 'A classe e o assunto pelas tabelas do CNJ', array['ai-interactive', 'ai-background'], false, false, array['socio', 'advogado']::core.firm_function[]),
  ('protocolo.tela', 'A leitura de uma tela de protocolo do tribunal', array['browser', 'ai-interactive'], false, false, array['socio', 'advogado']::core.firm_function[]),
  ('publicacao.acao', 'A ação que uma publicação pede', array['ai-background', 'ai-batch'], false, false, array['socio', 'advogado', 'controladoria']::core.firm_function[]),
  ('publicacao.audiencia', 'A audiência que uma publicação marca', array['ai-background'], false, false, array['socio', 'advogado', 'controladoria']::core.firm_function[]),
  ('publicacao.prazo', 'O prazo que uma publicação abre', array['ai-background'], false, false, array['socio', 'advogado', 'controladoria']::core.firm_function[]),
  ('publicacao.triagem', 'A triagem de uma publicação', array['ai-background', 'ai-batch'], false, false, array['socio', 'advogado', 'controladoria']::core.firm_function[]),
  ('site.artigo', 'Um artigo do site', array['ai-background'], false, false, array['socio', 'advogado']::core.firm_function[]),
  ('site.pagina', 'Uma página do site', array['ai-background'], false, false, array['socio']::core.firm_function[]),
  ('site.pautas', 'As pautas do site', array['ai-background'], false, false, array['socio']::core.firm_function[]),
  ('site.secao', 'Uma seção do site reescrita', array['ai-interactive', 'ai-background'], false, false, array['socio']::core.firm_function[]),
  ('tarefas.pop.leitura', 'O POP lido de um procedimento escrito', array['ai-interactive', 'ai-background'], false, false, array['socio', 'controladoria']::core.firm_function[]),
  ('tarefas.conversa.proposta', 'A tarefa proposta a partir de uma conversa', array['ai-interactive', 'ai-background'], false, false, array['socio', 'advogado', 'controladoria', 'atendimento']::core.firm_function[]),
  ('vaga.curriculo.leitura', 'A leitura de um currículo', array['ai-background'], false, false, array['socio']::core.firm_function[])
on conflict (key) do update set name = excluded.name, lanes = excluded.lanes, shadow = excluded.shadow,
  revisable = excluded.revisable, approver_functions = excluded.approver_functions;

-- What OneJur decides alone (parity IA-018): the 25 decisions of the old platform on 2026-12-08, read from its seeds,
-- each in its stage, in the order a case goes through them (the position), with the task whose answer takes it when
-- an AI answer does, the modes a firm may choose, the default (OneJur decides: the owner, 2026-10-14), the module it
-- belongs to (a firm without it never sees it: the owner, 2026-12-05) and whether it is a lawyer's own act. Whether
-- the operator holds one is written by admin.autonomy_hold, never by this file. The words are the AI domain's.
insert into ai.autonomy_decisions (key, stage, position, task, modes, default_mode, module_key, lawyer_act) values
  ('reply_client', 'atendimento', 110, 'atendimento.conversa', array['auto', 'sampled', 'approval'], 'auto', null, false),
  ('move_funnel_card', 'atendimento', 120, null, array['auto', 'approval'], 'auto', null, false),
  ('open_case_from_chat', 'atendimento', 130, null, array['auto', 'approval'], 'auto', null, false),
  ('open_case_from_djen', 'atendimento', 140, null, array['auto', 'approval'], 'auto', 'passageiro', false),
  ('send_client_link', 'atendimento', 150, null, array['auto', 'approval'], 'auto', null, false),
  ('send_signature_papers', 'documentos', 210, null, array['auto', 'approval'], 'auto', null, false),
  ('document_check', 'documentos', 220, 'caso.documento.conferencia', array['auto', 'sampled', 'approval'], 'auto', null, false),
  ('chronology', 'documentos', 230, 'caso.relato.cronologia', array['auto', 'sampled', 'approval'], 'auto', null, false),
  ('create_lawsuits', 'processos', 310, null, array['auto', 'approval'], 'auto', null, false),
  ('court_system', 'processos', 320, null, array['auto', 'approval'], 'auto', null, false),
  ('start_piece', 'processos', 330, null, array['auto', 'approval'], 'auto', null, false),
  ('piece_text', 'processos', 340, null, array['auto', 'approval'], 'auto', null, true),
  ('file_or_hold', 'processos', 350, null, array['auto', 'approval'], 'auto', 'passageiro', true),
  ('request_package', 'protocolo', 410, null, array['auto', 'approval'], 'auto', null, false),
  ('sign_package', 'protocolo', 420, null, array['auto', 'approval'], 'auto', null, true),
  ('file_lawsuit', 'protocolo', 430, null, array['auto', 'approval'], 'auto', null, true),
  -- The publications' three decisions are read by the reading's own code (worker.publication_read_save): the AI's
  -- answer never waits as an approval of its own, and what a person decides waits on the publication itself.
  ('publication_triage', 'publicacoes', 510, null, array['auto', 'approval'], 'auto', null, false),
  ('publication_deadline', 'publicacoes', 520, null, array['auto', 'approval'], 'auto', null, false),
  ('publication_hearing', 'publicacoes', 530, null, array['auto', 'approval'], 'auto', null, false),
  ('deadline_confirm', 'publicacoes', 540, null, array['auto', 'approval'], 'auto', null, false),
  ('record_outcome', 'resultado', 610, null, array['auto', 'approval'], 'auto', null, false),
  ('close_case', 'resultado', 620, null, array['auto', 'approval'], 'auto', null, false),
  ('finance_lines', 'financeiro', 710, null, array['auto', 'approval'], 'auto', null, false),
  ('client_receipt', 'financeiro', 720, null, array['auto', 'approval'], 'auto', null, false),
  ('model_from_document', 'biblioteca', 810, null, array['auto', 'approval'], 'auto', null, false)
on conflict (key) do update set stage = excluded.stage, position = excluded.position, task = excluded.task,
  modes = excluded.modes, default_mode = excluded.default_mode, module_key = excluded.module_key,
  lawyer_act = excluded.lawyer_act;

-- The answers that waited for a person go back to their domain by a kind of work (ai.tasks.on_decided): the check of
-- a document of a case, to the document (parity CA-040).
update ai.tasks set on_decided = 'docs.check_decided'
where key = 'caso.documento.conferencia' and on_decided is distinct from 'docs.check_decided';
update ai.tasks set on_decided = 'cases.account_decided'
where key = 'caso.relato.cronologia' and on_decided is distinct from 'cases.account_decided';
