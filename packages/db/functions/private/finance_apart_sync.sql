-- What waits of the clients' money that came into an account of the firm's own (FI-011, FI-078): a client's money is
-- never revenue and comes in apart or waits to be set apart, and money in a custody account is apart by being there.
-- One line per firm (fin.dinheiro_a_separar) with how many entries and how much, opened and closed by every command that
-- writes, cancels or sets apart such an entry; the hourly check answers the same from private.attention_fin_apart().
create or replace function private.finance_apart_sync(p_org uuid) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  n int;
  total bigint;
begin
  select count(*)::int, coalesce(sum(e.cents), 0) into n, total
  from fin.entries e
  join fin.accounts a on a.id = e.account_id
  where e.org_id = p_org and e.kind = 'client_money' and e.cents > 0 and e.cancelled_at is null
    and e.apart_at is null and a.kind <> 'custody';
  if n > 0 then
    perform private.attention_open('fin.dinheiro_a_separar', p_org, 'firm', p_org::text,
      p_detail => jsonb_build_object('count', n, 'cents', total));
  else
    perform private.attention_close('fin.dinheiro_a_separar', p_org, 'firm', p_org::text);
  end if;
end
$$;
