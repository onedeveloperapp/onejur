-- The person says they sent the case's live link to the client (parity CA-064): by copying it or opening it on the
-- firm's WhatsApp. The first sending is kept; another is no new fact. Never in a support visit.
drop function if exists api.client_link_sent(uuid, text);
create or replace function api.client_link_sent(p_case uuid, p_how text) returns boolean
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_firm uuid := private.firm();
  v_link uuid;
begin
  if auth.uid() is null or v_firm is null then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if not private.aal_ok() then
    raise exception 'factor_due' using errcode = '42501';
  end if;
  if p_how is null or p_how not in ('copied', 'whatsapp') then
    raise exception 'invalid' using errcode = '22023';
  end if;
  update cases.client_link_state s set sent_at = now(), sent_by = auth.uid(), sent_how = p_how
  where s.case_id = p_case and s.org_id = v_firm and s.ended_at is null and s.expires_at > now() and s.sent_at is null
  returning s.id into v_link;
  if v_link is null then
    if not exists (select 1 from cases.client_link_state s
                   where s.case_id = p_case and s.org_id = v_firm and s.ended_at is null and s.expires_at > now()) then
      raise exception 'link_not_found' using errcode = 'P0002';
    end if;
    return false;
  end if;
  perform private.record_event('case', p_case::text, v_firm, 'case.link_sent', jsonb_build_object('link', v_link, 'how', p_how));
  perform private.record_audit('cases.client_link_sent', v_firm, 'case', p_case::text,
    jsonb_build_object('link', v_link, 'how', p_how));
  perform private.enqueue('cases.state', p_case::text, v_firm);
  return true;
end
$$;
