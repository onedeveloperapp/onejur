-- The person adds a registration at the bar (parity ID-020): one per state, one principal, and a registration is one
-- person's in the whole platform, said without saying whose. The number is cleaned as the bar writes it: digits and
-- an ending letter, no zeros before. On the record; the team's mark of the person's firm moves; a firm still to say
-- its areas has the DJEN of it read to propose them (TB-035). Returns its id.
create or replace function api.add_bar_registration(p_uf text, p_number text, p_kind text default 'principal')
returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  clean_uf text := upper(btrim(coalesce(p_uf, '')));
  clean_number text := ltrim(upper(regexp_replace(coalesce(p_number, ''), '[^0-9A-Za-z]', '', 'g')), '0');
  clean_kind text := coalesce(nullif(btrim(p_kind), ''), 'principal');
  new_id uuid;
begin
  if uid is null or not private.aal_ok() then
    raise exception 'no_session' using errcode = '42501';
  end if;
  if clean_uf not in ('AC', 'AL', 'AM', 'AP', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MG', 'MS', 'MT', 'PA', 'PB', 'PE',
      'PI', 'PR', 'RJ', 'RN', 'RO', 'RR', 'RS', 'SC', 'SE', 'SP', 'TO')
     or clean_number !~ '^[1-9][0-9]{0,6}[A-Z]?$' or clean_kind not in ('principal', 'suplementar') then
    raise exception 'registration_invalid' using errcode = '22023';
  end if;
  if exists (select 1 from core.bar_registrations r where r.user_id = uid and r.uf = clean_uf) then
    raise exception 'state_already_registered' using errcode = '23505';
  end if;
  if clean_kind = 'principal'
     and exists (select 1 from core.bar_registrations r where r.user_id = uid and r.kind = 'principal') then
    raise exception 'principal_already_registered' using errcode = '23505';
  end if;
  begin
    insert into core.bar_registrations (user_id, uf, number, kind)
    values (uid, clean_uf, clean_number, clean_kind)
    returning id into new_id;
  exception when unique_violation then
    raise exception 'registration_in_use' using errcode = '23505';
  end;
  perform private.record_audit('core.bar_registration_added', private.firm(), 'bar_registration', new_id::text,
    jsonb_build_object('uf', clean_uf, 'kind', clean_kind));
  perform private.mark_firm(private.firm(), 'equipe');
  perform private.firm_xray_ask(private.firm(), clean_uf, clean_number);
  return new_id;
end
$$;
