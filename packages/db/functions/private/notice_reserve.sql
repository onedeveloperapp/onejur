-- Reserves "Onejuri writes to someone" before anything is sent (docs/PLANO.md 4.5): once per kind, subject, recipient
-- and occurrence. Returns the reservation's id, or null when it was already reserved (the notice goes once).
create or replace function private.notice_reserve(
  p_kind text,
  p_org uuid,
  p_channel text,
  p_subject_type text,
  p_subject_id text,
  p_recipient text,
  p_occurrence text default ''
) returns bigint
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_id bigint;
begin
  if auth.uid() is not null and p_org is distinct from private.firm() then
    raise exception 'notice_other_firm' using errcode = '42501';
  end if;
  insert into ops.outbound_notices (org_id, kind, channel, subject_type, subject_id, recipient, occurrence)
  values (p_org, p_kind, p_channel, p_subject_type, p_subject_id, p_recipient, coalesce(p_occurrence, ''))
  on conflict (kind, subject_type, subject_id, recipient, occurrence) do nothing
  returning id into v_id;
  return v_id;
end
$$;
