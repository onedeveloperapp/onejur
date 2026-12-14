-- A person registers or changes a hearing of a lawsuit (parity TB-049): the kind, the day and hour in the court's zone
-- (another zone where the comarca keeps one), presencial, by video or both, with the place or the link. With nobody
-- chosen, the lawsuit's first lawyer goes, as OneJur's choice. A held or cancelled hearing is not changed here. A new
-- hearing may be the one a publication of its lawsuit marked (the Agenda's list of what owes a hearing, TR-043): it
-- keeps the publication, which then owes nothing more. Returns the hearing.
create or replace function api.hearing_save(p_lawsuit uuid, p_hearing uuid, p_input jsonb) returns uuid
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado', 'controladoria']::core.firm_function[]);
  l lawsuits.lawsuits;
  h lawsuits.hearings;
  v_zone text;
  v_at timestamptz;
  v_kind text := coalesce(nullif(p_input ->> 'kind', ''), 'outra');
  v_mode text := coalesce(nullif(p_input ->> 'mode', ''), 'presencial');
  v_place text := nullif(btrim(coalesce(p_input ->> 'place', '')), '');
  v_link text := nullif(btrim(coalesce(p_input ->> 'link', '')), '');
  v_lawyer uuid;
  v_pub uuid := nullif(p_input ->> 'publication', '')::uuid;
  v_id uuid;
begin
  select * into l from lawsuits.lawsuits x where x.id = p_lawsuit and x.org_id = firm;
  if not found then
    raise exception 'lawsuit_not_found' using errcode = 'P0002';
  end if;
  v_zone := coalesce(nullif(p_input ->> 'zone', ''), (select c.zone from ref.courts c where c.acronym = l.court),
                     'America/Sao_Paulo');
  if v_zone !~ '^America/[A-Za-z_]+$' or not exists (select 1 from pg_timezone_names z where z.name = v_zone) then
    raise exception 'hearing_zone' using errcode = '22023';
  end if;
  begin
    v_at := ((p_input ->> 'day') || ' ' || (p_input ->> 'time'))::timestamp at time zone v_zone;
  exception when others then
    raise exception 'hearing_when' using errcode = '22023';
  end;
  if v_at is null or (p_input ->> 'time') !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then
    raise exception 'hearing_when' using errcode = '22023';
  end if;
  if v_kind not in ('conciliacao', 'instrucao', 'una', 'outra') or v_mode not in ('presencial', 'videoconferencia', 'hibrida') then
    raise exception 'hearing_kind' using errcode = '22023';
  end if;
  if v_link is not null and v_link !~ '^https://' then
    raise exception 'hearing_link' using errcode = '22023';
  end if;
  if v_mode in ('videoconferencia', 'hibrida') and v_link is null and v_place is null then
    raise exception 'hearing_where' using errcode = '22023';
  end if;
  if p_hearing is not null then
    select * into h from lawsuits.hearings x where x.id = p_hearing and x.org_id = firm and x.lawsuit_id = l.id for update;
    if not found then
      raise exception 'hearing_not_found' using errcode = 'P0002';
    end if;
    if h.status <> 'scheduled' then
      raise exception 'hearing_closed' using errcode = '22023';
    end if;
    update lawsuits.hearings
    set kind = v_kind, starts_at = v_at, zone = v_zone, mode = v_mode, place = left(v_place, 300),
        link = left(v_link, 500), updated_at = now()
    where id = h.id;
    v_id := h.id;
  else
    if v_pub is not null and not exists (
      select 1 from lawsuits.publications p
      where p.id = v_pub and p.org_id = firm and p.lawsuit_id = l.id and p.category = 'audiencia'
        and not exists (select 1 from lawsuits.hearings w where w.publication_id = p.id)) then
      raise exception 'publication_not_found' using errcode = 'P0002';
    end if;
    select w.user_id into v_lawyer from lawsuits.lawyers w where w.lawsuit_id = l.id order by w.position limit 1;
    insert into lawsuits.hearings (org_id, lawsuit_id, case_id, publication_id, kind, starts_at, zone, mode, place,
      link, attendee_user, attendee_alone, origin, created_by)
    values (firm, l.id, l.case_id, v_pub, v_kind, v_at, v_zone, v_mode, left(v_place, 300), left(v_link, 500),
            v_lawyer, v_lawyer is not null, 'person', auth.uid())
    returning id into v_id;
    if v_pub is not null then
      perform private.attention_close('lawsuits.publication_no_hearing', firm, 'publication', v_pub::text);
    end if;
    if v_lawyer is not null then
      perform private.record_work('lawsuits.hearing_attendee', firm, l.case_id, 'hearing', v_id::text);
    end if;
  end if;
  perform private.hearing_lines(v_id);
  perform private.record_audit('lawsuits.hearing_saved', firm, 'hearing', v_id::text,
    jsonb_build_object('new', p_hearing is null));
  perform private.record_event('case', l.case_id::text, firm, 'case.hearing_saved',
    jsonb_build_object('at', v_at, 'new', p_hearing is null));
  return v_id;
end
$$;
