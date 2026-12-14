-- A call of a lawyer's linked extension (parity TB-098 to TB-101): the token it holds, checked here by its SHA-256, names
-- the lawyer and the firm; then the call acts only on that lawyer's own batches for the extension, through the same
-- doors as OneJur's browser (worker.screen_*). A link whose lawyer is no longer a lawyer of the firm ends here. Called
-- by the app's server for the extension; the app shapes the answers. Returns {error} for a refusal.
create or replace function api.extension_call(p_token_hash text, p_version text, p_call text, p_args jsonb)
returns jsonb
language plpgsql volatile security definer set search_path = ''
as $$
declare
  e filing.extension_links;
  b filing.batches;
  s filing.submissions;
  v_batch uuid := nullif(p_args ->> 'batch', '')::uuid;
  v_sub uuid := nullif(p_args ->> 'submission', '')::uuid;
  v_claim int := coalesce((p_args ->> 'claim')::int, 0);
  v_plan uuid;
  v_out jsonb;
begin
  select * into e from filing.extension_links x
  where x.token_hash = p_token_hash and x.linked_at is not null and x.ended_at is null for update;
  if not found then
    return jsonb_build_object('error', 'invalid_token');
  end if;
  if not exists (select 1 from core.memberships m where m.user_id = e.user_id and m.org_id = e.org_id
                 and m.firm_function in ('socio', 'advogado')) then
    update filing.extension_links set ended_at = now(), end_reason = 'left_firm' where id = e.id;
    return jsonb_build_object('error', 'invalid_token');
  end if;
  update filing.extension_links set last_seen_at = now(),
    version = case when p_version ~ '^[0-9]{1,3}(\.[0-9]{1,3}){0,2}$' then p_version else version end
  where id = e.id;

  if v_batch is not null then
    select * into b from filing.batches x where x.id = v_batch and x.org_id = e.org_id and x.user_id = e.user_id
      and x.way = 'extension';
    if not found then
      return jsonb_build_object('error', 'not_found');
    end if;
  end if;
  if v_sub is not null then
    select x.* into s from filing.submissions x join filing.batches y on y.id = x.batch_id
    where x.id = v_sub and x.org_id = e.org_id and y.user_id = e.user_id and y.way = 'extension';
    if not found then
      return jsonb_build_object('error', 'not_found');
    end if;
  end if;

  case p_call
    when 'situation' then
      return jsonb_build_object(
        'lawyer', (select p.display_name from core.profiles p where p.id = e.user_id),
        'firm', (select f.name from core.firms f where f.id = e.org_id),
        'batches', coalesce((select jsonb_agg(jsonb_build_object(
            'id', y.id,
            'system', (select jsonb_build_object('key', z.key, 'name', z.name, 'host', z.host, 'entry', z.entry_path)
                       from ref.screen_systems z where z.key = private.screen_key_of(y.system_key)),
            'status', case when y.status = 'waiting' then 'awaiting_confirmation' else y.status end,
            'packages', (select count(*) from filing.submissions q where q.batch_id = y.id),
            'left', (select count(*) from filing.submissions q where q.batch_id = y.id and q.state = 'reserved'),
            'learning', not exists (select 1 from ref.screen_maps m where m.system_key = private.screen_key_of(y.system_key)
                                    and m.status = 'trusted'))
            order by y.approved_at)
          from filing.batches y where y.user_id = e.user_id and y.org_id = e.org_id and y.way = 'extension'
            and y.status in ('approved', 'running', 'waiting')), '[]'::jsonb),
        'lookups', '[]'::jsonb, 'outdated', false, 'background', false);
    when 'start' then
      v_out := worker.screen_batch_start(v_batch, 'extension');
      return coalesce(v_out, jsonb_build_object('error', 'not_available'));
    when 'next' then
      return jsonb_build_object('next', worker.screen_batch_next(v_batch, v_claim));
    when 'keep' then
      return jsonb_build_object('held', worker.screen_batch_keep(v_batch, v_claim));
    when 'finish' then
      return jsonb_build_object('code', worker.screen_batch_finish(v_batch, v_claim, nullif(p_args ->> 'error', '')));
    when 'hold' then
      return worker.screen_submission_hold(v_sub, v_claim, null);
    when 'confirm' then
      perform private.submission_confirm(v_sub, e.user_id, e.org_id);
      return jsonb_build_object('ok', true, 'code', 'confirmed');
    when 'state' then
      return worker.screen_submission_state(v_sub);
    when 'sending' then
      return worker.screen_submission_sending(v_sub, v_claim);
    when 'at_court' then
      return worker.screen_submission_at_court(v_sub, v_claim);
    when 'path' then
      return jsonb_build_object('saved', worker.screen_path_save(v_sub, v_claim, coalesce(p_args -> 'steps', '[]'::jsonb)));
    when 'result' then
      return jsonb_build_object('code', worker.screen_submission_result(v_sub, v_claim, p_args ->> 'outcome',
        p_args ->> 'number', null, null));
    when 'plan_ask' then
      if s.claims <> v_claim or s.state not in ('reserved', 'sending') then
        return jsonb_build_object('error', 'not_working');
      end if;
      if (select count(*) from filing.screen_plans x where x.submission_id = s.id) >= 120 then
        return jsonb_build_object('error', 'too_many_screens');
      end if;
      insert into filing.screen_plans (org_id, submission_id, claim, screen, done, path)
      values (e.org_id, s.id, v_claim, coalesce(p_args -> 'screen', '[]'::jsonb), coalesce(p_args -> 'done', '[]'::jsonb),
              coalesce(p_args -> 'path', '[]'::jsonb))
      returning id into v_plan;
      perform private.enqueue('filing.screen_plan', v_plan::text, e.org_id);
      return jsonb_build_object('plan_id', v_plan);
    when 'plan_read' then
      return (select jsonb_build_object('status', x.status, 'plan', x.plan, 'failure', x.failure)
              from filing.screen_plans x where x.id = nullif(p_args ->> 'plan', '')::uuid and x.org_id = e.org_id
                and x.submission_id in (select q.id from filing.submissions q join filing.batches y on y.id = q.batch_id
                                        where y.user_id = e.user_id));
    else
      return jsonb_build_object('error', 'not_found');
  end case;
end
$$;
