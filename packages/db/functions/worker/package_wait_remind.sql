-- A package ready for days with no filing (parity TB-082): each of the lawsuit's lawyers is reminded on the bell, once a
-- round, at most the rounds of the setting; the next round is kept for its day. A package filed, held or sent since is
-- not due. Returns told or not_due.
create or replace function worker.package_wait_remind(p_package uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  k filing.packages;
  v_rounds int := coalesce(((select private.knobs()) ->> 'filing_wait_rounds')::int, 3);
begin
  select * into k from filing.packages x where x.id = p_package for update;
  if not found or k.status <> 'built' or k.ready_at is null or cardinality(k.holds) > 0 or k.hold_rule is null
     or k.waits_told >= v_rounds or private.filing_wait_due(k.ready_at, k.waits_told + 1) > now()
     or not exists (select 1 from lawsuits.lawsuits l where l.id = k.lawsuit_id and l.status = 'planned')
     or exists (select 1 from filing.submissions s where s.package_id = k.id
                and s.state in ('reserved', 'sending', 'unknown', 'filed')) then
    return 'not_due';
  end if;
  update filing.packages set waits_told = waits_told + 1, waits_told_at = now() where id = k.id;
  perform private.notify(w.user_id, k.org_id, 'protocolo', 'tribunais.bell.package_waits',
    'package_waits:' || k.id::text || ':' || (k.waits_told + 1)::text,
    jsonb_build_object('days', extract(day from now() - k.ready_at)::int), '/casos/' || k.case_id::text || '#protocolo')
  from lawsuits.lawyers w where w.lawsuit_id = k.lawsuit_id;
  if k.waits_told + 1 < v_rounds then
    perform private.enqueue('filing.wait_reminder', k.id::text, k.org_id, '{}'::jsonb,
      private.filing_wait_due(k.ready_at, k.waits_told + 2));
  end if;
  return 'told';
end
$$;
