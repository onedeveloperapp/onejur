-- Stores where the firm's site stands (docs/PLANO.md 4.2; parity MK-063), in the transaction of every act that moves
-- it: first (nothing asked), writing (OneJur owes the words of a page it never wrote), assembled (every page written,
-- waiting for who publishes; a page asked again keeps it here, the person staying where they were) or published (a
-- publication asked and not taken down: its files follow in a few minutes). Returns the stage.
create or replace function private.site_stage_sync(p_org uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  s site.sites;
  v_stage text;
begin
  select * into s from site.sites x where x.org_id = p_org;
  if not found then
    return null;
  end if;
  v_stage := case
    when s.build_asked_at is null then 'first'
    when s.publish_asked_version > 0 and s.taken_down_at is null then 'published'
    when not exists (select 1 from site.site_pages p
                     where p.org_id = p_org and p.gone_at is null and p.hidden_at is null and p.role <> 'privacidade')
      or exists (select 1 from site.site_pages p
                 where p.org_id = p_org and p.gone_at is null and p.hidden_at is null and p.role <> 'privacidade'
                   and p.content is null)
      then 'writing'
    else 'assembled'
  end;
  if v_stage is distinct from s.stage then
    update site.sites set stage = v_stage, updated_at = now() where org_id = p_org;
  end if;
  return v_stage;
end
$$;
