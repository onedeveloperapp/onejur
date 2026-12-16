-- Who decides for the firm sets the Conteúdo aside the first time it is asked ("Agora não"; parity MK-039): the line
-- that asked closes, and "Ajustes do conteúdo" stays on the page for when the firm wants it. Refused once it is set up.
create or replace function api.content_decline() returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.content_actor();
begin
  if not private.decides() then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if exists (select 1 from mkt.settings s where s.org_id = firm and s.content_since is not null) then
    raise exception 'content_on' using errcode = '22023';
  end if;
  insert into mkt.settings as s (org_id, content_off_at, updated_by)
  values (firm, now(), auth.uid())
  on conflict (org_id) do update set content_off_at = now(), updated_by = auth.uid(), updated_at = now();
  perform private.record_audit('mkt.content_declined', firm, 'firm', firm::text, '{}'::jsonb);
  perform private.attention_close('mkt.conteudo_ajustes', firm, 'firm', firm::text);
end
$$;
