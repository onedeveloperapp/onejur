-- lawsuits.djen_capture is due for every registration at the bar of a person of a firm, at the instant its reading is
-- next due (I: asked at every tick). A registration with no reading yet gets one, due now; one whose person left the
-- firm is no longer read. Two runs at once wait for each other: each writes the readings of every firm, and two of them
-- deadlocked (the seam's tests, 2026-12-14).
create or replace function worker.reconcile_djen_capture() returns int
language plpgsql volatile security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('worker.reconcile_djen_capture'));
  insert into lawsuits.djen_reads (registration_id, org_id)
  select b.id, m.org_id
  from core.bar_registrations b
  join core.memberships m on m.user_id = b.user_id
  on conflict do nothing;
  delete from lawsuits.djen_reads r
  where not exists (select 1 from core.bar_registrations b join core.memberships m on m.user_id = b.user_id
                    where b.id = r.registration_id and m.org_id = r.org_id);
  return (
    select count(private.enqueue('lawsuits.djen_capture', r.registration_id::text || ':' || r.org_id::text, r.org_id,
             jsonb_build_object('registration', r.registration_id), r.next_at))::int
    from lawsuits.djen_reads r
    where not exists (select 1 from ops.jobs j where j.kind = 'lawsuits.djen_capture'
                        and j.key = r.registration_id::text || ':' || r.org_id::text));
end
$$;
