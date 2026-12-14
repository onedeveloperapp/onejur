-- A decision the rules could not read (parity TB-028): the firm is asked whether it is the lawsuit's judgment, once.
create or replace function worker.judgment_ask(p_publication uuid) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p lawsuits.publications;
begin
  select * into p from lawsuits.publications x where x.id = p_publication;
  if not found or p.lawsuit_id is null or p.judgment is not null or p.category is distinct from 'decisao' then
    return false;
  end if;
  update lawsuits.publications set judgment_asked_at = coalesce(judgment_asked_at, now()) where id = p.id;
  perform private.attention_open('lawsuits.judgment_unclear', p.org_id, 'publication', p.id::text, p.case_id);
  return true;
end
$$;
