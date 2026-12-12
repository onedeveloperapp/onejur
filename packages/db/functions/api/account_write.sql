-- A person of the firm writes what the client told them (parity CA-030, CA-032: the firm may complete the account): an
-- account of the case, ready at once, and the order of the facts written again with it. Returns the account.
create or replace function api.account_write(p_case uuid, p_text text) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  c cases.cases := private.account_case_writer(p_case);
  v_text text := btrim(coalesce(p_text, ''));
  v_id uuid;
begin
  if char_length(v_text) not between 20 and 30000 then
    raise exception 'account_text_invalid' using errcode = '22023';
  end if;
  if (select count(*) from cases.accounts x where x.case_id = c.id)
     >= coalesce(((select private.knobs()) ->> 'accounts_max')::int, 20) then
    raise exception 'too_many_accounts' using errcode = '22023';
  end if;
  insert into cases.accounts (org_id, case_id, source, kind, text, state, ready_at, created_by)
  values (c.org_id, c.id, 'firm', 'text', v_text, 'ready', now(), auth.uid())
  returning id into v_id;
  perform private.account_sent(v_id);
  return v_id;
end
$$;
