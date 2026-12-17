-- A filing that moves moves its case's top (caso-5 of the review): neither a filing nor its batch marks the case, so
-- the state of the case of a submission, or of every submission of a batch, is asked of the worker here, and the top
-- says whose turn it is as the batch goes (approved, the court's code asked, OneJur filing, stopped, the answer read).
create or replace function private.filing_case_state() returns trigger
language plpgsql volatile security definer set search_path = ''
as $$
begin
  if tg_table_name = 'batches' then
    perform private.enqueue('cases.state', k.case_id::text, k.org_id)
    from (select distinct p.case_id, p.org_id
          from filing.submissions s join filing.packages p on p.id = s.package_id
          where s.batch_id = new.id) k;
  else
    perform private.enqueue('cases.state', k.case_id::text, k.org_id)
    from filing.packages k where k.id = new.package_id;
  end if;
  return null;
end
$$;
