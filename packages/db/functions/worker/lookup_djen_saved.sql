-- What the DJEN said of a lost filing (parity TB-086): with the one number that matched, the filing is filed with it;
-- with none, or two, nothing is taken, and it is looked at again later, within its ten days.
create or replace function worker.lookup_djen_saved(p_submission uuid, p_number text) returns text
language plpgsql volatile security definer set search_path = ''
as $$
begin
  update filing.submissions set djen_looked_at = now() where id = p_submission and state = 'unknown';
  if not found then
    return 'not_due';
  end if;
  if p_number is not null and private.submission_filed(p_submission, p_number, null, 'filing.number_found') then
    return 'found';
  end if;
  return 'not_found';
end
$$;
