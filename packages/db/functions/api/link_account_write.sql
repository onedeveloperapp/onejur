-- The client writes what happened on the link (parity CA-073): an account of the case, of the person of the link,
-- ready at once, and the order of the facts written again with it. Returns the account.
create or replace function api.link_account_write(p_token text, p_text text) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s cases.client_link_state := private.client_link_open(p_token);
  v_text text := btrim(coalesce(p_text, ''));
  v_id uuid;
begin
  if char_length(v_text) not between 20 and 30000 then
    raise exception 'account_text_invalid' using errcode = '22023';
  end if;
  if (select count(*) from cases.accounts x where x.case_id = s.case_id)
     >= coalesce(((select private.knobs()) ->> 'accounts_max')::int, 20) then
    raise exception 'too_many_accounts' using errcode = '22023';
  end if;
  insert into cases.accounts (org_id, case_id, party_id, link_id, source, kind, text, state, ready_at)
  values (s.org_id, s.case_id, s.party_id, s.id, 'link', 'text', v_text, 'ready', now())
  returning id into v_id;
  perform private.account_sent(v_id);
  return v_id;
end
$$;
