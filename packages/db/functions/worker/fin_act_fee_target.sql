-- What the worker decides a fee per act from (FI-045): the act, keyed hearing:<hearing> (a hearing held) or
-- appeal:<path> (a way of appeal the lawyer took after a decision, an appeal the firm makes for the client); the case,
-- its day, whether a hearing is of the lawsuit's history (read from a publication of before the case came), the
-- case's fees per hearing and per appeal, the books' first day, and whether its bill exists. Null for an act that is
-- gone, a hearing not held or a way of accepting the decision.
create or replace function worker.fin_act_fee_target(p_key text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_kind text := split_part(p_key, ':', 1);
  v_id uuid;
  v_case uuid;
  v_org uuid;
  v_day date;
  v_history boolean := false;
begin
  begin
    v_id := split_part(p_key, ':', 2)::uuid;
  exception when others then
    return null;
  end;
  if v_kind = 'hearing' then
    select h.case_id, h.org_id, (h.starts_at at time zone h.zone)::date,
           coalesce(pb.available_on < (c.opened_at at time zone 'America/Sao_Paulo')::date, false)
      into v_case, v_org, v_day, v_history
    from lawsuits.hearings h
    join cases.cases c on c.id = h.case_id
    left join lawsuits.publications pb on pb.id = h.publication_id
    where h.id = v_id and h.status = 'held';
  elsif v_kind = 'appeal' then
    select j.case_id, j.org_id, (j.decided_at at time zone 'America/Sao_Paulo')::date
      into v_case, v_org, v_day
    from lawsuits.judgment_paths j
    where j.id = v_id and j.decided_option is not null and j.decided_option <> 'aceitar';
  else
    return null;
  end if;
  if v_case is null then
    return null;
  end if;
  return jsonb_build_object(
    'org_id', v_org,
    'case_id', v_case,
    'act', v_kind,
    'act_on', v_day,
    'from_history', v_history,
    'opened_on', private.finance_opened_on(v_org),
    'hearing_cents', coalesce((select f.hearing_cents from fin.case_finance f where f.case_id = v_case), 0),
    'appeal_cents', coalesce((select f.appeal_cents from fin.case_finance f where f.case_id = v_case), 0),
    'billed', exists (select 1 from fin.bills b where b.org_id = v_org and b.origin_key = p_key));
end
$$;
