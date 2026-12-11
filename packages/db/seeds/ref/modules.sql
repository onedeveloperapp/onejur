-- The modules of OneJur (ref.modules; rule 4; the owner, 2026-10-30 and 2026-12-05). A module is "em breve" until its
-- code is in OneJur: Direito do Passageiro comes with its own phase (F13, or before F9 if the first firm litigates
-- passengers, D42), and this line turns it available in the same commit. Previdenciário and Trabalhista are shown as
-- coming soon, and no firm can have them until they are out. version_tasks are the AI tasks a module's version pins
-- (parity IA-026; ONE's 0212, 0246, 0249, 0367): the passenger module's 14; the others have none yet.
insert into ref.modules (key, name, state, position, covers, version_tasks) values
  ('passageiro', 'Direito do Passageiro', 'coming_soon', 1,
   'Ações de passageiros contra companhias aéreas: atraso, cancelamento, embarque negado e bagagem.', array[
    'atendimento.conversa', 'atendimento.entrada', 'atendimento.entrevista.resposta', 'atendimento.arquivo.tipo',
    'atendimento.duvida', 'caso.documento.leitura', 'caso.documento.conferencia', 'caso.peca.minuta',
    'caso.peca.fatos_cliente', 'caso.relato.transcricao', 'caso.relato.cronologia', 'audiencia.resultado',
    'audiencia.preparo', 'parceiro.documento.leitura']),
  ('previdenciario', 'Direito Previdenciário', 'coming_soon', 2,
   'Ações de benefícios do INSS em volume: salário-maternidade, auxílios, aposentadorias e revisões.', '{}'),
  ('trabalhista', 'Direito Trabalhista', 'coming_soon', 3,
   'Reclamações trabalhistas em volume: verbas rescisórias, horas extras e vínculo de emprego.', '{}')
on conflict (key) do update set name = excluded.name, state = excluded.state, position = excluded.position,
  covers = excluded.covers, version_tasks = excluded.version_tasks;

-- The areas of law OneJur knows (ref.law_areas; rule 4), from ONE's 0256: what each covers, in the words the setup
-- shows and the routing of a new contact reads, and the module that serves it. A module's area is offered only to a
-- firm that has the module (0361 of ONE).
insert into ref.law_areas (key, name, covers, module_key, position) values
  ('passageiro', 'Direito do Passageiro',
   'voo cancelado, atrasado ou mudado, conexão perdida, embarque negado, bagagem extraviada, danificada ou atrasada',
   'passageiro', 10),
  ('consumidor', 'Consumidor',
   'bancos, cartões, empréstimos, telefonia, internet, energia, compras, cobrança indevida, nome negativado', null, 20),
  ('civel', 'Cível',
   'contratos, indenizações, cobranças entre pessoas, acidentes, vizinhança', null, 30),
  ('familia', 'Família e sucessões',
   'divórcio, pensão alimentícia, guarda, visitas, união estável, paternidade, inventário, testamento', null, 40),
  ('trabalhista', 'Trabalhista',
   'demissão, verbas rescisórias, horas extras, carteira assinada, acidente de trabalho, assédio no trabalho', null, 50),
  ('previdenciario', 'Previdenciário',
   'aposentadoria, auxílio por incapacidade, BPC, pensão por morte, salário-maternidade, revisão de benefício do INSS',
   null, 60),
  ('saude', 'Saúde',
   'plano de saúde que nega cobertura ou reajusta demais, remédio ou tratamento pelo SUS', null, 70),
  ('imobiliario', 'Imobiliário',
   'aluguel, despejo, compra e venda de imóvel, usucapião, condomínio, posse', null, 80),
  ('criminal', 'Criminal',
   'inquérito, prisão, processo penal, medida protetiva, defesa de quem é acusado ou vítima de crime', null, 90),
  ('tributario', 'Tributário',
   'impostos, execução fiscal, dívida com a Receita, o estado ou o município', null, 100),
  ('empresarial', 'Empresarial',
   'sociedades, contratos entre empresas, recuperação judicial, falência', null, 110),
  ('administrativo', 'Administrativo e servidor público',
   'concurso, servidor público, licitação, multas e atos do poder público', null, 120)
on conflict (key) do update set name = excluded.name, covers = excluded.covers, module_key = excluded.module_key,
  position = excluded.position;
