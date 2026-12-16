-- The predicate of mkt.conteudo_ajustes (the hourly check of attention; parity MK-039): each firm that has areas and
-- people who write to its attendance, and whose Conteúdo nobody set up nor set aside ("Agora não"), asks who decides
-- for it where it publishes, how often and who approves, the first time. Saving or setting it aside closes it.
create or replace function private.attention_content_settings() returns setof ops.attention_due
language sql stable security definer set search_path = ''
as $$
  select f.id, 'firm', f.id::text, null::uuid, null::uuid, null::timestamptz, null::timestamptz, null::timestamptz,
         '{}'::jsonb, null::core.firm_function[]
  from core.firms f
  where exists (select 1 from core.firm_areas a where a.org_id = f.id and a.removed_at is null)
    and exists (select 1 from msg.conversations c where c.org_id = f.id)
    and not exists (select 1 from mkt.settings s
                    where s.org_id = f.id and (s.content_since is not null or s.content_off_at is not null))
$$;
