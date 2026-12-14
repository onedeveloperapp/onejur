-- What signing a package's files reads (parity TB-076): its files still to sign, each with where it is stored and its
-- hash; and the first lawyer of the lawsuit with a live cloud signature (custody 1), the PSC it is at, which the worker
-- opens for the files it declares; where the firm keeps the signature a person's (sign_package), the lawyer who asked it
-- (TB-113). Null when nothing is left to sign, nobody can sign now, OneJur may not sign by itself and nobody asked, or the
-- last try failed within the hour (a refusal never repeats in a loop).
create or replace function worker.package_sign_target(p_package uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', k.org_id,
    'signer', s.owner_id, 'connection', s.id, 'provider', substr(s.provider, 5),
    'base_url', (select r.base_url from ref.psc_providers r where r.slug = substr(s.provider, 5)),
    'hash_encoding', (select r.hash_encoding from ref.psc_providers r where r.slug = substr(s.provider, 5)),
    'token_body', (select r.token_body from ref.psc_providers r where r.slug = substr(s.provider, 5)),
    'files', (select jsonb_agg(jsonb_build_object('position', i.position, 'name', i.name, 'bucket', f.bucket,
                                                  'path', f.path, 'sha256', f.sha256) order by i.position)
              from filing.package_items i join docs.files f on f.id = i.file_id and f.state = 'stored'
              where i.package_id = k.id and i.signed_file_id is null))
  from filing.packages k
  join lateral (
    select c.* from lawsuits.lawyers w
    join core.connections c on c.org_id = k.org_id and c.owner_id = w.user_id and c.custody = 'cloud_signature'
      and c.status = 'connected' and (c.expires_at is null or c.expires_at > now() + interval '5 minutes')
    where w.lawsuit_id = k.lawsuit_id
    order by (w.user_id = k.sign_asked_by) is true desc, w.position, c.updated_at desc limit 1) s on true
  where k.id = p_package and k.status = 'built' and private.package_needs_signing(k.id)
    and private.package_sign_allowed(k.id)
    and (k.sign_failed_at is null or k.sign_failed_at < now() - interval '1 hour')
$$;
