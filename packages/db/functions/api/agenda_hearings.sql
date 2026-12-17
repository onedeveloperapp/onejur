-- The list of the firm's hearings (parity TR-043), where every count of hearings leads: the next ones, those past with
-- no result said, the held and the cancelled ones, paged here (20 a page, ordered down to the id), each with its zone,
-- how and where, who goes, whether its notice cannot reach the client, and where it stands on the firm's Google
-- calendar (only when the firm connected one); the count of each view is that of its list. Above it, the publications
-- triaged as a hearing that still owe one (the predicate of the attention lawsuits.publication_no_hearing), each with
-- what OneJur read of the hearing and why it left the hearing to a person, to start the form from. Everyone of the firm
-- reads it; who signs or looks after deadlines writes.
create or replace function api.agenda_hearings(p_view text, p_page int) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  v_view text := case when p_view in ('proximas', 'sem_resultado', 'realizadas', 'canceladas') then p_view
                      else 'proximas' end;
  v_size int := 20;
  v_page int := greatest(coalesce(p_page, 0), 0);
  v_calendar text;
  v_counts jsonb;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    return null;
  end if;
  select f.state into v_calendar from core.firm_calendars f where f.org_id = firm;
  select jsonb_build_object(
      'proximas', count(*) filter (where h.status = 'scheduled' and h.starts_at >= now()),
      'sem_resultado', count(*) filter (where h.status = 'scheduled' and h.starts_at < now()),
      'realizadas', count(*) filter (where h.status = 'held'),
      'canceladas', count(*) filter (where h.status = 'cancelled'))
    into v_counts
  from lawsuits.hearings h where h.org_id = firm;
  -- A page past the end of its list is its last page, never an empty page under a count.
  v_page := least(v_page, greatest(ceil((v_counts ->> v_view)::numeric / v_size)::int - 1, 0));
  return jsonb_build_object(
    'view', v_view, 'page', v_page, 'size', v_size, 'counts', v_counts,
    'calendar', v_calendar,
    'rows', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', h.id, 'kind', h.kind, 'starts_at', h.starts_at, 'zone', h.zone,
        'day', to_char(h.starts_at at time zone h.zone, 'YYYY-MM-DD'),
        'time', to_char(h.starts_at at time zone h.zone, 'HH24:MI'),
        'mode', h.mode, 'place', h.place, 'link', h.link, 'status', h.status, 'result', h.result,
        'cancel_reason', h.cancel_reason, 'origin', h.origin,
        'attendee', coalesce((select p.display_name from core.profiles p where p.id = h.attendee_user),
                             (select k.name from lawsuits.hearing_contacts k where k.id = h.attendee_contact)),
        'attendee_alone', h.attendee_alone,
        -- Why a notice of a hearing still ahead owed to the client now cannot reach them, as the case's card says it
        -- (no_phone, stopped, no_number, template_missing, risk_not_accepted), or null.
        'unnotified', case when h.status = 'scheduled' and h.starts_at >= now() then
                        (select private.notice_blocker(firm, n.wa_id) from private.notice_candidates(h.case_id) n
                         where n.kind in ('notice.hearing', 'notice.hearing_soon') and n.due_at <= now()
                           and split_part(n.occurrence, ':', 1) = h.id::text
                           and private.notice_blocker(firm, n.wa_id) is not null
                         limit 1) end,
        'calendar', case
          when v_calendar is null then null
          when v_calendar = 'lost' then 'lost'
          when h.calendar_failure is not null then 'failed'
          when h.calendar_synced_at is not null and h.calendar_synced_at >= h.updated_at then 'written'
          else 'waiting' end,
        'case_id', h.case_id, 'case_number', c.number, 'is_test', c.is_test,
        'lawsuit_id', h.lawsuit_id, 'cnj', l.cnj, 'court', l.court)
        order by x.rank)
      from (
        select y.*, row_number() over (
                 order by case when v_view = 'proximas' then y.starts_at end asc,
                          case when v_view <> 'proximas' then y.starts_at end desc, y.id) as rank
        from lawsuits.hearings y
        where y.org_id = firm
          and case v_view
                when 'proximas' then y.status = 'scheduled' and y.starts_at >= now()
                when 'sem_resultado' then y.status = 'scheduled' and y.starts_at < now()
                when 'realizadas' then y.status = 'held'
                else y.status = 'cancelled' end
        order by rank
        offset v_page * v_size limit v_size) x
      join lawsuits.hearings h on h.id = x.id
      join cases.cases c on c.id = h.case_id
      join lawsuits.lawsuits l on l.id = h.lawsuit_id), '[]'::jsonb),
    'owing', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'available_on', p.available_on, 'court', p.court, 'cnj', p.cnj, 'kind', p.kind,
        'document_type', p.document_type, 'case_id', p.case_id, 'case_number', c.number,
        'is_test', coalesce(c.is_test, false), 'lawsuit_id', p.lawsuit_id,
        'read', r.hearing -> 'accepted', 'code', coalesce(r.hearing ->> 'code', 'not_read'))
        order by p.available_on desc, p.id)
      from (
        select q.* from lawsuits.publications q
        where q.org_id = firm and q.category = 'audiencia' and q.lawsuit_id is not null and q.active
          and q.deadline_settled_at is null and q.read_status not in ('waiting', 'reading')
          and not exists (select 1 from lawsuits.hearings w where w.publication_id = q.id)
        order by q.available_on desc, q.id
        limit 50) p
      left join cases.cases c on c.id = p.case_id
      left join lawsuits.publication_readings r on r.publication_id = p.id), '[]'::jsonb),
    'writes', private.firm_function() in ('socio', 'advogado', 'controladoria')
              and current_setting('app.visit', true) is distinct from 'on');
end
$$;
