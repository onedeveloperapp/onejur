-- Who configures the books says the firm's path for the money a court releases (FI-053; the owner, 2026-11-10): to the
-- firm's account, which passes the client's part on (the default), or the court paying the client straight with the
-- fees set apart, only where the court accepts it (Estatuto da Advocacia, art. 22, § 4º). A release keeps the path it
-- took. With the second factor; the books may still be closed.
create or replace function api.fin_money_path_set(p_path text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  firm uuid := private.finance_guard('configure', false);
begin
  if p_path is null or p_path not in ('firm', 'direct') then
    raise exception 'path' using errcode = '22023';
  end if;
  insert into fin.firm_settings as s (org_id, money_path, money_path_by, updated_at)
  values (firm, p_path, auth.uid(), now())
  on conflict (org_id) do update
  set money_path = excluded.money_path, money_path_by = excluded.money_path_by, updated_at = excluded.updated_at;
  perform private.record_audit('fin.money_path_set', firm, 'firm', firm::text, jsonb_build_object('path', p_path));
end
$$;
