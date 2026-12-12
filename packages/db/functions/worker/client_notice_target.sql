-- What the process notices of a case are now (msg.client_notice; parity AT-058, D55): the firm's name the client knows,
-- the notices that may go now with what their words need, and when the next one comes due (a refused document's second
-- word, the opening of the hours, the firm's daily ceiling), or null. A notice blocked by something only a person
-- changes (no WhatsApp, SAIR, no number, the window with no way out of it) waits for that change, which wakes the case
-- again; a test case goes at any hour and outside the ceiling.
create or replace function worker.client_notice_target(p_case uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  c cases.cases;
  v_quota timestamptz;
  v_items jsonb := '[]'::jsonb;
  v_later timestamptz;
  k record;
  v_at timestamptz;
begin
  select * into c from cases.cases x where x.id = p_case;
  if not found then
    return null;
  end if;
  v_quota := case when c.is_test then now() else private.notice_quota_at(c.org_id) end;
  for k in select * from private.notice_candidates(p_case) loop
    if private.notice_blocker(c.org_id, k.wa_id) is not null then
      continue;
    end if;
    v_at := greatest(k.due_at, case when c.is_test then now() else private.notice_slot(k.uf) end, v_quota);
    if v_at <= now() then
      v_items := v_items || jsonb_build_object('kind', k.kind, 'occurrence', k.occurrence, 'person_id', k.person_id,
        'first_name', k.first_name, 'params', k.params);
    else
      v_later := least(coalesce(v_later, v_at), v_at);
    end if;
  end loop;
  return jsonb_build_object(
    'org_id', c.org_id,
    'firm', (select f.name from core.firms f where f.id = c.org_id),
    'items', v_items,
    'later', v_later);
end
$$;
