-- Keeps a firm's lines of the Site as private.site_due says them (parity MK-058 to MK-061): opens or refreshes each,
-- and closes the ones that no longer wait. Called by every command and work that moves the site, in its transaction;
-- the hourly check opens what they missed.
create or replace function private.site_attention(p_org uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  d record;
begin
  delete from ops.attention a
  where a.org_id = p_org
    and a.kind in ('site.publicar', 'site.membro', 'site.artigo', 'site.dominio_entrada', 'site.dominio_email')
    and not exists (select 1 from private.site_due(p_org) x
                    where x.kind = a.kind and x.subject_type = a.subject_type and x.subject_id = a.subject_id);
  for d in select * from private.site_due(p_org) loop
    perform private.attention_open(d.kind, p_org, d.subject_type, d.subject_id, p_for_user => d.for_user,
      p_detail => d.detail);
  end loop;
end
$$;
