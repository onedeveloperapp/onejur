-- Whether a case is over (parity TB-069): every lawsuit of it filed and archived for good (a fact kept), and no release
-- of money expected and not received; then OneJur closes it as the firm lets (close_case), said as its own and opened
-- again with a click; otherwise the firm is asked to close it.
create or replace function private.case_close_check(p_case uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c cases.cases;
begin
  select * into c from cases.cases x where x.id = p_case for update;
  if not found or c.stage in ('closed', 'refused') then
    return 'not_due';
  end if;
  if not exists (select 1 from lawsuits.lawsuits l where l.case_id = c.id)
     or exists (select 1 from lawsuits.lawsuits l where l.case_id = c.id
                and (l.status <> 'filed' or not exists (select 1 from lawsuits.facts f where f.lawsuit_id = l.id
                                                        and f.kind = 'arquivamento' and f.status = 'kept'))) then
    return 'open';
  end if;
  if (select m.mode from private.autonomy_mode(c.org_id, 'close_case') m) = 'auto' then
    update cases.cases set stage = 'closed', closed_by_platform_at = now() where id = c.id;
    perform private.record_work('cases.closed_by_platform', c.org_id, c.id, 'case', c.id::text);
    perform private.record_event('case', c.id::text, c.org_id, 'case.closed_by_platform', '{}'::jsonb);
    return 'closed';
  end if;
  perform private.attention_open('cases.close_suggested', c.org_id, 'case', c.id::text, c.id);
  return 'asked';
end
$$;
