-- An erasure done again in a copy restored from before it (docs/PLANO.md 4.8), before anything is read there: the copies'
-- drill runs it for each line of the bucket's log later than the dump, and so does a restore in a disaster. A person's
-- data goes as api.person_erase took it (private.person_forget), an account's login with its own rows, a firm whole.
-- What the copy no longer holds, or already erased, is said and left. Answers 'replayed', 'absent' or 'already'.
-- Never exposed: run by the `postgres` login of the restored copy.
create or replace function private.erasure_replay(p_kind text, p_firm uuid, p_subject uuid) returns text
language plpgsql volatile security definer set search_path = ''
as $$
declare
  v_erased timestamptz;
  v_rows int;
begin
  if p_kind = 'person' then
    select p.erased_at into v_erased from core.people p where p.id = p_subject and p.org_id = p_firm;
    if not found then
      return 'absent';
    end if;
    if v_erased is not null then
      return 'already';
    end if;
    perform private.person_forget(p_firm, p_subject, null);
    return 'replayed';
  elsif p_kind = 'account' then
    delete from auth.users u where u.id = p_subject;
    get diagnostics v_rows = row_count;
    return case when v_rows > 0 then 'replayed' else 'absent' end;
  elsif p_kind = 'firm' then
    perform set_config('app.erasure', 'on', true);
    delete from core.firms f where f.id = p_firm;
    get diagnostics v_rows = row_count;
    perform set_config('app.erasure', 'off', true);
    return case when v_rows > 0 then 'replayed' else 'absent' end;
  end if;
  raise exception 'erasure_kind_unknown' using errcode = '22023';
end
$$;
