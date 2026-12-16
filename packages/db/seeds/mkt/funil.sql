-- The Funil (docs/PLANO.md F12; MK-001 to MK-013): a move OneJur suggests where the firm wants a person to decide, for
-- whoever reads the attendance, with the predicate of the hourly check; the actions of the trail; what OneJur does on
-- its own (a card moved, by what the conversation records or by reading the firm's own stages; one a person undid is
-- not counted); and the numbers of the funnel: read_messages, the last messages OneJur reads a conversation with;
-- column_most, the newest cards each column of the board draws; loss_reasons, the platform's reasons a card is lost,
-- which every firm has beside its own.
insert into ref.attention_kinds (kind, grp, icon, message_key, for_functions, needs, place, predicate) values
  ('mkt.funnel_suggestion', 'trabalho', 'funil', 'marketing.attention_suggestion', null, '{}', '/marketing/funil',
    'private.attention_funnel_suggestion()'::regprocedure)
on conflict (kind) do update set grp = excluded.grp, icon = excluded.icon, message_key = excluded.message_key,
  for_functions = excluded.for_functions, needs = excluded.needs, place = excluded.place,
  predicate = excluded.predicate;

insert into ref.audit_actions (action, actor_types, description) values
  ('mkt.funnel_card_moved', array['person'], 'Moveu um cartão do Funil, ou trouxe de volta um perdido.'),
  ('mkt.funnel_card_lost', array['person'], 'Marcou um cartão do Funil como perdido, com o motivo.'),
  ('mkt.funnel_move_undone', array['person'], 'Desfez o movimento de um cartão que o OneJur leu na conversa.'),
  ('mkt.funnel_suggestion_answered', array['person'], 'Aceitou ou recusou o movimento que o OneJur sugeriu num cartão.'),
  ('mkt.funnel_value_set', array['person'], 'Deu ou tirou o valor de um cartão do Funil.'),
  ('mkt.funnel_stages_saved', array['person'], 'Mudou as etapas de uma área do Funil ou os motivos de perda.')
on conflict (action) do update set actor_types = excluded.actor_types, description = excluded.description;

insert into ref.work_kinds (kind, minutes, description, family, position, decision) values
  ('mkt.card_moved', 1, 'Moveu um cartão do Funil pelo que a conversa mostrou.', 'atendimento', 95, 'move_funnel_card')
on conflict (kind) do update set minutes = excluded.minutes, description = excluded.description,
  family = excluded.family, position = excluded.position, decision = excluded.decision;

insert into ref.settings (key, value) values
  ('funnel', '{"read_messages": 30, "column_most": 50, "loss_reasons": ["Contratou outro escritório", "Achou caro", "Não tem direito", "Sem resposta", "Outro motivo"]}'::jsonb)
on conflict (key) do nothing;
