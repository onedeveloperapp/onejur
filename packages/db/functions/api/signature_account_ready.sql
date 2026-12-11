-- The firm's signature account just connected (parity CA-050): every open case with an issued paper never sent to be
-- signed is asked to advance now, so where OneJur sends alone the papers go without waiting for the hourly net. Who
-- manages the firm account, at aal2. Answers how many cases it asked.
create or replace function api.signature_account_ready() returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
begin
  if auth.uid() is null or v_firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if private.firm_role()::text not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  return (select count(private.enqueue('cases.advance', c.id::text, c.org_id))::int
          from cases.cases c
          where c.org_id = v_firm and c.stage not in ('closed', 'refused')
            and exists (select 1 from docs.case_papers x
                        where x.case_id = c.id and x.state = 'issued' and x.document_id is not null
                          and not exists (select 1 from docs.signature_envelopes e
                                          where e.paper_id = x.id and e.document_id = x.document_id)));
end
$$;
