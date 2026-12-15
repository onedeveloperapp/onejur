-- The books' branch of erasing a person's data (FI-066; LGPD; D10), for private.person_forget: the account they receive
-- in goes; the values of their parts stay, which are the firm's record. Answers how many accounts went.
create or replace function private.finance_person_erase(p_person uuid) returns int
language plpgsql volatile security definer set search_path = ''
as $$
declare
  n int;
begin
  delete from fin.client_accounts where person_id = p_person;
  get diagnostics n = row_count;
  return n;
end
$$;
