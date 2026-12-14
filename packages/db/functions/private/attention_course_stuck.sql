-- A lawsuit whose course OneJur could not read the times of the setting (parity TB-061): a person looks.
create or replace function private.attention_course_stuck() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select r.org_id, 'lawsuit', r.lawsuit_id::text, l.case_id, null::uuid, null::timestamptz, null::timestamptz,
         null::timestamptz, jsonb_build_object('failure', r.failure), null::core.firm_function[]
  from lawsuits.course_reads r
  join lawsuits.lawsuits l on l.id = r.lawsuit_id
  where r.failures >= coalesce(((select private.knobs()) ->> 'course_retries')::int, 3)
    and r.failure is distinct from 'no_source'
$$;
