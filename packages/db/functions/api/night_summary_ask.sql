-- A person of the firm asks OneJur for the night's summary (parity TR-002): at aal2, never in a support visit; one in
-- course at a time ("em curso" when it already is), written on the interactive lane. Returns asked or in_course.
create or replace function api.night_summary_ask() returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.firm();
  v_id uuid;
begin
  if auth.uid() is null or firm is null or not private.aal_ok() then
    raise exception 'no_firm' using errcode = '42501';
  end if;
  if current_setting('app.visit', true) = 'on' then
    raise exception 'not_in_visit' using errcode = '42501';
  end if;
  if exists (select 1 from work.night_summaries s where s.user_id = auth.uid() and s.org_id = firm
             and s.state = 'asked' and s.asked_at > now() - interval '10 minutes') then
    return 'in_course';
  end if;
  insert into work.night_summaries (org_id, user_id, from_at) values (firm, auth.uid(), private.night_from())
  returning id into v_id;
  perform private.record_audit('work.night_summary_asked', firm, 'night_summary', v_id::text, '{}'::jsonb);
  perform private.enqueue('work.night_summary', v_id::text, firm);
  return 'asked';
end
$$;
