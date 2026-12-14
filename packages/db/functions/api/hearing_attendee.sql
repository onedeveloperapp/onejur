-- Who goes to a hearing (parity TB-050): a colleague of the firm, someone of the firm's list of who goes with no
-- account, or a new one with name and WhatsApp, who joins the list for the next ones. The person's choice, over
-- OneJur's.
create or replace function api.hearing_attendee(p_hearing uuid, p_user uuid, p_contact uuid, p_new jsonb)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado', 'controladoria']::core.firm_function[]);
  h lawsuits.hearings;
  v_contact uuid := p_contact;
  v_name text := btrim(coalesce(p_new ->> 'name', ''));
  v_phone text := regexp_replace(coalesce(p_new ->> 'phone', ''), '[^0-9]', '', 'g');
begin
  select * into h from lawsuits.hearings x where x.id = p_hearing and x.org_id = firm for update;
  if not found then
    raise exception 'hearing_not_found' using errcode = 'P0002';
  end if;
  if h.status <> 'scheduled' then
    raise exception 'hearing_closed' using errcode = '22023';
  end if;
  if num_nonnulls(p_user, p_contact, nullif(v_name, '')) <> 1 then
    raise exception 'attendee_one' using errcode = '22023';
  end if;
  if p_user is not null and not exists (select 1 from core.memberships m where m.user_id = p_user and m.org_id = firm) then
    raise exception 'attendee_not_member' using errcode = '22023';
  end if;
  if p_contact is not null and not exists (select 1 from lawsuits.hearing_contacts c where c.id = p_contact
                                           and c.org_id = firm) then
    raise exception 'attendee_not_found' using errcode = 'P0002';
  end if;
  if v_name <> '' then
    if char_length(v_phone) in (10, 11) then
      v_phone := '55' || v_phone;
    end if;
    if char_length(v_name) not between 2 and 120 or v_phone !~ '^55[1-9][0-9]{9,10}$' then
      raise exception 'attendee_contact' using errcode = '22023';
    end if;
    insert into lawsuits.hearing_contacts as c (org_id, name, phone, created_by)
    values (firm, v_name, v_phone, auth.uid())
    on conflict (org_id, phone) do update set name = excluded.name
    returning c.id into v_contact;
  end if;
  update lawsuits.hearings
  set attendee_user = p_user, attendee_contact = case when p_user is null then v_contact end, attendee_alone = false,
      updated_at = now()
  where id = h.id;
  perform private.hearing_lines(h.id);
  perform private.record_audit('lawsuits.hearing_attendee', firm, 'hearing', h.id::text,
    jsonb_build_object('member', p_user is not null));
end
$$;
