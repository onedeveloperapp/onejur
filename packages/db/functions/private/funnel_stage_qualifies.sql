-- Whether a card that reaches a stage is qualified (parity MK-006, "qualificados" of the origins): OneJur's "Com uma
-- pessoa" and "Proposta", and every stage the firm added, whose line says something happened beyond the first contact.
create or replace function private.funnel_stage_qualifies(p_stage uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce((select s.key is null or s.key in ('com_pessoa', 'proposta') from mkt.funnel_stages s
                   where s.id = p_stage), false)
$$;
