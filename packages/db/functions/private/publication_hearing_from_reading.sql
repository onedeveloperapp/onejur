-- The hearing a publication of a hearing marks (parity TB-026, TB-050, TB-056): once it is triaged as one and has a
-- lawsuit of the firm, the hearing the rule accepted of OneJur's reading is registered in the court's zone, where the
-- firm lets OneJur do it (publication_hearing), with the lawsuit's first lawyer going to it as OneJur's choice;
-- otherwise, or with nothing accepted, the publication waits for a person to register it or say it is settled.
create or replace function private.publication_hearing_from_reading(p_publication uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  p lawsuits.publications;
  r lawsuits.publication_readings;
  a jsonb;
  v_zone text;
  v_at timestamptz;
  v_id uuid;
  v_lawyer uuid;
begin
  select * into p from lawsuits.publications x where x.id = p_publication;
  if p.category is distinct from 'audiencia' or p.lawsuit_id is null or p.deadline_settled_at is not null or not p.active
     or exists (select 1 from lawsuits.hearings h where h.publication_id = p.id) then
    perform private.attention_close('lawsuits.publication_no_hearing', p.org_id, 'publication', p.id::text);
    return;
  end if;
  select * into r from lawsuits.publication_readings x where x.publication_id = p.id;
  if r.publication_id is null or p.read_status in ('waiting', 'reading') then
    return;
  end if;
  a := r.hearing -> 'accepted';
  if jsonb_typeof(a) = 'object' and (a ->> 'day') is not null and (a ->> 'time') is not null
     and (select m.mode from private.autonomy_mode(p.org_id, 'publication_hearing') m) = 'auto' then
    select c.zone into v_zone from lawsuits.lawsuits l join ref.courts c on c.acronym = l.court where l.id = p.lawsuit_id;
    v_zone := coalesce(v_zone, 'America/Sao_Paulo');
    v_at := ((a ->> 'day') || ' ' || left(a ->> 'time', 5))::timestamp at time zone v_zone;
    select w.user_id into v_lawyer from lawsuits.lawyers w where w.lawsuit_id = p.lawsuit_id order by w.position limit 1;
    insert into lawsuits.hearings (org_id, lawsuit_id, case_id, publication_id, kind, starts_at, zone, mode, place, link,
      attendee_user, attendee_alone, origin)
    select p.org_id, p.lawsuit_id, l.case_id, p.id,
           case when a ->> 'kind' in ('conciliacao', 'instrucao', 'una') then a ->> 'kind' else 'outra' end,
           v_at, v_zone,
           case when a ->> 'mode' in ('presencial', 'videoconferencia', 'hibrida') then a ->> 'mode' else 'presencial' end,
           left(nullif(a ->> 'place', ''), 300), case when a ->> 'link' ~ '^https://' then left(a ->> 'link', 500) end,
           v_lawyer, v_lawyer is not null, 'publication'
    from lawsuits.lawsuits l where l.id = p.lawsuit_id
    returning id into v_id;
    perform private.record_work('lawsuits.hearing_recorded', p.org_id, p.case_id, 'hearing', v_id::text);
    if v_lawyer is not null then
      perform private.record_work('lawsuits.hearing_attendee', p.org_id, p.case_id, 'hearing', v_id::text);
    end if;
    perform private.hearing_lines(v_id);
    perform private.attention_close('lawsuits.publication_no_hearing', p.org_id, 'publication', p.id::text);
    return;
  end if;
  perform private.attention_open('lawsuits.publication_no_hearing', p.org_id, 'publication', p.id::text, p.case_id,
    null, null, null, null, jsonb_build_object('code', coalesce(r.hearing ->> 'code', 'not_read')));
end
$$;
