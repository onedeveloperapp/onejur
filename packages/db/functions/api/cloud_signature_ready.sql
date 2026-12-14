-- A lawyer's cloud signature was just sealed (parity TB-074, TB-076): the packages of the lawsuits they sign that wait
-- for their files signed are signed now, where OneJur may sign by itself or a lawyer asked it (TB-113). Returns how many.
create or replace function api.cloud_signature_ready() returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado']::core.firm_function[]);
begin
  perform private.record_audit('core.cloud_signature_authorized', firm, 'person', auth.uid()::text, '{}'::jsonb);
  update filing.packages k set sign_failed_at = null, sign_failure = null
  where k.org_id = firm and k.status = 'built'
    and exists (select 1 from lawsuits.lawyers w where w.lawsuit_id = k.lawsuit_id and w.user_id = auth.uid());
  return (select count(private.enqueue('filing.sign_package', k.id::text, firm))::int
          from filing.packages k
          join lawsuits.lawyers w on w.lawsuit_id = k.lawsuit_id and w.user_id = auth.uid()
          where k.org_id = firm and k.status = 'built' and private.package_needs_signing(k.id)
            and private.package_sign_allowed(k.id));
end
$$;
