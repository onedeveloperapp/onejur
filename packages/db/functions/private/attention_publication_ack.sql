-- The acknowledgements owed (parity TB-024): the lawyer a triaged publication was addressed to says they are aware,
-- late after the setting's hours.
create or replace function private.attention_publication_ack() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select p.org_id, 'publication', p.id::text, p.case_id, p.ack_user,
         p.captured_at + make_interval(hours => coalesce(((select private.knobs()) ->> 'publication_ack_hours')::int, 24)),
         null::timestamptz, null::timestamptz, '{}'::jsonb, null::core.firm_function[]
  from lawsuits.publications p
  where p.ack_owed
$$;
