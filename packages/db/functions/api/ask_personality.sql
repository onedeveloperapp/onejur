-- Who manages the firm account asks OneJur to write the firm's profile (parity ID-035): again after a failure, or with
-- their words on what to change, and, once, with the address of the firm's site for OneJur to read. One writing per
-- firm: asking while OneJur writes keeps the newest words. Runs on the interactive lane (core.personality), never in
-- the request. Never in a support visit. On the record with whether a change and a site came, never their words.
drop function if exists api.ask_personality(text, text);
create or replace function api.ask_personality(p_change text, p_site text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  v_role core.firm_role := private.firm_role();
  v_change text := nullif(btrim(regexp_replace(coalesce(p_change, ''), '\s+', ' ', 'g')), '');
  v_site text := nullif(btrim(coalesce(p_site, '')), '');
begin
  if auth.uid() is null or v_firm is null then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'in_visit' using errcode = '42501';
  end if;
  if not private.aal_ok() then
    raise exception 'factor_due' using errcode = '42501';
  end if;
  if v_role is null or v_role not in ('owner', 'admin') then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if v_change is not null and (char_length(v_change) not between 2 and 1000 or v_change ~ '[[:cntrl:]]') then
    raise exception 'change_invalid' using errcode = '22023';
  end if;
  if v_site is not null then
    if v_site !~* '^https?://' then
      v_site := 'https://' || v_site;
    end if;
    if char_length(v_site) > 300
       or v_site !~ '^https?://[A-Za-z0-9.-]+\.[A-Za-z]{2,}(:[0-9]{2,5})?(/[^[:space:]]*)?$' then
      raise exception 'site_invalid' using errcode = '22023';
    end if;
    -- The site is read once: a firm whose site OneJur read keeps it.
    insert into core.firm_profile as p (org_id, site_url) values (v_firm, v_site)
    on conflict (org_id) do update set site_url = excluded.site_url, updated_at = now()
    where p.site_read_at is null;
  end if;

  insert into core.personality_writings as w (org_id, requested_change, asked_by)
  values (v_firm, v_change, auth.uid())
  on conflict (org_id) do update set
    requested_change = case when w.status = 'waiting' then coalesce(excluded.requested_change, w.requested_change)
                            else excluded.requested_change end,
    asked_by = excluded.asked_by, asked_at = now(), status = 'waiting', code = null, finished_at = null;
  perform private.enqueue('core.personality', v_firm::text, v_firm);
  perform private.record_audit('core.personality_asked', v_firm, 'firm', v_firm::text,
    jsonb_build_object('change', v_change is not null, 'site', v_site is not null));
  return 'asked';
end
$$;
