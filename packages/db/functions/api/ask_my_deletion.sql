-- The person asks for their account to be deleted (parity ID-A13; D10): the request waits for the operator, who
-- carries it out (admin.delete_account) by its day (ref.settings person_request_days), hears of it at once and again
-- three days before. The titular of a firm with other people hands the firm over first; an operator is not deleted by
-- request. Asking again while one is open changes nothing. Returns asked or already_open.
create or replace function api.ask_my_deletion(p_note text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  firm uuid := private.firm();
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_days int := greatest(coalesce((private.knobs() ->> 'person_request_days')::int, 15), 1);
  v_due timestamptz := now() + make_interval(days => v_days);
  v_remind timestamptz := greatest(now(), v_due - interval '3 days');
  v_id uuid;
begin
  if uid is null or not private.aal_ok() then
    raise exception 'no_session' using errcode = '42501';
  end if;
  if char_length(v_note) > 600 then
    raise exception 'deletion_note_invalid' using errcode = '22023';
  end if;
  if private.is_operator() then
    raise exception 'act_operator' using errcode = '42501';
  end if;
  if exists (select 1 from core.memberships m where m.org_id = firm and m.user_id = uid and m.role = 'owner')
     and exists (select 1 from core.memberships m where m.org_id = firm and m.user_id <> uid) then
    raise exception 'owner_transfers_first' using errcode = '22023';
  end if;
  insert into core.person_data_requests (user_id, note, due_at, remind_at)
  values (uid, v_note, v_due, v_remind)
  on conflict (user_id) where state = 'open' do nothing
  returning id into v_id;
  if v_id is null then
    return 'already_open';
  end if;
  perform private.enqueue('core.data_request_due', v_id::text, null, '{}'::jsonb, v_remind);
  perform private.alert_count('deletion_asked', 'até ' || to_char(v_due at time zone 'America/Sao_Paulo', 'DD/MM/YYYY'));
  perform private.record_audit('core.deletion_asked', firm, 'person', uid::text);
  return 'asked';
end
$$;
