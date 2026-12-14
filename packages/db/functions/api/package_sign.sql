-- A lawyer of the lawsuit asks OneJur to sign a package's files with their cloud signature, where the firm keeps that
-- decision a person's (parity TB-113; the decision sign_package, a lawyer's own act): at aal2, only their own lawsuit,
-- only with their authorization at the PSC live, only a package built with files still to sign. OneJur signs at once.
create or replace function api.package_sign(p_package uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.court_worker(array['socio', 'advogado']::core.firm_function[]);
  me uuid := auth.uid();
  k filing.packages;
begin
  select * into k from filing.packages x where x.id = p_package and x.org_id = firm for update;
  if not found or k.status <> 'built' then
    raise exception 'package_not_found' using errcode = 'P0002';
  end if;
  if not private.package_needs_signing(k.id) then
    raise exception 'nothing_to_sign' using errcode = '22023';
  end if;
  if not exists (select 1 from lawsuits.lawyers w where w.lawsuit_id = k.lawsuit_id and w.user_id = me) then
    raise exception 'not_signer' using errcode = '42501';
  end if;
  if not exists (select 1 from core.connections c where c.org_id = firm and c.owner_id = me
                 and c.custody = 'cloud_signature' and c.status = 'connected'
                 and (c.expires_at is null or c.expires_at > now() + interval '5 minutes')) then
    raise exception 'cloud_signature_missing' using errcode = '22023';
  end if;
  update filing.packages
  set sign_asked_by = me, sign_asked_at = now(), sign_failed_at = null, sign_failure = null, updated_at = now()
  where id = k.id;
  perform private.record_audit('filing.package_sign_asked', firm, 'package', k.id::text, '{}'::jsonb);
  perform private.package_sign_line(k.id);
  perform private.enqueue('filing.sign_package', k.id::text, firm);
end
$$;
