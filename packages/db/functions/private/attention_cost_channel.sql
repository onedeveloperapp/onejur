-- The predicate of mkt.canal_a_confirmar (the hourly check of attention): each firm of open books with costs of
-- marketing of the last year that wait for a person's word on their channel, with how many
-- (private.cost_channel_attention counts the same).
create or replace function private.attention_cost_channel() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select m.org_id, 'firm', m.org_id::text, null::uuid, null::uuid, null::timestamptz, null::timestamptz,
         null::timestamptz, jsonb_build_object('count', count(*)), null::core.firm_function[]
  from private.marketing_costs(null, private.brasilia_today() - 365) m
  join fin.firm_settings s on s.org_id = m.org_id and s.opened_on is not null
  where m.channel is null and (m.proposed_channel is not null or m.ai_failed)
  group by m.org_id
$$;
