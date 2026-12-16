-- How one reading of a registration ended (parity TB-023, TB-015a): read through today, it is due again after the
-- setting's hours and anything that waited for it closes; a passing failure (the API's limit, no answer) is tried again
-- after a wait; past the setting's attempts, or a failure no retry fixes, the firm's managers are told that the reading
-- stopped, and the next round is still tried at the usual hour. A turn out of time goes on at once. OneJur's work is recorded once per reading. Returns the
-- outcome.
create or replace function worker.djen_capture_end(p_registration uuid, p_org uuid, p_code text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  r lawsuits.djen_reads;
  knobs jsonb := (select private.knobs());
  v_hours int := coalesce((knobs ->> 'djen_capture_hours')::int, 6);
  v_max int := coalesce((knobs ->> 'djen_capture_attempts')::int, 3);
  v_code text := nullif(btrim(coalesce(p_code, '')), '');
begin
  select * into r from lawsuits.djen_reads x where x.registration_id = p_registration and x.org_id = p_org for update;
  if not found then
    return 'gone';
  end if;
  if v_code is null or v_code = 'done' then
    update lawsuits.djen_reads
    set last_at = now(), last_code = 'done', attempts = 0, failed_at = null, asked_by = null,
        next_at = now() + make_interval(hours => v_hours)
    where registration_id = p_registration and org_id = p_org;
    perform private.attention_close('lawsuits.djen_failed', p_org, 'bar_registration', p_registration::text);
    perform private.record_work('lawsuits.djen_read', p_org, null, 'bar_registration', p_registration::text);
    return 'done';
  end if;
  -- A turn that ran out of time goes on at once; where the reading is off (a firm on the simulators where the
  -- environment offers no stand-in of the DJEN), nothing is read and nothing is said to the firm.
  if v_code = 'paused' then
    update lawsuits.djen_reads set last_at = now(), last_code = 'paused', next_at = now()
    where registration_id = p_registration and org_id = p_org;
    return 'paused';
  end if;
  if v_code = 'djen_off' then
    update lawsuits.djen_reads set last_at = now(), last_code = 'djen_off', next_at = now() + make_interval(hours => v_hours)
    where registration_id = p_registration and org_id = p_org;
    return 'off';
  end if;
  if v_code !~ '^[a-z_]{2,40}$' then
    v_code := 'capture_failed';
  end if;
  if v_code in ('djen_limited', 'djen_unavailable') and r.attempts + 1 < v_max then
    update lawsuits.djen_reads
    set last_at = now(), last_code = v_code, attempts = attempts + 1,
        next_at = now() + make_interval(mins => 15 * (attempts + 1))
    where registration_id = p_registration and org_id = p_org;
    return 'retry';
  end if;
  update lawsuits.djen_reads
  set last_at = now(), last_code = v_code, attempts = 0, failed_at = coalesce(failed_at, now()), asked_by = null,
      next_at = now() + make_interval(hours => v_hours)
  where registration_id = p_registration and org_id = p_org;
  perform private.attention_open('lawsuits.djen_failed', p_org, 'bar_registration', p_registration::text,
    null, null, null, null, null, jsonb_build_object('code', v_code));
  return 'failed';
end
$$;
