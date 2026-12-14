-- A hearing's guide, written by OneJur (parity TB-051): kept for its day and hour, and rung on the bell of who goes and
-- of the lawsuit's lawyers; a reading that failed is kept to say so, and the hearing goes on with no guide.
create or replace function worker.hearing_brief_saved(p_hearing uuid, p_output jsonb, p_run uuid, p_failure text)
returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  h lawsuits.hearings;
begin
  select * into h from lawsuits.hearings x where x.id = p_hearing for update;
  if not found then
    return 'not_due';
  end if;
  insert into lawsuits.hearing_briefs (hearing_id, org_id, case_id, for_starts_at, state, output, run_id, failure,
    written_at)
  values (h.id, h.org_id, h.case_id, h.starts_at, case when p_output is null then 'failed' else 'written' end, p_output,
    p_run, case when p_output is null then left(coalesce(p_failure, 'not_written'), 40) end, now())
  on conflict (hearing_id) do update set for_starts_at = excluded.for_starts_at, state = excluded.state,
    output = excluded.output, run_id = excluded.run_id, failure = excluded.failure, written_at = now();
  if p_output is not null then
    perform private.record_work('lawsuits.hearing_brief', h.org_id, h.case_id, 'hearing', h.id::text);
    perform private.notify(u.user_id, h.org_id, 'audiencia', 'tribunais.bell.hearing_brief',
      'hearing_brief:' || h.id::text || ':' || extract(epoch from h.starts_at)::bigint::text, '{}'::jsonb,
      '/casos/' || h.case_id::text || '#audiencias')
    from (select h.attendee_user as user_id where h.attendee_user is not null
          union select w.user_id from lawsuits.lawyers w where w.lawsuit_id = h.lawsuit_id) u;
  end if;
  return case when p_output is null then 'failed' else 'written' end;
end
$$;
