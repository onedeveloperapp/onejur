-- The hiring (docs/PLANO.md F11; parity TR-067 to TR-073): what waits of a vacancy's candidates, with the predicate of
-- the hourly check; the actions of the trail; what OneJur does in the selection, by family; and the hiring's numbers.
-- The kinds of work are generated from apps/web/src/domains/equipe/work/kinds.vagas.ts (seeds/_gerado).

-- The candidates of an open vacancy nobody moved for days, for each person who sees the vacancy (TR-025, TR-073): one
-- line per vacancy and person (for_user), its words in the equipe catalog with how many wait.
insert into ref.attention_kinds (kind, grp, icon, message_key, for_functions, needs, place, predicate) values
  ('work.candidatos_parados', 'equipe', 'equipe', 'equipe.vagas.attention_waiting', null, '{}', '/equipe/vagas',
    'private.attention_candidates_waiting()'::regprocedure)
on conflict (kind) do update set grp = excluded.grp, icon = excluded.icon, message_key = excluded.message_key,
  for_functions = excluded.for_functions, needs = excluded.needs, place = excluded.place,
  predicate = excluded.predicate;

insert into ref.audit_actions (action, actor_types, description) values
  ('work.vacancy_created', array['person'], 'Escreveu uma vaga nova.'),
  ('work.vacancy_saved', array['person'], 'Mudou uma vaga, os critérios ou quem entrevista.'),
  ('work.vacancy_published', array['person'], 'Publicou uma vaga com o link público, conferidos os critérios.'),
  ('work.vacancy_closed', array['person'], 'Fechou uma vaga, e quem não aceitou o banco de talentos saiu.'),
  ('work.candidate_added', array['person', 'system', 'ai', 'client'], 'Pôs um candidato numa vaga.'),
  ('work.candidate_applied', array['client'], 'Uma pessoa se candidatou pelo link público da vaga.'),
  ('work.candidate_moved', array['person'], 'Moveu um candidato no quadro da vaga.'),
  ('work.candidate_not_followed', array['person'], 'Disse que um candidato não seguiu.'),
  ('work.candidate_mark_corrected', array['person'], 'Corrigiu o que o OneJur marcou de um critério, com o motivo.'),
  ('work.candidate_commented', array['person'], 'Comentou um candidato.'),
  ('work.candidate_bank_left', array['person'], 'Tirou uma pessoa do banco de talentos, a pedido dela.'),
  ('work.resume_read', array['ai', 'system'], 'Leu um currículo, sem a foto, contra os critérios da vaga.')
on conflict (action) do update set actor_types = excluded.actor_types, description = excluded.description;

-- What OneJur does in the selection, counted where it spares a person (the minutes the operator's data).
insert into ref.work_kinds (kind, minutes, description, family, position) values
  ('work.resume_read', 5, 'Leu um currículo contra os critérios da vaga.', 'escritorio', 1110),
  ('work.candidate_from_conversation', 3, 'Pôs na seleção de uma vaga quem escreveu sobre ela na conversa.',
    'escritorio', 1120),
  ('work.resume_from_conversation', 2, 'Juntou ao candidato o currículo que ele mandou na conversa.', 'escritorio',
    1130)
on conflict (kind) do nothing;

-- hiring: stale_days how many days with nobody moving a candidate make them wait (TR-025); applications_hour how many
-- résumés the public pages of a firm take in an hour.
insert into ref.settings (key, value) values
  ('hiring', '{"stale_days": 3, "applications_hour": 60}'::jsonb)
on conflict (key) do nothing;
