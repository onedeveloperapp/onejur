-- The operator sets the ways OneJur files on a court's screen, with the court's written rule read (parity TB-108,
-- TB-087; the owner of ONE, 2026-10-15: no way before the rule was read): the table refuses a way with no rule, and
-- OneJur's browser where the login asks the certificate. Saving a row OneJur registered by itself (found_at, its ways
-- on before the rules were read) takes it out of those: from then on a way needs the rule and the day it was read.
create or replace function admin.screen_system_save(p_key text, p_ways text[], p_rule_note text, p_rule_read_on date,
  p_asks_contact boolean) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s ref.screen_systems;
begin
  if not private.operator_ok() then
    raise exception 'not_operator' using errcode = '42501';
  end if;
  select * into s from ref.screen_systems x where x.key = p_key for update;
  if not found then
    raise exception 'system_unknown' using errcode = 'P0002';
  end if;
  begin
    update ref.screen_systems set ways = coalesce(p_ways, '{}'), rule_note = nullif(btrim(coalesce(p_rule_note, '')), ''),
      rule_read_on = p_rule_read_on, asks_contact = coalesce(p_asks_contact, false), found_at = null,
      updated_by = auth.uid(),
      updated_at = now()
    where key = p_key;
  exception when check_violation then
    raise exception 'ways_invalid' using errcode = '22023';
  end;
  perform private.record_audit('admin.screen_system_saved', null, 'screen_system', p_key,
    jsonb_build_object('before', to_jsonb(s.ways), 'after', to_jsonb(coalesce(p_ways, '{}'))));
end
$$;
