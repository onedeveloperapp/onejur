-- What waits of the statements' lines (FI-018, FI-022): one line per account of the firm with lines OneJur left to a
-- person (fin.linhas_esperando, with how many): a possible repetition of a line the bank already sent, a line the AI
-- was asked about and did not enter, and a line whose decision a person undid. Opened, corrected and closed by every
-- command and worker function that decides, undoes or removes a line, in its transaction; the hourly check answers the
-- same from private.attention_fin_lines().
create or replace function private.finance_lines_attention(p_org uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  r record;
begin
  for r in
    select a.id, coalesce(w.n, 0) as n
    from fin.accounts a
    left join (
      select l.account_id, count(*)::int as n
      from fin.statement_lines l
      join fin.statements s on s.id = l.statement_id
      where l.org_id = p_org and l.state = 'pending' and s.status = 'done'
        and (l.repeat_of is not null or l.ai_asked or l.undone_at is not null)
      group by l.account_id
    ) w on w.account_id = a.id
    where a.org_id = p_org
  loop
    if r.n > 0 then
      perform private.attention_open('fin.linhas_esperando', p_org, 'account', r.id::text,
        p_detail => jsonb_build_object('count', r.n));
    else
      perform private.attention_close('fin.linhas_esperando', p_org, 'account', r.id::text);
    end if;
  end loop;
end
$$;
