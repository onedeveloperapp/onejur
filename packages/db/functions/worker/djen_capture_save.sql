-- Keeps what one listing of the DJEN gave a registration (parity TB-023, TB-029): each communication once in the firm,
-- by the DJEN's hash, with its lawsuit and case when the firm has that number; a communication the court cancelled after
-- it was kept is said cancelled, and what came of it goes to be seen again; the reading moves to the last day read
-- whole. What cannot be kept (no hash, a day that is not one) is counted, never guessed. Returns the counts.
create or replace function worker.djen_capture_save(p_registration uuid, p_org uuid, p_items jsonb, p_through date)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_user uuid := (select b.user_id from core.bar_registrations b where b.id = p_registration);
  item jsonb;
  v_hash text;
  v_day date;
  v_cnj text;
  v_court text;
  v_kept int := 0;
  v_new int := 0;
  v_skipped int := 0;
  v_id uuid;
  v_inserted boolean;
  pub lawsuits.publications;
begin
  if v_user is null or not exists (select 1 from lawsuits.djen_reads r
                                   where r.registration_id = p_registration and r.org_id = p_org) then
    return jsonb_build_object('kept', 0, 'new', 0, 'skipped', 0, 'gone', true);
  end if;
  for item in select value from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    v_hash := btrim(coalesce(item ->> 'hash', ''));
    v_court := upper(btrim(coalesce(item ->> 'court', '')));
    v_cnj := nullif(regexp_replace(coalesce(item ->> 'cnj', ''), '[^0-9]', '', 'g'), '');
    begin
      v_day := (item ->> 'availableOn')::date;
    exception when others then
      v_day := null;
    end;
    if char_length(v_hash) not between 4 and 200 or v_day is null or v_court !~ '^[A-Z0-9]{2,8}$'
       or char_length(coalesce(item ->> 'text', '')) > 200000 then
      v_skipped := v_skipped + 1;
      continue;
    end if;
    if v_cnj is not null and v_cnj !~ '^[0-9]{20}$' then
      v_cnj := null;
    end if;
    insert into lawsuits.publications as p (org_id, hash, court, cnj, available_on, kind, document_type, body, link,
      unit, class_name, active, cancel_reason, cancelled_at, parties, lawyers, origin, lawsuit_id, case_id, ack_user)
    select p_org, v_hash, v_court, v_cnj, v_day, left(coalesce(nullif(btrim(item ->> 'kind'), ''), 'Comunicação'), 80),
           left(nullif(btrim(item ->> 'documentType'), ''), 120), coalesce(item ->> 'text', ''),
           left(nullif(btrim(item ->> 'link'), ''), 1000), left(nullif(btrim(item ->> 'unit'), ''), 300),
           left(nullif(btrim(item ->> 'className'), ''), 200), coalesce((item ->> 'active')::boolean, true),
           left(nullif(btrim(item ->> 'cancelReason'), ''), 1000),
           case when coalesce((item ->> 'active')::boolean, true) then null else now() end,
           case when jsonb_typeof(item -> 'parties') = 'array' then item -> 'parties' else '[]'::jsonb end,
           case when jsonb_typeof(item -> 'lawyers') = 'array' then item -> 'lawyers' else '[]'::jsonb end,
           'oab', l.id, l.case_id, v_user
    from (select 1) one
    left join lawsuits.lawsuits l on l.org_id = p_org and l.cnj = v_cnj and v_cnj is not null
    on conflict (org_id, hash) do nothing
    returning p.id into v_id;
    v_inserted := v_id is not null;
    if v_inserted then
      v_new := v_new + 1;
      perform private.enqueue('lawsuits.publication_read', v_id::text, p_org);
    else
      select * into pub from lawsuits.publications x where x.org_id = p_org and x.hash = v_hash for update;
      -- The court cancelled it after it was kept: said cancelled, and the deadlines that came of it seen again.
      if pub.active and not coalesce((item ->> 'active')::boolean, true) then
        update lawsuits.publications
        set active = false, cancelled_at = now(), cancel_reason = left(nullif(btrim(item ->> 'cancelReason'), ''), 1000)
        where id = pub.id;
        update lawsuits.deadlines
        set status = 'review', review_reason = 'publication_cancelled', updated_at = now()
        where publication_id = pub.id and status in ('counting', 'to_confirm', 'open');
        perform private.deadline_lines(d.id) from lawsuits.deadlines d where d.publication_id = pub.id;
      end if;
    end if;
    v_kept := v_kept + 1;
    v_id := null;
  end loop;
  update lawsuits.djen_reads
  set through = greatest(coalesce(through, p_through), p_through), left_out = left_out + v_skipped
  where registration_id = p_registration and org_id = p_org;
  return jsonb_build_object('kept', v_kept, 'new', v_new, 'skipped', v_skipped);
end
$$;
