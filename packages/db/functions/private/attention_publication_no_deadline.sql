-- The publications of a deadline that opened no deadline (parity TB-043): triaged as a deadline, of a lawsuit of the
-- firm, read, not cancelled, with no deadline of theirs and not settled by a person.
create or replace function private.attention_publication_no_deadline() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select p.org_id, 'publication', p.id::text, p.case_id, null::uuid, null::timestamptz, null::timestamptz,
         null::timestamptz, jsonb_build_object('code', coalesce(r.deadline ->> 'code', 'not_read')),
         null::core.firm_function[]
  from lawsuits.publications p
  left join lawsuits.publication_readings r on r.publication_id = p.id
  where p.category = 'prazo' and p.lawsuit_id is not null and p.active and p.deadline_settled_at is null
    and p.read_status not in ('waiting', 'reading')
    and not exists (select 1 from lawsuits.deadlines d where d.publication_id = p.id and d.status <> 'cancelled')
$$;
