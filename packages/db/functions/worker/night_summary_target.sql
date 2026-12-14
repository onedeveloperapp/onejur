-- What the night's summary is written around (parity TR-002): numbers the system counted since the night began, only
-- what is not zero; never a text of a client or a publication. The person's own waiting is counted from the lines that
-- are theirs (their own, or their function's).
create or replace function worker.night_summary_target(p_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'org_id', s.org_id,
    'numbers', jsonb_strip_nulls(jsonb_build_object(
      'desde', to_char(s.from_at at time zone 'America/Sao_Paulo', 'DD/MM HH24:MI'),
      'conversas_atendidas', nullif((select count(distinct m.conversation_id) from msg.messages m
                                     where m.org_id = s.org_id and m.direction = 'out' and m.state = 'sent'
                                       and m.created_at >= s.from_at), 0),
      'minutos_da_metade_das_respostas_do_sistema', (
        select round((percentile_cont(0.5) within group (order by extract(epoch from w.ended_at - w.started_at)))::numeric / 60)
        from msg.waits w where w.org_id = s.org_id and w.counted and w.ended_by = 'onejur' and w.ended_at >= s.from_at),
      'conversas_esperando_a_equipe', nullif((select count(*) from msg.waits w where w.org_id = s.org_id
                                              and w.owner = 'team' and w.ended_at is null and w.dropped_at is null), 0),
      'trabalho_do_onejur', (select jsonb_object_agg(x.description, x.n) from (
                               select k.description, count(*) as n from ops.work_ledger l
                               join ref.work_kinds k on k.kind = l.kind and k.family is not null
                               where l.org_id = s.org_id and l.at >= s.from_at and l.undone_at is null
                               group by k.description) x),
      'casos_abertos', nullif((select count(*) from cases.cases c where c.org_id = s.org_id
                               and c.opened_at >= s.from_at), 0),
      'leads_novos', nullif((select count(*) from core.people p where p.org_id = s.org_id
                             and p.funnel_stage in ('lead', 'client', 'unqualified') and p.created_at >= s.from_at), 0),
      'publicacoes_lidas', nullif((select count(*) from lawsuits.publications p where p.org_id = s.org_id
                                   and p.triaged_at >= s.from_at), 0),
      'publicacoes_pedindo_ciencia', nullif((select count(*) from lawsuits.publications p where p.org_id = s.org_id
                                             and p.ack_owed), 0),
      'esperando_voce', (select count(*) from ops.attention a
                         join core.memberships m on m.user_id = s.user_id and m.org_id = s.org_id
                         where a.org_id = s.org_id and a.shows_from <= now()
                           and (a.for_user = s.user_id
                                or (a.for_user is null and (a.for_functions is null or m.firm_function = any (a.for_functions))))),
      'atrasadas', nullif((select count(*) from ops.attention a
                           join core.memberships m on m.user_id = s.user_id and m.org_id = s.org_id
                           where a.org_id = s.org_id and a.shows_from <= now()
                             and (a.late_at <= now() or a.due_at < private.brasilia_start(private.brasilia_today()))
                             and (a.for_user = s.user_id
                                  or (a.for_user is null and (a.for_functions is null or m.firm_function = any (a.for_functions))))), 0)
    )))
  from work.night_summaries s
  where s.id = p_id and s.state = 'asked'
$$;
