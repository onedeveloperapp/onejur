-- The kinds of attention of the platform's own domains (docs/PLANO.md 4.2): each with its group, icon, words (the
-- domain's catalog by message_key), who it waits for, the page that answers it and the predicate of the hourly check.
-- A seed, because a kind names a function, which the seeds find already made.
insert into ref.attention_kinds (kind, grp, icon, message_key, for_functions, needs, place, predicate) values
  ('core.support_request', 'conta', 'suporte', 'identidade.attention_support_request', null, array['decides'],
    '/settings/suporte', 'private.attention_support_request()'::regprocedure),
  ('billing.payment_failed', 'conta', 'cobranca', 'escritorio.attention_payment_failed', null, array['manages'],
    '/settings/plano', 'private.attention_payment_failed()'::regprocedure),
  ('billing.checkout_pending', 'conta', 'cobranca', 'escritorio.attention_checkout_pending', null, array['manages'],
    '/assinatura', 'private.attention_checkout_pending()'::regprocedure),
  ('core.setup_signer', 'conta', 'configuracao', 'identidade.attention_setup_signer', null, array['decides'],
    '/equipe', 'private.attention_setup_signer()'::regprocedure),
  ('core.setup_office', 'conta', 'configuracao', 'identidade.attention_setup_office', null, array['manages'],
    '/configurar?passo=escritorio', 'private.attention_setup_office()'::regprocedure),
  ('core.setup_operation', 'conta', 'configuracao', 'identidade.attention_setup_operation', null, array['manages'],
    '/configurar?passo=operacao', 'private.attention_setup_operation()'::regprocedure),
  ('core.setup_team', 'conta', 'configuracao', 'identidade.attention_setup_team', null, array['manages'],
    '/configurar?passo=equipe', 'private.attention_setup_team()'::regprocedure),
  ('core.setup_personality', 'conta', 'configuracao', 'identidade.attention_setup_personality', null,
    array['manages'], '/configurar?passo=perfil', 'private.attention_setup_personality()'::regprocedure),
  ('core.setup_area_scripts', 'conta', 'configuracao', 'identidade.attention_setup_area_scripts', null,
    array['manages'], '/configurar?passo=roteiros', 'private.attention_setup_area_scripts()'::regprocedure),
  ('core.my_whatsapp', 'conta', 'configuracao', 'identidade.attention_my_whatsapp', null, '{}',
    '/configurar?passo=voce', 'private.attention_my_whatsapp()'::regprocedure),
  ('core.my_bar', 'conta', 'configuracao', 'identidade.attention_my_bar', null, '{}',
    '/configurar?passo=voce', 'private.attention_my_bar()'::regprocedure),
  ('ai.approval_waiting', 'trabalho', 'tarefa', 'ia.attention_approval', null, '{}', null,
    'private.attention_ai_approval()'::regprocedure),
  ('ai.quota_high', 'conta', 'cobranca', 'ia.attention_quota', null, array['manages'], '/settings/plano',
    'private.attention_ai_quota()'::regprocedure)
on conflict (kind) do update set grp = excluded.grp, icon = excluded.icon, message_key = excluded.message_key,
  for_functions = excluded.for_functions, needs = excluded.needs, place = excluded.place,
  predicate = excluded.predicate;
