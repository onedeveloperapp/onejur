-- The Results by channel (docs/PLANO.md F12; MK-036 to MK-038): who sells ads, a domain, a host or a site, read by whole
-- words of who charged and of the bill's description (never "meta" alone, a word of Portuguese; the firm's site, its
-- domain and its host are a cost of every channel, Geral); the act of the trail; and the line "canal a confirmar" for
-- who enters in the books.
insert into ref.marketing_vendors (pattern, name, channel) values
  ('meta platforms', 'Meta', 'ads'),
  ('meta ads', 'Meta', 'ads'),
  ('facebook', 'Facebook', 'ads'),
  ('facebk', 'Facebook', 'ads'),
  ('instagram', 'Instagram', 'ads'),
  ('google ads', 'Google Ads', 'ads'),
  ('google', 'Google', 'ads'),
  ('youtube', 'YouTube', 'ads'),
  ('tiktok', 'TikTok', 'ads'),
  ('kwai', 'Kwai', 'ads'),
  ('linkedin', 'LinkedIn', 'ads'),
  ('microsoft advertising', 'Microsoft Advertising', 'ads'),
  ('bing ads', 'Bing Ads', 'ads'),
  ('pinterest', 'Pinterest', 'ads'),
  ('taboola', 'Taboola', 'ads'),
  ('outbrain', 'Outbrain', 'ads'),
  ('registro br', 'Registro.br', 'general'),
  ('hostinger', 'Hostinger', 'general'),
  ('hostgator', 'HostGator', 'general'),
  ('locaweb', 'Locaweb', 'general'),
  ('godaddy', 'GoDaddy', 'general'),
  ('wix', 'Wix', 'general')
on conflict (pattern) do update set name = excluded.name, channel = excluded.channel;

insert into ref.audit_actions (action, actor_types, description) values
  ('mkt.cost_channel_set', array['person'],
   'Deu o canal de marketing de um custo, ou confirmou o que o OneJur propôs, com o que ele tinha proposto.')
on conflict (action) do update set actor_types = excluded.actor_types, description = excluded.description;

insert into ref.attention_kinds (kind, grp, icon, message_key, for_functions, needs, place, predicate) values
  ('mkt.canal_a_confirmar', 'financeiro', 'dinheiro', 'marketing.attention_cost_channel', null,
    array['books_operate'], '/marketing/resultados?custos=1', 'private.attention_cost_channel()'::regprocedure)
on conflict (kind) do update set grp = excluded.grp, icon = excluded.icon, message_key = excluded.message_key,
  for_functions = excluded.for_functions, needs = excluded.needs, place = excluded.place,
  predicate = excluded.predicate;
