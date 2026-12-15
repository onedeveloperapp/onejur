-- The client gives on their link the account they receive their part in (FI-064), always in their own CPF: a Pix key
-- that is their CPF, or an account they say is theirs (bank, agency, account). Kept only by the last digits on any
-- screen; read in full only by who reads the books. On the trail as the client's, with the kind alone.
create or replace function api.link_money_account(p_token text, p_kind text, p_data jsonb) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s cases.client_link_state := private.client_link_open(p_token);
  p core.people;
  v_pix text;
begin
  if private.finance_opened_on(s.org_id) is null then
    raise exception 'link_closed' using errcode = '42501';
  end if;
  select pe.* into p from cases.parties x join core.people pe on pe.id = x.person_id where x.id = s.party_id;
  if p.cpf is null then
    raise exception 'not_own_cpf' using errcode = '22023';
  end if;
  if p_kind = 'pix' then
    v_pix := regexp_replace(coalesce(p_data ->> 'pix_key', ''), '\D', '', 'g');
    if v_pix <> p.cpf then
      raise exception 'not_own_cpf' using errcode = '22023';
    end if;
    insert into fin.client_accounts as a (person_id, org_id, kind, pix_key)
    values (p.id, p.org_id, 'pix', v_pix)
    on conflict (person_id) do update
    set kind = 'pix', pix_key = excluded.pix_key, bank = null, agency = null, account = null, given_at = now();
  elsif p_kind = 'conta' then
    if coalesce(p_data ->> 'own', '') <> 'true' then
      raise exception 'not_own_cpf' using errcode = '22023';
    end if;
    begin
      insert into fin.client_accounts as a (person_id, org_id, kind, bank, agency, account)
      values (p.id, p.org_id, 'conta', nullif(btrim(p_data ->> 'bank'), ''),
              nullif(regexp_replace(coalesce(p_data ->> 'agency', ''), '[^0-9-]', '', 'g'), ''),
              nullif(regexp_replace(coalesce(p_data ->> 'account', ''), '[^0-9xX-]', '', 'g'), ''))
      on conflict (person_id) do update
      set kind = 'conta', pix_key = null, bank = excluded.bank, agency = excluded.agency, account = excluded.account,
          given_at = now();
    exception when check_violation or not_null_violation then
      raise exception 'account_invalid' using errcode = '22023';
    end;
  else
    raise exception 'account_invalid' using errcode = '22023';
  end if;
  perform private.record_audit('fin.client_account_given', s.org_id, 'person', p.id::text,
    jsonb_build_object('kind', p_kind));
end
$$;
