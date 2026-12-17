-- The Conteúdo (docs/PLANO.md F12; MK-039 to MK-054): the actions of the trail; what OneJur does on its own (a week's
-- reading of an area's questions, a pauta written and checked by the OAB's rule, a pauta shortened to fit the art, an
-- art drawn in the firm's brand;
-- family escritorio, counted apart for a test firm); and the lines that wait for a person: the settings the first
-- time, for who decides; the pieces that wait for a lawyer's approval, for the lawyers at the OAB who may approve;
-- the pieces approved that wait to be published, for the firm's lawyers.
insert into ref.audit_actions (action, actor_types, description) values
  ('mkt.content_settings_saved', array['person'], 'Deu ou mudou os ajustes do Conteúdo do escritório.'),
  ('mkt.content_declined', array['person'], 'Deixou o Conteúdo do escritório para depois, na primeira vez.'),
  ('mkt.content_requested', array['person'], 'Pediu ao OneJur uma peça do Conteúdo com as próprias palavras.'),
  ('mkt.content_piece_dropped', array['person'], 'Tirou uma peça do quadro do Conteúdo.'),
  ('mkt.content_validated_now', array['person'], 'Levou uma peça escrita à validação do advogado antes do dia.'),
  ('mkt.content_art_asked', array['person'], 'Pediu a arte de uma peça do Conteúdo antes do dia, ou de novo.'),
  ('mkt.content_art_theme_saved', array['person'], 'Escolheu o tema das artes do Conteúdo do escritório.'),
  ('mkt.content_change_requested', array['person'], 'Pediu uma mudança numa peça do Conteúdo.'),
  ('mkt.content_piece_approved', array['person'], 'Aprovou uma peça do Conteúdo para publicar.'),
  ('mkt.content_piece_published', array['person'], 'Marcou uma peça do Conteúdo como publicada, com o link.')
on conflict (action) do update set actor_types = excluded.actor_types, description = excluded.description;

insert into ref.work_kinds (kind, minutes, description, family, position, decision) values
  ('mkt.topics_read', 20, 'Leu as perguntas do atendimento de uma área e achou os assuntos mais perguntados.',
    'escritorio', 1200, null),
  ('mkt.pauta_written', 45, 'Escreveu a pauta de uma peça de conteúdo e a conferiu pela regra da OAB.', 'escritorio',
    1210, null),
  ('mkt.pauta_shortened', 5, 'Encurtou os slides de uma peça de conteúdo que não cabiam na arte.', 'escritorio', 1220,
    null),
  ('mkt.art_drawn', 30, 'Desenhou a arte de uma peça de conteúdo na marca do escritório.', 'escritorio', 1230, null)
on conflict (kind) do update set minutes = excluded.minutes, description = excluded.description,
  family = excluded.family, position = excluded.position, decision = excluded.decision;

insert into ref.attention_kinds (kind, grp, icon, message_key, for_functions, needs, place, predicate) values
  ('mkt.conteudo_ajustes', 'escritorio', 'configuracao', 'marketing.attention_content_settings', null,
    array['decides'], '/marketing/conteudo?ajustes=1', 'private.attention_content_settings()'::regprocedure),
  ('mkt.peca_validacao', 'trabalho', 'peca', 'marketing.attention_content_validation',
    array['socio', 'advogado']::core.firm_function[], array['bar'], '/marketing/conteudo',
    'private.attention_content_validation()'::regprocedure),
  ('mkt.peca_publicar', 'trabalho', 'peca', 'marketing.attention_content_publish',
    array['socio', 'advogado']::core.firm_function[], '{}', '/marketing/conteudo',
    'private.attention_content_publish()'::regprocedure)
on conflict (kind) do update set grp = excluded.grp, icon = excluded.icon, message_key = excluded.message_key,
  for_functions = excluded.for_functions, needs = excluded.needs, place = excluded.place,
  predicate = excluded.predicate;

-- The Artes (MK-050 to MK-054): the most slides a piece is drawn with, the hours an art asked waits to be drawn before
-- OneJur gives it up and the piece goes to the lawyer with its texts, and the rounds OneJur shortens what did not fit
-- before the lawyer has it.
insert into ref.settings (key, value) values
  ('content_arts', '{"max_slides": 10, "timeout_hours": 48, "rounds": 3}'::jsonb)
on conflict (key) do nothing;
