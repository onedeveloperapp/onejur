-- The split of a release the rule computed (repasse-v1, FI-056), in the job's last transaction, recorded only when its
-- parts add up to exactly what arrived (and each part to its gross, the table's check): one part per claimant, owed to
-- them by its day (p_due, the business days of the court's calendar after the money came) where the money fell in the
-- firm's account, held for a sócio where the fee could not be kept, a minor's held whole until the judge orders, or the
-- court's to pay on the direct path (which owes its statement of account at once). What waits of each part is opened;
-- the alvará's success fee the rule computed (exito-v1, p_success) is written first when it was not, so the firm's part
-- kept as revenue settles it (private.finance_release_keep). On the trail, the case's timeline and OneJur's ledger
-- (fin.release_split). Answers how many parts were recorded.
create or replace function worker.fin_split_save(
  p_release uuid, p_rule text, p_shares jsonb, p_due date, p_success bigint default 0, p_success_rule text default null
) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  r fin.releases;
  s jsonb;
  v_held bigint;
  v_status text;
  v_total bigint := 0;
  v_n int := 0;
  v_share uuid;
begin
  select * into r from fin.releases where id = p_release and status = 'pending' for update;
  if not found then
    return 0;
  end if;
  if p_rule is null or jsonb_typeof(p_shares) <> 'array' or jsonb_array_length(p_shares) = 0 then
    raise exception 'split_invalid' using errcode = '22023';
  end if;
  if (select coalesce(sum((x ->> 'grossCents')::bigint), -1) from jsonb_array_elements(p_shares) x)
     <> r.received_cents then
    raise exception 'split_mismatch' using errcode = '22023';
  end if;
  if coalesce(p_success, 0) > 0 then
    perform worker.fin_success_save(r.fact_id, p_success, coalesce(p_success_rule, 'exito-v1'));
  end if;
  for s in select * from jsonb_array_elements(p_shares) loop
    v_held := coalesce((select sum((h ->> 'cents')::bigint) from jsonb_array_elements(coalesce(s -> 'held', '[]')) h), 0);
    v_status := case
      when r.path = 'direct' then 'direct'
      when coalesce((s ->> 'minor')::boolean, false) then 'minor'
      when v_held > 0 then 'held'
      else 'owed'
    end;
    insert into fin.shares (org_id, release_id, case_id, party_id, person_id, minor, gross_cents, fees_cents, costs_cents,
                            held_cents, held, payable_cents, status, due_on)
    values (r.org_id, r.id, r.case_id, nullif(s ->> 'partyId', '')::uuid,
            (select p.person_id from cases.parties p where p.id = nullif(s ->> 'partyId', '')::uuid),
            coalesce((s ->> 'minor')::boolean, false), (s ->> 'grossCents')::bigint, (s ->> 'feesCents')::bigint,
            (s ->> 'costsCents')::bigint, v_held, coalesce(s -> 'held', '[]'::jsonb), (s ->> 'payableCents')::bigint,
            v_status, case when r.path = 'firm' then p_due end)
    returning id into v_share;
    v_total := v_total + (s ->> 'grossCents')::bigint;
    v_n := v_n + 1;
    perform private.finance_share_lines(v_share);
    if v_status = 'direct' then
      perform private.finance_share_statement(v_share);
    end if;
  end loop;
  if v_total <> r.received_cents then
    raise exception 'split_mismatch' using errcode = '22023';
  end if;
  update fin.releases set status = 'split', rule = p_rule, split_at = now() where id = r.id;
  perform private.record_audit('fin.release_split', r.org_id, 'release', r.id::text,
    jsonb_build_object('parts', v_n, 'path', r.path, 'rule', p_rule));
  perform private.record_event('case', r.case_id::text, r.org_id, 'case.money_split',
    jsonb_build_object('release', r.id, 'parts', v_n, 'path', r.path));
  perform private.record_work('fin.release_split', r.org_id, r.case_id, 'release', r.id::text);
  perform private.finance_release_keep(r.id);
  return v_n;
end
$$;
