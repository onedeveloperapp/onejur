-- A person applies by the vacancy's public link (parity TR-068): the name, the e-mail, the WhatsApp, the résumé whose
-- bytes reached the address the page reserved (measured now), and the agreement to the talent bank, unticked unless
-- the person ticked it, kept with the very text they read. Nothing a selection may not ask is asked. The candidate
-- enters the first column, in the order of arrival, and OneJur reads the résumé next (work.resume_read). The same
-- e-mail twice on a vacancy is refused (already_applied). Called by the app's server role, never a session.
-- p_fields: {name, email, phone, bank, bank_text}.
create or replace function api.vacancy_apply(p_token text, p_fields jsonb, p_file uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v work.vacancies := private.vacancy_link_open(p_token);
  f jsonb := coalesce(p_fields, '{}'::jsonb);
  v_name text := btrim(regexp_replace(coalesce(f ->> 'name', ''), '\s+', ' ', 'g'));
  v_email text := lower(btrim(coalesce(f ->> 'email', '')));
  v_phone text := nullif(regexp_replace(coalesce(f ->> 'phone', ''), '[^0-9]', '', 'g'), '');
  v_agreed boolean := coalesce(f ->> 'bank', 'false') = 'true';
  v_text text := btrim(regexp_replace(coalesce(f ->> 'bank_text', ''), '\s+', ' ', 'g'));
  v_file uuid;
  made uuid;
begin
  if char_length(v_name) not between 2 and 120 or v_name ~ '[[:cntrl:]]' then
    raise exception 'name_invalid' using errcode = '22023';
  end if;
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or char_length(v_email) > 254 then
    raise exception 'email_invalid' using errcode = '22023';
  end if;
  if v_phone is null or v_phone !~ '^[0-9]{10,15}$' then
    raise exception 'phone_invalid' using errcode = '22023';
  end if;
  if v_agreed and char_length(v_text) not between 20 and 600 then
    raise exception 'bank_invalid' using errcode = '22023';
  end if;
  if exists (select 1 from work.candidates c where c.vacancy_id = v.id and c.email = v_email) then
    raise exception 'already_applied' using errcode = '22023';
  end if;
  v_file := private.hiring_file_take(v.org_id, p_file, null);
  insert into work.candidates (org_id, vacancy_id, name, email, phone, source, resume_file_id, reading, bank_agreed_at,
                               bank_text)
  values (v.org_id, v.id, v_name, v_email, v_phone, 'site', v_file, 'waiting', case when v_agreed then now() end,
          case when v_agreed then v_text end)
  returning id into made;
  perform private.record_event('candidate', made::text, v.org_id, 'candidate.applied',
    jsonb_build_object('source', 'site', 'bank', v_agreed));
  perform private.record_audit('work.candidate_applied', v.org_id, 'candidate', made::text,
    jsonb_build_object('bank', v_agreed));
  perform private.enqueue('work.resume_read', made::text, v.org_id, '{}'::jsonb, now());
  perform private.vacancy_attention_sync(v.id);
  return 'applied';
end
$$;
