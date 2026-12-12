-- A colleague outside the firm, added or changed (parity AT-028; the owner, 2026-12-03): name, bar registration, city,
-- a phone or an e-mail, and the areas OneJur refers them in, only areas the firm does not serve; the firm declares the
-- colleague knows OneJur passes their contact. Returns the colleague's id.
create or replace function api.colleague_save(p_id uuid, p_name text, p_oab_uf text, p_oab_number text, p_city text,
  p_phone text, p_email text, p_areas text[], p_aware boolean) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  v_id uuid := p_id;
  v_phone text := nullif(regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g'), '');
  v_email text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  v_areas text[] := (select coalesce(array_agg(distinct a), '{}') from unnest(coalesce(p_areas, '{}')) a);
begin
  if not private.attendant_manager() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if coalesce(p_aware, false) = false then
    raise exception 'colleague_not_aware' using errcode = '22023';
  end if;
  if v_phone is not null and v_phone ~ '^55[0-9]{10,11}$' then
    v_phone := substr(v_phone, 3);
  end if;
  if char_length(btrim(coalesce(p_name, ''))) not between 3 and 120
     or upper(btrim(coalesce(p_oab_uf, ''))) !~ '^[A-Z]{2}$'
     or upper(btrim(coalesce(p_oab_number, ''))) !~ '^[0-9]{1,7}[A-Z]?$'
     or char_length(btrim(coalesce(p_city, ''))) not between 2 and 80
     or (v_phone is not null and v_phone !~ '^[0-9]{10,11}$')
     or (v_email is not null and v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$') then
    raise exception 'colleague_invalid' using errcode = '22023';
  end if;
  if v_phone is null and v_email is null then
    raise exception 'colleague_contact_required' using errcode = '22023';
  end if;
  if cardinality(v_areas) = 0 then
    raise exception 'colleague_areas_required' using errcode = '22023';
  end if;
  if exists (select 1 from unnest(v_areas) a where not exists (select 1 from ref.law_areas l where l.key = a
                                                                and l.retired_at is null and l.module_key is null)) then
    raise exception 'law_area_unknown' using errcode = '22023';
  end if;
  if exists (select 1 from core.firm_areas f where f.org_id = firm and f.removed_at is null and f.law_area = any (v_areas)) then
    raise exception 'area_served' using errcode = '22023';
  end if;
  if v_id is null then
    insert into msg.colleagues (org_id, name, oab_uf, oab_number, city, phone, email, position, created_by)
    values (firm, btrim(p_name), upper(btrim(p_oab_uf)), upper(btrim(p_oab_number)), btrim(p_city), v_phone, v_email,
            coalesce((select max(c.position) + 1 from msg.colleagues c where c.org_id = firm), 0), auth.uid())
    returning id into v_id;
  else
    update msg.colleagues
    set name = btrim(p_name), oab_uf = upper(btrim(p_oab_uf)), oab_number = upper(btrim(p_oab_number)),
        city = btrim(p_city), phone = v_phone, email = v_email, aware_at = now(), updated_at = now()
    where id = v_id and org_id = firm and removed_at is null;
    if not found then
      raise exception 'colleague_not_found' using errcode = 'P0002';
    end if;
    delete from msg.colleague_areas a where a.colleague_id = v_id and a.law_area <> all (v_areas);
  end if;
  insert into msg.colleague_areas (colleague_id, org_id, law_area)
  select v_id, firm, a from unnest(v_areas) a
  on conflict do nothing;
  perform private.record_audit('msg.colleague_saved', firm, 'colleague', v_id::text,
    jsonb_build_object('areas', to_jsonb(v_areas)));
  return v_id;
end
$$;
