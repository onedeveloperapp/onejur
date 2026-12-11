-- The kinds of attention of the platform's own domains (docs/PLANO.md 4.2): each with its group, icon, words (the
-- domain's catalog by message_key), who it waits for, the page that answers it and the predicate of the hourly check.
-- A seed, because a kind names a function, which the seeds find already made.
insert into ref.attention_kinds (kind, grp, icon, message_key, for_functions, needs, place, predicate) values
  ('core.support_request', 'conta', 'suporte', 'identidade.attention_support_request', null, array['decides'],
    '/settings/suporte', 'private.attention_support_request()'::regprocedure),
  ('billing.payment_failed', 'conta', 'cobranca', 'escritorio.attention_payment_failed', null, array['manages'],
    '/settings/plano', 'private.attention_payment_failed()'::regprocedure),
  ('billing.checkout_pending', 'conta', 'cobranca', 'escritorio.attention_checkout_pending', null, array['manages'],
    '/assinatura', 'private.attention_checkout_pending()'::regprocedure)
on conflict (kind) do update set grp = excluded.grp, icon = excluded.icon, message_key = excluded.message_key,
  for_functions = excluded.for_functions, needs = excluded.needs, place = excluded.place,
  predicate = excluded.predicate;
