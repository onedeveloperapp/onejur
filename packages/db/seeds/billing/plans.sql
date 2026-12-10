-- The plans as data (rule 4; D6, D7). The courtesy is what a firm founded by the operator's invitation gets until
-- there is a price (D5); its limits are provisional until the owner gives the commercial terms (D7, docs/temporario.json
-- limites-provisorios-da-cortesia). A change of limits reaches the firms already on the plan only when their
-- entitlements are written again.
insert into billing.plans (key, name, monthly_cents, on_sale, limits, position) values
  ('cortesia', 'Cortesia', null, false, '{"assentos_max": 10}'::jsonb, 0)
on conflict (key) do update set name = excluded.name, monthly_cents = excluded.monthly_cents,
  on_sale = excluded.on_sale, limits = excluded.limits, position = excluded.position;
