-- What the rule conciliacao-v1 decides a statement's lines over (FI-017; fin.decide_lines): the statement's lines that
-- wait (a possible repetition said as such, a line a person undid left out), the setting's tolerances, and what the
-- books hold around their days: the clients' parts owed with who they are owed to, the alvarás the firm expects with
-- their lawsuit's number, the open bills, the entries written by hand no line shows yet, the firm's other lines that
-- wait (the other leg of a transfer) and the firm's rules. Null when the statement is no longer done or the books are
-- closed. Only the worker.
create or replace function worker.decide_lines_target(p_statement uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  s fin.statements;
  knobs jsonb := coalesce((select private.knobs()) -> 'finance_lines', '{}'::jsonb);
  first_day date;
  last_day date;
  reach int;
begin
  select * into s from fin.statements x where x.id = p_statement;
  if not found or s.status <> 'done' or private.finance_opened_on(s.org_id) is null then
    return null;
  end if;
  select min(l.posted_on), max(l.posted_on) into first_day, last_day
  from fin.statement_lines l
  where l.statement_id = s.id and l.state = 'pending' and l.undone_at is null;
  if first_day is null then
    return jsonb_build_object('org_id', s.org_id, 'statement_id', s.id, 'knobs', knobs, 'lines', '[]'::jsonb);
  end if;
  reach := greatest(coalesce((knobs ->> 'release_days')::int, 180), coalesce((knobs ->> 'bill_days_after')::int, 60),
                    coalesce((knobs ->> 'bill_days_before')::int, 30), coalesce((knobs ->> 'match_days')::int, 5),
                    coalesce((knobs ->> 'transfer_days')::int, 2));
  return jsonb_build_object(
    'org_id', s.org_id,
    'statement_id', s.id,
    'knobs', knobs,
    'lines', coalesce((
      select jsonb_agg(jsonb_build_object('id', l.id, 'account_id', l.account_id, 'posted_on', l.posted_on,
                                          'cents', l.cents, 'memo', l.memo, 'repeat_of', l.repeat_of)
                       order by l.posted_on, l.id)
      from fin.statement_lines l
      where l.statement_id = s.id and l.state = 'pending' and l.undone_at is null), '[]'::jsonb),
    'shares', coalesce((
      select jsonb_agg(jsonb_build_object('id', x.id, 'payable_cents', x.payable_cents, 'due_on', x.due_on,
                                          'cpf', p.cpf, 'name', p.full_name))
      from fin.shares x
      left join core.people p on p.id = x.person_id
      where x.org_id = s.org_id and x.status = 'owed' and x.payable_cents > 0), '[]'::jsonb),
    'releases', coalesce((
      select jsonb_agg(jsonb_build_object('fact_id', f.id,
                                          'ordered_on', (f.created_at at time zone 'America/Sao_Paulo')::date,
                                          'ordered_cents', f.cents, 'cnj', w.cnj))
      from lawsuits.facts f
      join lawsuits.lawsuits w on w.id = f.lawsuit_id
      where f.org_id = s.org_id and f.kind = 'alvara' and f.status <> 'corrected' and f.received_on is null
        and not exists (select 1 from fin.releases r where r.fact_id = f.id)
        and (f.created_at at time zone 'America/Sao_Paulo')::date between first_day - reach and last_day), '[]'::jsonb),
    'bills', coalesce((
      select jsonb_agg(jsonb_build_object('id', b.id, 'direction', b.direction, 'rest_cents', b.cents - b.paid_cents,
                                          'due_on', b.due_on))
      from fin.bills b
      where b.org_id = s.org_id and b.status = 'open' and b.cents > b.paid_cents
        and b.due_on between first_day - reach and last_day + reach), '[]'::jsonb),
    'entries', coalesce((
      select jsonb_agg(jsonb_build_object('id', e.id, 'account_id', e.account_id, 'cents', e.cents,
                                          'occurred_on', e.occurred_on))
      from fin.entries e
      where e.org_id = s.org_id and e.account_id = s.account_id and e.source = 'manual' and e.cancelled_at is null
        and e.statement_line_id is null
        and e.occurred_on between first_day - reach and last_day + reach), '[]'::jsonb),
    'others', coalesce((
      select jsonb_agg(jsonb_build_object('id', l.id, 'account_id', l.account_id, 'posted_on', l.posted_on,
                                          'cents', l.cents, 'memo', l.memo, 'repeat_of', l.repeat_of))
      from fin.statement_lines l
      join fin.statements x on x.id = l.statement_id
      where l.org_id = s.org_id and l.account_id <> s.account_id and l.state = 'pending' and l.undone_at is null
        and l.repeat_of is null and x.status = 'done'
        and l.posted_on between first_day - reach and last_day + reach), '[]'::jsonb),
    'rules', coalesce((
      select jsonb_agg(jsonb_build_object('id', r.id, 'words', r.words, 'direction', r.direction))
      from fin.rules r
      left join fin.categories c on c.id = r.category_id
      where r.org_id = s.org_id and (r.kind = 'nothing' or c.archived_at is null)), '[]'::jsonb));
end
$$;
